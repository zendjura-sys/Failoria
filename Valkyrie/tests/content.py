"""Exercise the native pack reader with real assets and invalid packages."""
import json
from pathlib import Path
import shutil
import struct
import subprocess
import sys
import tempfile

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root/'tools'))
from vep import build

binary = Path(sys.argv[1]).resolve()
source = root/'examples/demo_vn'


def run(game, error=None, headless=False):
    args = ['--headless', game, '--frames', '5'] if headless else ['--validate', game]
    result = subprocess.run([binary, *args], capture_output=True, text=True)
    assert result.returncode == int(error is not None), (result, error)
    if error:
        assert error in result.stderr, result.stderr


with tempfile.TemporaryDirectory() as tmp:
    folder = Path(tmp)
    game = folder/'game'
    build(source, game)
    assert not (game/'art/hall.jpg').exists()
    run(game)
    run(game, headless=True)
    media = folder/'media'
    (media/'art').mkdir(parents=True)
    shutil.copyfile(source/'art/sky.jpg', media/'art/hall.jpg')
    build(media, folder/'extras', 'bonus', 'orbits')
    shutil.copytree(folder/'extras', game, dirs_exist_ok=True)
    entry = game/'game.veg'
    cfg = json.loads(entry.read_text())
    cfg['dlc'] = ['bonus.vea']
    entry.write_text(json.dumps(cfg))
    scene = game/'scene.json'
    data = json.loads(scene.read_text())
    data['images']['hall'] = 'dlc/bonus/art/hall.jpg'
    scene.write_text(json.dumps(data))
    run(game)
    run(game, headless=True)
    desc = game/'bonus.vea'
    original = json.loads(desc.read_text())
    for changes in (dict(game='other'), dict(format='Mod'), dict(id='../evil')):
        desc.write_text(json.dumps(original | changes))
        run(game, 'incompatible DLC')
    desc.write_text(json.dumps(original))
    entry.write_text(json.dumps(cfg | dict(dlc=['bonus.vea'] * 2)))
    run(game, 'Duplicate DLC')
    entry.write_text(json.dumps(cfg | dict(packages=['../base.vep'])))
    run(game, 'Invalid VEP path')
    entry.write_text(json.dumps(cfg))
    archive = game/'bonus.vep'
    raw = archive.read_bytes()
    for bad, reason in [
        (raw[:-1], 'invalid VEP bounds'),
        (raw + b'x', 'unexpected VEP data'),
        (raw[:-1] + bytes([raw[-1] ^ 1]), 'corrupt VEP entry'),
        (raw.replace(b'art/hall.jpg', b'art/hall.lua', 1), 'unsupported media path'),
        (raw.replace(b'art/hall.jpg', b'art/../a.jpg', 1), 'unsupported media path'),
        (b'VEP1' + struct.pack('<I', 1048577), 'invalid VEP index length')
    ]:
        archive.write_bytes(bad)
        run(game, reason)
    (media/'events.lua').write_text('return 1')
    try:
        build(media, folder/'invalid', 'bonus', 'orbits')
    except ValueError as exc:
        assert 'Unexpected file' in str(exc)
    else:
        raise AssertionError('DLC accepted a script')
