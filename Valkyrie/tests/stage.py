"""Runs tests/stage.lua inside the engine: the stage, physics and every library of Valkyrie.use."""
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

exe = sys.argv[1]
root = Path(__file__).resolve().parents[1]
demo = root / 'examples/demo_stage'

def run(project, frames=0, bad=False):
    args = [exe, '--headless' if frames else '--validate', str(project)] + (['--frames', str(frames)] if frames else [])
    p = subprocess.run(args, capture_output=True, text=True, timeout=30)
    if p.returncode != int(bad):
        raise RuntimeError((p.returncode, p.stdout, p.stderr))
    return json.loads((p.stderr if bad else p.stdout).splitlines()[-1])

run(demo, 400)
with tempfile.TemporaryDirectory() as folder:
    project = Path(folder) / 'game'
    shutil.copytree(demo, project)
    script = project / 'play.lua'
    script.write_text((root / 'tests/stage.lua').read_text(encoding='utf8'), encoding='utf8')
    assert run(project, 200)['score'] == 1, 'The script did not reach its end'

    def fails(code, words):
        script.write_text(code, encoding='utf8')
        message = run(project, 2, bad=True)['error']
        assert words in message, message

    # Endless work is stopped, also when coroutines hide it.
    fails("function update() while true do end end", 'budget')
    fails("local c = coroutine.wrap(function() while true do end end) function update() c() end", 'budget')
    fails("function update() while true do coroutine.resume(coroutine.create(function() while true do end end)) end end", 'budget')
    # And a long life of a coroutine is not endless work.
    script.write_text("local c = coroutine.wrap(function() while true do for i = 1, 20000 do end coroutine.yield() end end)\n"
                      "function update() c() end")
    run(project, 200)
    fails("Valkyrie.use('no such') function update() end", 'no such')
    fails("function update() Valkyrie.transition('no such') end", 'no such')
    fails("function update() Valkyrie.camera(0 / 0, 1) end", 'camera')
    fails("function update() Valkyrie.emitter('a', {rate = 1e9}) end", 'rate')
    fails("function update() Valkyrie.tilemap('a', {image = 'x', columns = 2, rows = 2, tileW = 8, cells = {1}}) end", 'number of cells')
    fails("function update() Valkyrie.draw {'mesh', '', 0, 0, points = {{0, 0}}, triangles = {1, 2, 3}} end", 'triangle')
    fails("function update() Valkyrie.voice('absent.ogg') end", 'absent.ogg')
    fails("function update() Valkyrie.measure('a', 4) end", 'font size')
    fails("function update() Valkyrie.draw {'glass', '', 0, 0, 9, 9, 0xffffffff, 20, fade = 7} end", 'plate')
    fails("function update() Valkyrie.use('tasks').new():run(function() error('in a task') end) end\n"
          "local t = Valkyrie.use('tasks').new() t:run(function() error('in a task') end) function update() t:step() end", 'in a task')
print('stage ok')
