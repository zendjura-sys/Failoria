"""Build a thin Failoria client and its complete, signed media snapshot."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
from urllib.parse import urlsplit

from assets import publish
from manifest import read_game
from vep import read_index

BOOT = ('game.veg', 'game.lua', 'scene.json', 'portal.json', 'valkyrie.png',
        'images/cover.jpg', 'gui/shade.png', 'gui/title/failoria.png',
        'gui/title/gcdev.png', 'gui/title/valkyrie.png', 'gui/sys/panel.png', 'gui/sys/plate_idle.png')


def release_version(version, bump=None):
    if not re.fullmatch(r'(?:0|[1-9][0-9]{0,5})(?:[.](?:0|[1-9][0-9]{0,5})){2}', version):
        raise ValueError('Expected MAJOR.MINOR.PATCH')
    parts = list(map(int, version.split('.')))
    if bump:
        index = ('major', 'minor', 'patch').index(bump)
        parts[index] += 1
    revision = parts[0]*10**12 + parts[1]*10**6 + parts[2]
    if max(parts) >= 10**6 or not 0 < revision < 2**63:
        raise ValueError('Invalid release version')
    return '.'.join(map(str, parts)), revision


def prepare(project, client, site, key, url, version=None, bump=None):
    origin = urlsplit(url)
    if (origin.scheme != 'https' or not origin.hostname or origin.username is not None
            or origin.query or origin.fragment or url.endswith('/') or any(c.isspace() for c in url)):
        raise ValueError('Use an HTTPS directory URL without credentials, query or trailing slash')
    paths = [p.resolve() for p in (project, client, site)]
    if client.exists() or any(a.is_relative_to(b) for i, a in enumerate(paths)
                              for j, b in enumerate(paths) if i != j):
        raise ValueError('Use separate directories and a new client destination')
    if any(key.resolve().is_relative_to(folder) for folder in paths):
        raise ValueError('Keep the key outside the project, launcher and publication tree')
    config = read_game(project)
    if config.get('canvas') != 'failoria' or config.get('packages'):
        raise ValueError('Expected the unpacked Failoria project')
    if any(p.is_symlink() for p in project.rglob('*')):
        raise ValueError('Unexpected link inside the project')
    client.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=client.parent) as tmp:
        root = Path(tmp)
        stage = root/'client'
        media = root/'media'
        for name in BOOT:
            (stage/name).parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(project/name, stage/name)
        shutil.copytree(project/'fonts', stage/'fonts')
        names = []
        for folder in ('audio', 'images', 'gui'):
            for path in sorted((project/folder).rglob('*')):
                if path.is_file() and path.suffix in ('.ogg', '.png', '.webp', '.jpg'):
                    name = path.relative_to(project).as_posix()
                    names.append(name)
                    (media/name).parent.mkdir(parents=True, exist_ok=True)
                    shutil.copyfile(path, media/name)
        if not set(config['sounds'].values()).issubset(names):
            raise ValueError('Missing audio')
        pub = subprocess.check_output(['openssl', 'pkey', '-in', key, '-pubout', '-outform', 'DER'])
        settings = dict(url=url, publicKey=pub[-32:].hex(), required=names)
        (stage/'updates.json').write_text(json.dumps(settings, indent=2), encoding='utf8')
        old = site/'manifest.bin'
        if old.exists():
            packet = old.read_bytes()
            signature, body = root/'signature', root/'body'
            signature.write_bytes(packet[:64])
            body.write_bytes(packet[64:])
            public = root/'public.der'
            public.write_bytes(pub)
            subprocess.run(['openssl', 'pkeyutl', '-verify', '-pubin', '-keyform', 'DER',
                            '-inkey', public, '-rawin', '-in', body, '-sigfile', signature],
                           stdout=subprocess.DEVNULL, check=True)
            previous = json.loads(packet[64:])
            if not bump or previous['base'] != sha256((project/'game.lua').read_bytes()).hexdigest():
                raise ValueError('Use --bump or a new publication directory for a new script')
            archive = site/'objects'/previous['files'][0]['sha256']
            if sorted(row[0] for row in read_index(archive)) != sorted(names):
                raise ValueError('Media paths changed. Prepare a new launcher and publication directory')
            version, revision = release_version(previous['version'], bump)
            if revision <= previous['revision']:
                raise ValueError('Revision must increase')
        else:
            if bump:
                raise ValueError('Provide --version for first publication')
            version, revision = release_version(version)
        publish(project, media, site, revision, key, bundle=True, version=version)
        print('Failoria', version, len(names), 'media files')
        stage.rename(client)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for arg in ('project', 'client', 'site', 'key'):
        parser.add_argument(arg, type=Path)
    parser.add_argument('--url', required=True)
    release = parser.add_mutually_exclusive_group(required=True)
    release.add_argument('--version')
    release.add_argument('--bump', choices=('major', 'minor', 'patch'))
    prepare(**vars(parser.parse_args()))
