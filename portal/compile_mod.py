"""Compile untrusted ModKit archives into a bounded dialogue graph."""
import base64
import hashlib
import subprocess
import io
import json
import re
import sys
import zipfile
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'novel/game'))
from modkit import Mod, MB, MAX_TOTAL, MAX_FILE

MAX_UPLOAD = 256 * MB

SCENES = {f'images/bg {key}.jpg': key for key in
          'pier pier_bright meadow market hall mountains road tavern dungeon gate'.split()}
EFFECTS = {f'audio/{key}.ogg': key for key in 'bell chime splash door coins wood fire blade'.split()}


def require(condition):
    if not condition:
        raise ValueError('unsupported mod')


class TooLarge(ValueError):
    pass


def normalize(path, raw, budget):
    if path.startswith('images/'):
        from PIL import Image, ImageOps
        with Image.open(io.BytesIO(raw), formats=['PNG', 'WEBP']) as image:
            require(not image.is_animated and image.width <= 2560 and image.height <= 1440)
            for limit, quality in [(80, 78), (60, 68), (45, 60), (30, 54)]:
                size = min(image.width // 16, image.height // 9, limit)
                require(size > 0)
                frame = ImageOps.fit(image.convert('RGB'), (16 * size, 9 * size))
                frame.info.clear()
                out = io.BytesIO()
                frame.save(out, format='WEBP', quality=quality)
                if out.tell() <= budget:
                    return 'webp:', out.getvalue()
            raise TooLarge
    # Only Ogg/Vorbis from stdin. Decode slightly beyond the limit to reject long clips.
    require(raw.startswith(b'OggS') and b'\x01vorbis' in raw[:128])
    result = subprocess.run([
        'ffmpeg', '-v', 'error', '-xerror', '-protocol_whitelist', 'pipe',
        '-f', 'ogg', '-c:a', 'vorbis', '-i', 'pipe:0', '-map', '0:a:0',
        '-t', '2.1', '-ac', '1', '-ar', '16000', '-f', 's16le', 'pipe:1'
    ], input=raw, stdout=subprocess.PIPE, timeout=2, check=True)
    require(0 < len(result.stdout) <= 64000)
    return 'pcm:', result.stdout


def compile_mod(data, pack=None):
    with tempfile.NamedTemporaryFile() as temp:
        temp.write(data)
        temp.flush()
        return compile_file(temp.name, pack)


def compile_file(source, pack=None):
    if Path(source).stat().st_size > MAX_UPLOAD:
        raise TooLarge
    with zipfile.ZipFile(source) as archive:
        names = archive.infolist()
        require(1 < len(names) <= 320)
        if sum(i.file_size for i in names) > MAX_TOTAL:
            raise TooLarge
        require(len({i.filename.lower() for i in names}) == len(names))
        for item in names:
            if item.file_size > MAX_FILE or (item.filename.endswith(('.txt', '.json')) and item.file_size > MB):
                raise TooLarge
            require(item.filename in ('mod.json', 'story/', 'images/', 'audio/') or
                    re.fullmatch(r'images/[a-z][a-z0-9_]{0,39}\.(png|webp)', item.filename) or
                    re.fullmatch(r'audio/[a-z][a-z0-9_]{0,39}\.ogg', item.filename) or
                    re.fullmatch(r'story/[a-zA-Z0-9_-]+\.txt', item.filename))
            require(item.compress_type in (0, 8) and item.orig_filename == item.filename)
    mod = Mod(source, max_zip=MAX_UPLOAD)
    media = {}
    try:
        card = json.loads(mod.text('mod.json'))
        story = mod.check(lambda path: path in SCENES or path in EFFECTS)
        digest = hashlib.sha256()
        for path in sorted(mod.files):
            if not path.startswith(('images/', 'audio/')):
                continue
            require(len(media) < 256)
            raw = mod.read(path)
            if pack is None:
                require(len(media) < 8 and len(raw) <= MB)
                media[path] = raw
            else:
                prefix, normalized = normalize(path, raw, 512 * 1024)
                offset = pack.tell()
                pack.write(normalized)
                digest.update(normalized)
                media[path] = (prefix, offset, len(normalized))
    finally:
        mod.zip.close()
    meta = dict(id=mod.id, name=mod.name, version=mod.version, about=mod.about)
    require(mod.about and len(mod.name) <= 60 and re.fullmatch(r'[1-9][0-9]{0,8}',mod.version))
    for key in ['plot','scenarios','addons']:
        value = card.get(key,'')
        require(isinstance(value,str) and len(value)<=500)
        meta[key] = value
    require(meta['plot'].strip() and meta['scenarios'].strip())
    for key in ['compatible','conflicts','requires']:
        ids = card.get(key,[])
        require(isinstance(ids,list) and len(ids)<=16 and all(
            isinstance(x,str) and re.fullmatch('[a-z0-9][a-z0-9-]{1,39}',x) and x!=mod.id for x in ids))
        meta[key] = ids
    require(not set(meta['conflicts']).intersection(meta['requires']+meta['compatible']))
    used = set()

    def reference(path, builtins):
        if path in media:
            used.add(path)
            return path
        require(path.startswith('game:') and path[5:] in builtins)
        return builtins[path[5:]]

    nodes = []
    labels = {}
    for label, commands in story.labels.items():
        labels[label] = len(nodes)+1
        require(commands and commands[-1][2] in ('end','choice'))
        pending = {}
        for n, (_,_,op,*args) in enumerate(commands):
            if op == 'scene':
                require(args[1] == 'dissolve' and 'scene' not in pending)
                pending['scene'] = reference(args[0], SCENES) if args[0] else 'black'
                continue
            if op == 'sound':
                require(args[0] and 'effect' not in pending)
                pending['effect'] = reference(args[0], EFFECTS)
                continue
            if op=='end':
                require(n==len(commands)-1 and n>0 and commands[n-1][2]=='say')
                nodes[-1]['next'] = 0
                continue
            if op=='say':
                hero,face,text = args
                require(not face)
                speaker = story.heroes[hero][0] if hero else ''
                nodes.append(dict(text=(speaker+' · ' if speaker else '')+text,next=len(nodes)+2))
            else:
                require(op=='choice' and n==len(commands)-1 and 1<=len(args[1])<=3)
                choices=[]
                for text,target,condition in args[1]:
                    require(not condition and len(text)<=42)
                    choices.append(dict(text=text,target=target))
                nodes.append(dict(text=args[0] or '…',choices=choices))
            nodes[-1].update(pending)
            pending.clear()
            require(len(nodes[-1]['text'])<=200 and '{' not in nodes[-1]['text'])
    for node in nodes:
        for choice in node.get('choices',[]):
            choice['target'] = labels[choice['target']]
    require(used == media.keys())
    graph = dict(start=labels[mod.start], nodes=nodes)
    require(len(nodes) <= 2048 and len(json.dumps(graph, ensure_ascii=False).encode()) <= 65536)
    def encode():
        return json.dumps(dict(meta=meta, story=graph), ensure_ascii=False)

    if media and pack is not None:
        key = digest.hexdigest()
        graph['pack'] = dict(hash=key, size=pack.tell())
        graph['media'] = {path: f'{prefix}@{key}:{offset}:{length}'
                          for path, (prefix, offset, length) in media.items()}
    elif media:
        graph['media'] = dict.fromkeys(media, '')
        # Reserve space for all identifiers, padding and JSON escapes before scaling images.
        remaining = 110 * 1024 - len(encode().replace('/', '//').encode()) - 9 * len(media)
        images = sum(k.startswith('images/') for k in media)
        for path in sorted(media):  # audio before images
            budget = remaining * 3 // (4 * max(images, 1))
            prefix, raw = normalize(path, media[path], budget)
            if path.startswith('images/'):
                images -= 1
            payload = base64.urlsafe_b64encode(raw).decode('ascii').rstrip('=')
            remaining -= len(payload)
            if remaining < 0:
                raise TooLarge
            graph['media'][path] = prefix + payload
    result = encode()
    if len(result.replace('/', '//').encode()) > 110 * 1024:
        raise TooLarge
    return result


if __name__ == '__main__':
    try:
        if len(sys.argv) == 4 and sys.argv[1] == '--pack':
            with open(sys.argv[3], 'wb') as output:
                print(compile_file(sys.argv[2], output))
        else:
            with tempfile.NamedTemporaryFile() as temp:
                while chunk := sys.stdin.buffer.read(MB):
                    temp.write(chunk)
                    if temp.tell() > MAX_UPLOAD:
                        raise TooLarge
                temp.flush()
                print(compile_file(temp.name))
    except TooLarge:
        sys.exit(3)
