"""Compile untrusted text-only ModKit archives into a bounded dialogue graph."""
import io
import json
import re
import sys
import zipfile
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'novel/game'))
from modkit import Mod

SCENES = {f'images/bg {key}.jpg': key for key in
          'pier pier_bright meadow market hall mountains road tavern dungeon gate'.split()}
EFFECTS = {f'audio/{key}.ogg': key for key in 'bell chime splash door coins wood fire blade'.split()}


def require(condition):
    if not condition:
        raise ValueError('unsupported mod')


def compile_mod(data):
    source = io.BytesIO(data)
    with zipfile.ZipFile(source) as archive:
        names = archive.infolist()
        require(1 < len(names) <= 64 and sum(i.file_size for i in names) <= 256*1024)
        require(len({i.filename.lower() for i in names}) == len(names))
        for item in names:
            require(item.filename in ('mod.json', 'story/') or
                    re.fullmatch(r'story/[a-zA-Z0-9_-]+\.txt', item.filename))
            require(item.compress_type in (0, 8) and item.orig_filename == item.filename)
    with tempfile.NamedTemporaryFile() as temp:
        temp.write(data)
        temp.flush()
        mod = Mod(temp.name)
    card = json.loads(mod.text('mod.json'))
    try:
        story = mod.check(lambda path: path in SCENES or path in EFFECTS)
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
    nodes = []
    labels = {}
    for label, commands in story.labels.items():
        labels[label] = len(nodes)+1
        require(commands and commands[-1][2] in ('end','choice'))
        pending = {}
        for n, (_,_,op,*args) in enumerate(commands):
            if op == 'scene':
                require(args[1] == 'dissolve' and 'scene' not in pending)
                pending['scene'] = SCENES[args[0].removeprefix('game:')] if args[0] else 'black'
                continue
            if op == 'sound':
                require(args[0] and 'effect' not in pending)
                pending['effect'] = EFFECTS[args[0].removeprefix('game:')]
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
    result=json.dumps(dict(meta=meta,story=dict(start=labels[mod.start],nodes=nodes)),ensure_ascii=False)
    require(len(nodes)<=2048 and len(result.encode())<=65536)
    return result


if __name__=='__main__':
    print(compile_mod(sys.stdin.buffer.read(524289)))
