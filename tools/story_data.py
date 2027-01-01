#!/usr/bin/env python3
"""Дістає предмети, завдання й розділи зі сценарію гри для вікі. Запуск: python3 tools/story_data.py <тека novel/story>"""
import ast, json, re, sys
from pathlib import Path

src = Path(sys.argv[1]); out = Path(__file__).resolve().parent.parent / 'resources/js/site/data/story.json'
text = (src / '02-skills.txt').read_text('utf-8')

def define(name):
    i = text.index(f'define {name} = ') + len(f'define {name} = ')
    j = text.index('\n' + {'{': '}', '[': ']'}[text[i]], i) + 2
    node = ast.parse(text[i:j], mode='eval')
    return ast.literal_eval(ast.fix_missing_locations(Strip().visit(node)))

class Strip(ast.NodeTransformer):
    def visit_Call(self, n): return ast.copy_location(ast.Constant(n.args[0].value.split('¦')), n)

chapters = []
for f in sorted(src.glob('0[1-7]*.txt')):
    for m in re.finditer(r'call chapter\(_\("([^"]+)"\), _\("([^"]+)"\), "bg (\w+)"', f.read_text('utf-8')):
        chapters.append({'label': m[1].split('¦'), 'title': m[2].split('¦'), 'bg': m[3]})
foes = define('FOES')
data = {
    'items': [{'id': k, 'name': v[0], 'info': v[1]} for k, v in define('ITEMS').items()],
    'quests': [{'title': q[0], 'place': q[1]} for q in define('QUESTS')],
    'chapters': chapters,
    'growls': {k: v['growls'] for k, v in foes.items()} | {'dog': define('GROWLS'), 'dragon': define('ROARS')},
}
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(json.dumps(data, ensure_ascii=False, indent=1) + '\n', 'utf-8')
print({k: len(v) for k, v in data.items()})
for c in chapters: print(c)
print(data['growls']['dog'], data['growls']['dragon'][:2])
