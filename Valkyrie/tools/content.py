"""Updates of the whole game: scripts, text, fonts, pictures and sound in one signed list of files.

  content.py describe PROJECT                     adds content.json, the list of what an application carries
  content.py publish  PROJECT OUTPUT KEY          signs the list and lays out manifest.bin and objects/
  content.py send     OUTPUT URL                  hands them to the site; the signature is the permission
  content.py settings PROJECT KEY URL             writes updates.json with the public key for an application
  content.py thin     PROJECT CLIENT              makes a client that downloads the game at the first start

The private key (Ed25519, PEM) stays outside the project. See docs/UPDATES.md."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import time
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

from manifest import read_game

ROOT = Path(__file__).resolve().parents[1]
PART = 1_000_000  # Web servers often refuse a body over 1 MiB.
OWN = {'updates.json', 'updates-ca.pem', 'portal.json', 'content.json', 'stamp.txt'}
KINDS = {'.lua', '.veg', '.json', '.txt', '.ttf', '.otf', '.png', '.jpg', '.webp', '.ogg', '.svg'}
BOOT = ('game.veg', 'game.lua', 'scene.json', 'portal.json', 'images/cover.jpg',
        *(f'gui/icon/load_{part}.svg' for part in ('shade', 'corner', 'track', 'flow', 'flare', 'small', 'wide', 'cross', 'down', 'file', 'speed', 'time')),
        'gui/title/failoria.png', 'gui/title/gcdev.png', 'gui/title/valkyrie.png')


def engine_api():
    return int(re.search(r'engineApi = (\d+);', (ROOT / 'engine/core.hpp').read_text(encoding='utf8'))[1])


def scan(project):
    """Every file an update may bring, as {path: (size, sha256)}."""
    if read_game(project).get('packages'):
        raise ValueError('Use the unpacked project')
    files = {}
    for source in sorted(project.rglob('*')):
        path = source.relative_to(project).as_posix()
        if source.is_symlink():
            raise ValueError(f'Link: {path}')
        if source.is_dir() or path in OWN:
            continue
        size = source.stat().st_size
        if source.suffix not in KINDS or '..' in path or '\\' in path or ':' in path or len(path.encode()) > 512:
            raise ValueError(f'Unsupported file: {path}')
        if not 0 < size <= 32 * 2**20:
            raise ValueError(f'Size of {path}')
        files[path] = (size, sha256(source.read_bytes()).hexdigest())
    if len(files) > 4096 or sum(size for size, _ in files.values()) > 2**30:
        raise ValueError('The game is larger than an update may be')
    return files


def describe(project, revision, version):
    """What an application carries. Its revision is the time of its build: older updates are ignored."""
    files = {path: digest for path, (_, digest) in scan(project).items()}
    (project / 'content.json').write_text(json.dumps(dict(revision=revision, version=version, files=files)))
    print(f'content.json: {len(files)} files, revision {revision}')


def public_key(key):
    der = subprocess.check_output(['openssl', 'pkey', '-in', key, '-pubout', '-outform', 'DER'])
    if der[:-32].hex() != '302a300506032b6570032100':
        raise ValueError('Expected an Ed25519 key')
    return der[-32:].hex()


def outside(key, *folders):
    if any(key.resolve().is_relative_to(folder.resolve()) for folder in folders):
        raise ValueError('Keep the signing key outside the game and the publication')


def publish(project, output, key, revision, version):
    outside(key, project, output)
    if not 0 < revision < 2**63 or not re.fullmatch(r'[0-9][0-9a-z.-]{0,31}', version):
        raise ValueError('Expected a positive revision and a version like 0.23.0')
    files = scan(project)
    body = json.dumps(dict(format=3, game=read_game(project)['canvas'], revision=revision, version=version,
                           engine=engine_api(), files=[[p, size, digest] for p, (size, digest) in files.items()]),
                      ensure_ascii=False, separators=(',', ':')).encode()
    if len(body) + 64 > 2**20:
        raise ValueError('Too many files')
    objects = output / 'objects'
    objects.mkdir(parents=True, exist_ok=True)
    sent = {}
    for path, (size, digest) in files.items():
        if digest in sent:
            continue
        shutil.copyfile(project / path, objects / digest)
        sent[digest] = size
    with tempfile.TemporaryDirectory() as tmp:
        message = Path(tmp) / 'body'
        message.write_bytes(body)
        signature = subprocess.check_output(['openssl', 'pkeyutl', '-sign', '-rawin', '-inkey', key, '-in', message])
    if len(signature) != 64:
        raise ValueError('Expected an Ed25519 key')
    (output / 'manifest.bin').write_bytes(signature + body)
    result = dict(publicKey=public_key(key), revision=revision, version=version, engine=engine_api(),
                  files=len(files), objects=len(sent), bytes=sum(sent.values()))
    print(json.dumps(result))
    return result


def directory_url(url):
    o = urlsplit(url)
    if o.scheme != 'https' or not o.hostname or o.username is not None or o.query or o.fragment or url.endswith('/'):
        raise ValueError('Use an HTTPS address without a trailing slash')
    return url


def call(url, method='POST', data=b'', attempts=4):
    for left in reversed(range(attempts)):
        try:
            request = Request(url, data=data, method=method, headers={
                'Content-Type': 'application/octet-stream', 'Accept': 'application/json', 'User-Agent': 'valkyrie-content'})
            with urlopen(request, timeout=120) as answer:
                return json.loads(answer.read() or b'{}')
        except HTTPError as e:
            reason = e.read(600).decode('utf8', 'replace')
            if e.code not in (429, 500, 502, 503, 504) or not left:
                raise SystemExit(f'The site answered {e.code}: {reason}') from None
        except OSError as e:
            if not left:
                raise SystemExit(f'No connection with the site: {e}') from None
        time.sleep(2 ** (attempts - left))


def send(output, url):
    packet = (output / 'manifest.bin').read_bytes()
    answer = call(url, data=packet)
    missing = answer.get('missing', [])
    for number, digest in enumerate(missing, 1):
        blob = output / 'objects' / digest
        if not re.fullmatch('[0-9a-f]{64}', digest) or not blob.is_file():
            raise SystemExit(f'The site asked for {digest}, which is not in this publication')
        data = blob.read_bytes()
        for at in range(0, len(data), PART):
            call(f'{url}/objects/{digest}?at={at}', 'PUT', data[at:at + PART])
        if number % 50 == 0 or number == len(missing):
            print(f'{number} / {len(missing)}', flush=True)
    done = call(url, data=packet)
    if not done.get('published'):
        raise SystemExit(f'The site did not publish the update: {done}')
    print('Published', done.get('version'), done.get('revision'))


def settings(project, key, url, page, app=''):
    outside(key, project)
    (project / 'updates.json').write_text(json.dumps(dict(url=directory_url(url), publicKey=public_key(key), page=page, app=app)))


def thin(project, client):
    """Takes updates.json of the project and leaves only what the first screen needs."""
    own = json.loads((project / 'updates.json').read_text())
    if client.exists():
        raise ValueError('Choose a new folder for the client')
    for name in BOOT:
        (client / name).parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(project / name, client / name)
    shutil.copytree(project / 'fonts', client / 'fonts')
    (client / 'updates.json').write_text(json.dumps(own | dict(required=True)))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    commands = parser.add_subparsers(dest='command', required=True)
    def command(name, *places):
        c = commands.add_parser(name)
        for place in places:
            c.add_argument(place, type=Path)
        return c
    for c in (command('describe', 'project'), command('publish', 'project', 'output', 'key')):
        c.add_argument('--revision', type=int, default=int(time.time()))
        c.add_argument('--version', required=True)
    command('send', 'output').add_argument('url', type=directory_url)
    c = command('settings', 'project', 'key')
    c.add_argument('url')
    c.add_argument('--page', default='https://failoria.sbs/app')
    c.add_argument('--app', default='', help='Version of the application, shown while it loads')
    command('thin', 'project', 'client')
    args = vars(parser.parse_args())
    globals()[args.pop('command')](**args)
