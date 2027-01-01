"""Native disk migration regression, isolated from the player's SDL preferences."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

if not sys.platform.startswith("linux"):
    raise SystemExit("Requires Linux SDL XDG preference isolation")
root = Path(__file__).resolve().parents[1]
binary = Path(sys.argv[1]).resolve()
fixtures = root / 'tests' / 'saves-v1'


def verify(tmp):
    clone = tmp / 'Valkyrie'
    novel = tmp / 'novel'
    shutil.copytree(root / 'branding', clone / 'branding')
    shutil.copytree(root / 'failoria', clone / 'failoria')
    shutil.copytree(root.parent / 'novel/story', novel / 'story')
    for part in ('game', 'mods'):
        (novel / part).symlink_to(root.parent / 'novel' / part, target_is_directory=True)
    script = next((novel / 'story').glob('01*.txt'))
    original = script.read_text()
    saves = tmp / 'Дані гравця/GCDEV/failoria'
    shutil.copytree(fixtures, saves)
    game = clone / 'build-failoria'
    env = dict(os.environ, XDG_DATA_HOME=str(tmp/'Дані гравця'), SDL_VIDEO_DRIVER='dummy',
               SDL_AUDIO_DRIVER='no_such_device')

    def compile_story(count):
        extra = ''.join(f'    "Тест {i}¦Тест {i}¦Test {i}"\n' for i in range(count))
        script.write_text(original.replace('label start:\n', 'label start:\n'+extra, 1))
        subprocess.run([sys.executable, clone/'failoria/compile.py'], check=True, stdout=subprocess.PIPE)
        return (game/'game.lua').read_text()

    def run(code, test):
        (game/'game.lua').write_text(code+'\nfunction update(dt)\n'+test+
                                     '\nA.log("save-test-ok");A.mode("quit",false) end\n')
        with subprocess.Popen([binary, '--project', game], env=env, stdout=subprocess.PIPE,
                              stderr=subprocess.STDOUT, text=True) as proc:
            try:
                output = proc.communicate(timeout=10)[0]
            except subprocess.TimeoutExpired:
                proc.kill()
                raise AssertionError(proc.communicate()[0][-1600:]) from None
            assert proc.returncode == 0 and 'save-test-ok' in output, output

    # Commands added since the v1 samples were taken: slot 1 stands in chapter 1, the others in the prologue.
    added = '24,3,3,3'
    first = compile_story(1)
    run(first, f"local ADDED={{{added}}}" + """
for i=1,4 do
 local before=A.restore(i)
 local p=assert(readSave(i),'v1 slot '..i)
 assert(p.current==before.current+1+ADDED[i] and p.pc==before.pc+1+ADDED[i] and p.screen==before.screen)
 assert(p.hero==before.hero and p.xp==before.xp and p.coins==before.coins)
 for item,n in pairs(before.bag) do assert(p.bag[item]==n) end
end
restore(1)
assert(S.stack[1]==797+ADDED[1] and S.xp==495)
save(5)
restore(2)
assert(S.current==29+ADDED[2] and S.last==28+ADDED[2] and S.options[2][2]==33+ADDED[2])
save(6)
for old,new in pairs(renamed) do assert(address[old] and address[old]==address[new],'renamed line '..old) end
local p=readSave(1)
p.got='no such skill';assert(not validState(p))
p.got='truck';p.spark=15;p.roll={'truck',40};assert(validState(p))
p.roll={'truck'};assert(not validState(p))
restore(3)
assert(S.fight.key=='Fight' and S.fight.pack[1][2]==40)
render()
""")
    for old in fixtures.glob('*.json'):
        assert old.read_bytes() == (saves/old.name).read_bytes()
    data = json.loads((saves/'save-5.json').read_text())
    assert data['sversion']==2 and 'spc' not in data and 'scurrent' not in data
    assert isinstance(data['sstack']['n1'], str)
    second = compile_story(2)
    run(second, f"local ADDED={{{added}}}" + """
restore(5)
assert(S.current==806+ADDED[1] and S.stack[1]==798+ADDED[1] and S.bag.amulet==1)
for i=1,25 do if #S.stack==0 then break end;proceed() end
assert(#S.stack==0)
restore(6)
assert(S.options[2][2]==34+ADDED[2])
action('choice2')
assert(S.current==34+ADDED[2])
for i=1,3 do
 action('profile'..i)
 action('new')
 S.hero='Profile '..i
 action('qs')
 action('save');action('slot2')
end
""")
    run(second, f"local ADDED={{{added}}}" + """
assert(options.active==3)
for i=1,3 do
 action('profile'..i)
 for _,id in ipairs({'continue','ql','slot2'}) do
  action(id)
  assert(S.hero=='Profile '..i)
  action('home')
 end
end
""")
    protected = {0: b'{"broken":', 1: b'{"sversion":999}', 2: b'{"sversion":2,"sstack":{}}'}
    data['sanchor']='missing'
    protected[3] = json.dumps(data).encode()
    for i, raw in protected.items():
        (saves/f'save-{i}.json').write_bytes(raw)
    run(second, f"local ADDED={{{added}}}" + """
action('profile1')
action('new')
for i=0,3 do
 assert(readSave(i)==false)
 local current=S.current
 restore(i);assert(S.current==current)
 save(i)
end
action('home')
""")
    for i, raw in protected.items():
        assert (saves/f'save-{i}.json').read_bytes()==raw
    settings = saves/'settings.vec'
    assert settings.is_file()
    legacy = saves/'save-9.json'
    settings.rename(legacy)
    original_settings = legacy.read_bytes()
    run(second, "assert(options.active==1);action('profile2')")
    assert legacy.read_bytes()==original_settings and settings.is_file()
    run(second, "assert(options.active==2)")
    settings.write_bytes(b'{"sactive":3}')
    snapshot = {f.name: f.read_bytes() for f in saves.iterdir()}
    run(second, f"local ADDED={{{added}}}" + """
assert(settingsProtected and readSave(5)==false)
action('new')
save(5)
action('home')
""")
    assert snapshot == {f.name: f.read_bytes() for f in saves.iterdir()}
    settings.write_bytes(b'{"slang":2,"ssound":true,"smotion":false,"sspeed":1}')
    run(second, "assert(options.lang==2 and options.active==1 and readSave(5))")
    print('OK: v1/v2, inserted dialogue, returns, choices, battle, inventory, profiles, protected files')


with tempfile.TemporaryDirectory() as folder:
    verify(Path(folder))
