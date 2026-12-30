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
assert run(vn, 5, 'go.json')['node'] == 'away'
assert run(vn, 5, 'stay.json')['node'] == 'stay'
assert run(arcade, 180, 'jump.json')['score'] == 1
assert run(arcade, 180)['score'] == 0
with tempfile.TemporaryDirectory() as folder:
    project = Path(folder) / 'copy'
    shutil.copytree(arcade, project)
    novel = Path(folder) / 'novel'
    shutil.copytree(vn, novel)
    for y, node in ((390,'away'), (470,'stay')):
        (novel/'touch.json').write_text(json.dumps([dict(frame=1,press=True), dict(frame=2,press=True,x=600,y=y)]))
        assert run(novel, 5, 'touch.json')['node'] == node
    script = project / 'play.lua'
    script.write_text("function update(")
    assert 'play.lua' in run(project, bad=True)['error']
    script.write_text("function update() while true do end end")
    assert 'budget' in run(project, 1, bad=True)['error']
    script.write_text("function update() Asgard.ecs.get('absent') end")
    assert 'absent' in run(project, 1, bad=True)['error']
    script.write_text("function update() end")
    (project/'scene.json').write_text('{"entities":[],"images":{"hero":"missing.png"}}')
    assert 'missing.png' in run(project,bad=True)['error']
    (project/'scene.json').write_text('{"entities":[{"id":"a"},{"id":"a"}]}')
    assert 'duplicate' in run(project,bad=True)['error']
    (project/'asgard.json').write_text('{"scene":"../copy.json"}')
    (project.parent/'copy.json').write_text('{}')
    assert 'outside' in run(project,bad=True)['error']
try:
    import jsonschema
except ImportError:
    print("Install jsonschema to verify editor schemas")
else:
    for demo in (vn, arcade):
        for kind in ("asgard","scene","narrative"):
            filename = demo / ("story.json" if kind=="narrative" else kind+".json")
            if filename.exists():
                schema = examples.parent/"schemas"/(kind+".json")
                jsonschema.validate(json.loads(filename.read_text(encoding="utf8")),json.loads(schema.read_text(encoding="utf8")))
