"""Build a separate game distribution or one DLC from a trusted media tree."""
import argparse
import json
from pathlib import Path
import re
import shutil
import struct
import tempfile
import zlib

from manifest import read_game

MEDIA = {'.png', '.jpg', '.webp', '.svg', '.ogg'}
ROOTS = {'images', 'audio', 'gui', 'art'}


def read_index(package):
    with package.open('rb') as stream:
        magic, size = struct.unpack('<4sI', stream.read(8))
        if magic != b'VEP1' or not 0 < size <= 1048576:
            raise ValueError(f'Invalid VEP header: {package}')
        return json.loads(stream.read(size))


def write_archive(path, entries, data):
    index = json.dumps(entries, ensure_ascii=False, separators=(',', ':')).encode()
    if not entries or len(index) > 1048576:
        raise ValueError('Empty or oversized VEP index')
    with path.open('wb') as out:
        out.write(struct.pack('<4sI', b'VEP1', len(index)))
        out.write(index)
        data.seek(0)
        shutil.copyfileobj(data, out)


def build(source, output, dlc=None, game=None):
    source, output = source.resolve(strict=True), output.resolve()
    if output.exists() or output.is_relative_to(source):
        raise ValueError('Choose a new output folder outside the source')
    if dlc is not None:
        if not all(re.fullmatch('[a-z0-9_-]{1,48}', value or '') for value in (dlc, game)):
            raise ValueError('DLC needs a valid ID and game canvas')
    else:
        config = read_game(source)
        if config.get('packages'):
            raise ValueError('Use an unpacked game as the source')
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=output.parent) as work:
        stage = Path(work)/'out'
        stage.mkdir()
        entries = []
        name = (dlc or 'base') + '.vep'
        with tempfile.TemporaryFile(dir=work) as data:
            for f in sorted(source.rglob('*')):
                rel = f.relative_to(source)
                key = rel.as_posix()
                if f.is_symlink():
                    raise ValueError(f'Symlink: {key}')
                if f.is_dir():
                    continue
                if not f.is_file() or len(key.encode()) > 512 or ':' in key or '\\' in key:
                    raise ValueError(f'Invalid file: {key}')
                if rel.parts[0] in ROOTS and f.suffix in MEDIA:
                    if len(entries) >= 4096 or not 0 < f.stat().st_size <= (32 if f.suffix == '.ogg' else 16) * 1048576:
                        raise ValueError(f'Media limits exceeded: {key}')
                    blob = f.read_bytes()
                    entries.append([key, len(blob), zlib.crc32(blob)])
                    data.write(blob)
                elif dlc is not None or key == name:
                    raise ValueError(f'Unexpected file: {key}')
                elif key not in ('game.veg', 'valkyrie.json', 'asgard.json'):
                    (stage/rel).parent.mkdir(parents=True, exist_ok=True)
                    shutil.copyfile(f, stage/rel)
            write_archive(stage/name, entries, data)
        if dlc is not None:
            manifest = dict(format='Valkyrie DLC', version=1, game=game, id=dlc, package=name)
            entry = dlc+'.vea'
        else:
            manifest = dict(config, format='Valkyrie Engine Game', packages=[name])
            entry = 'game.veg'
        (stage/entry).write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding='utf8')
        stage.rename(output)
    return len(entries)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--dlc')
    parser.add_argument('--game')
    args = parser.parse_args()
    if (args.dlc is None) != (args.game is None):
        parser.error('Specify --dlc and --game together')
    print(build(args.source, args.output, args.dlc, args.game), 'media entries')
