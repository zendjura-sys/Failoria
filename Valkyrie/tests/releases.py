"""Exercise signing, resource version progression and publication guards with a disposable key."""
import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'tools'))
from launcher import BOOT, prepare, release_version
from vep import read_index


def rejected(action):
    try:
        action()
    except ValueError:
        return
    raise AssertionError("Expected publication to be refused")


for kind, expected in [('major','2.4.7'), ('minor','1.5.7'), ('patch','1.4.8')]:
    assert release_version('1.4.7', kind)[0] == expected
for invalid in ['0.0.0', '01.2.3', '2.0', '2.4.-1', '1.1000000.2', '1.2.3.4']:
    rejected(lambda: release_version(invalid))

with TemporaryDirectory() as work:
    root = Path(work)
    game, site, key = root/'source', root/'site', root/'key.pem'
    subprocess.run(['openssl','genpkey','-algorithm','ED25519','-out',key],check=True)
    for name in BOOT:
        (game/name).parent.mkdir(parents=True, exist_ok=True)
        (game/name).write_bytes(b'stub')
    (game/'fonts').mkdir()
    (game/'game.veg').write_text(json.dumps(dict(format='Valkyrie Engine Game',
                                                canvas='failoria', version=1, sounds={})))
    extra = game/'images/hero.webp'
    extra.write_bytes(b'first')
    url = 'https://example.invalid/content'
    first = root/'first'
    prepare(game, first, site, key, url, version='1.4.7')
    assert not (first/'images/hero.webp').exists()
    settings = json.loads((first/'updates.json').read_text())
    manifest = site/'manifest.bin'
    doc = json.loads(manifest.read_bytes()[64:])
    assert doc['version'] == '1.4.7'
    archive = site/'objects'/doc['files'][0]['sha256']
    assert sorted(row[0] for row in read_index(archive)) == sorted(settings['required'])
    extra.write_bytes(b'next')
    prepare(game, root/'next', site, key, url, bump='minor')
    assert json.loads(manifest.read_bytes()[64:])['version'] == '1.5.7'
    saved = manifest.read_bytes()
    rejected(lambda: prepare(game, root/'bad', site, key, url, version='1.0.0'))
    extra.unlink()
    rejected(lambda: prepare(game, root/'bad', site, key, url, bump='patch'))
    assert saved == manifest.read_bytes()
print('OK: thin client, signed media, versions and incompatible snapshot rejection')
