"""Exercise the real CLI with trusted demo projects and controlled failures."""
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

exe = sys.argv[1]
examples = Path(__file__).resolve().parents[1] / 'examples'

def run(project, frames=0, replay=None, bad=False):
    args = [exe, '--headless' if frames else '--validate', str(project)]
    if frames:
        args.extend(['--frames', str(frames)])
    if replay:
        args.extend(['--replay', replay])
    p = subprocess.run(args, capture_output=True, text=True, timeout=10)
    if p.returncode != int(bad):
        raise RuntimeError((args, p.returncode, p.stdout, p.stderr))
    return json.loads((p.stderr if bad else p.stdout).splitlines()[-1])

vn = examples / 'demo_vn'
arcade = examples / 'demo_arcade'
assert run(vn/'game.veg', 5, 'go.json')['node'] == 'away'
assert run(vn, 5, 'stay.json')['node'] == 'stay'
assert run(arcade, 180, 'jump.json')['score'] == 1
assert run(arcade, 180)['score'] == 0
with tempfile.TemporaryDirectory() as folder:
    legacy = Path(folder) / 'Гра зі старою назвою'
    shutil.copytree(arcade, legacy)
    (legacy/'valkyrie.json').rename(legacy/'asgard.json')
    old = legacy/'play.lua'
    old.write_text(old.read_text(encoding='utf8').replace('Valkyrie.', 'Asgard.'), encoding='utf8')
    assert run(legacy, 180, 'jump.json')['score'] == 1
    (legacy/'valkyrie.json').write_text('{')
    assert 'valkyrie.json' in run(legacy, bad=True)['error']
    project = Path(folder) / 'copy'
    shutil.copytree(arcade, project)
    novel = Path(folder) / 'novel'
    shutil.copytree(vn, novel)
    for y, node in ((390,'away'), (470,'stay')):
        (novel/'touch.json').write_text(json.dumps([dict(frame=1,press=True), dict(frame=2,press=True,x=600,y=y)]))
        assert run(novel, 5, 'touch.json')['node'] == node
    entry = novel/'game.veg'
    renamed = novel/'Ліхтар.veg'
    entry.rename(renamed)
    assert run(renamed, 5, 'stay.json')['node'] == 'stay'
    for broken in ({}, {"format":"Valkyrie Package"}, {"format":"Valkyrie Engine Game","version":2}):
        (project/'game.veg').write_text(json.dumps(broken))
        assert 'game.veg' in run(project, bad=True)['error']
    (project/'game.veg').unlink()
    script = project / 'play.lua'
    script.write_text("function update(")
    assert 'play.lua' in run(project, bad=True)['error']
    script.write_text("function update() while true do end end")
    assert 'budget' in run(project, 1, bad=True)['error']
    script.write_text("function update() Valkyrie.ecs.get('absent') end")
    assert 'absent' in run(project, 1, bad=True)['error']
    script.write_text("function update() end")
    (project/'scene.json').write_text('{"entities":[],"images":{"hero":"missing.png"}}')
    assert 'missing.png' in run(project,bad=True)['error']
    (project/'scene.json').write_text('{"entities":[{"id":"a"},{"id":"a"}]}')
    assert 'duplicate' in run(project,bad=True)['error']
    (project/'valkyrie.json').write_text('{"version":1,"scene":"../copy.json"}')
    (project.parent/'copy.json').write_text('{}')
    assert 'outside' in run(project,bad=True)['error']
try:
    import jsonschema
except ImportError:
    print("Install jsonschema to verify editor schemas")
else:
    for demo in (vn, arcade):
        for kind in ("valkyrie","scene","narrative"):
            filename = demo / ("story.json" if kind=="narrative" else kind+".json")
            if kind == "valkyrie" and (demo/"game.veg").exists():
                filename = demo/"game.veg"
                assert json.loads(filename.read_text())["format"] == "Valkyrie Engine Game"
            if filename.exists():
                schema = examples.parent/"schemas"/(kind+".json")
                jsonschema.validate(json.loads(filename.read_text(encoding="utf8")),json.loads(schema.read_text(encoding="utf8")))

with tempfile.TemporaryDirectory() as folder:
    novel = Path(folder) / 'novel'
    shutil.copytree(vn,novel)
    events = [dict(frame=1,press=True),dict(frame=2,slot="save"),
              dict(frame=3,choice=1),dict(frame=4,slot="load"),dict(frame=5,choice=2)]
    (novel/'slot.json').write_text(json.dumps(events))
    restored = run(novel,7,'slot.json')
    assert restored['node']=='stay' and restored['background']=='hall'
    (novel/'slot.json').write_text('[{"frame":1,"slot":"load"}]')
    assert 'error' in run(novel,3,'slot.json',bad=True)
    project = Path(folder)/'physics'
    shutil.copytree(arcade,project)
    mod=project/'details.json'
    if 'jsonschema' in sys.modules:
        jsonschema.validate(json.loads(mod.read_text()),json.loads((examples.parent/'schemas/module.json').read_text()))
    mod.write_text('{"api":2,"entities":[]}')
    assert 'Invalid module' in run(project,bad=True)['error']
    mod.write_text('{"api":1,"entities":[{"id":"floor"}]}')
    assert 'duplicate' in run(project,bad=True)['error']
    mod.write_text('{"api":1,"entities":[{"id":"x","body":"static"}]}')
    assert 'Body requires' in run(project,bad=True)['error']
    import runpy
    from types import SimpleNamespace as Target
    convert = runpy.run_path(str(examples.parent/'integrations/unreal/export_valkyrie.py'))['convert']
    actor=Target(get_actor_label=lambda:'tree',get_actor_bounds=lambda _: (Target(y=10,z=50),Target(y=8,z=20)))
    data=convert([actor])
    assert data['entities'][0]['x']==642 and data['entities'][0]['y']==290
    mod.write_text(json.dumps(data))
    assert run(project)['ok']
