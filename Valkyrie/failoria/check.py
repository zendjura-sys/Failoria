"""Run against a temporary copy. The shipping project never contains the test driver."""
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

here = Path(__file__).resolve().parent
src = here.parent / "build-failoria"
binary = Path(sys.argv[1]).resolve()
with tempfile.TemporaryDirectory(dir=src.parent / 'build') as temp:
    project = Path(temp)/"game"
    if "--packed" in sys.argv[2:]:
        subprocess.run([sys.executable, here.parent/"tools/vep.py", src, project], check=True)
    else:
        shutil.copytree(src, project)
    def run(frames, *args):
        output = subprocess.run([binary, "--headless", project, "--frames", str(frames), *args],
                                capture_output=True, text=True, encoding="utf8")
        if output.returncode:
            raise RuntimeError(output.stderr[-500:])
        return json.loads(output.stdout)["status"]

    def replay(events, status):
        inputs = []
        for i, event in enumerate(events, 1):
            if isinstance(event, dict):
                inputs.append(dict(frame=i, **event))
            else:
                x, y = event
                inputs.append(dict(frame=i, x=x, y=y, press=True) if x else dict(frame=i,key="back"))
        (project/"check.json").write_text(json.dumps(inputs))
        actual = run(len(events)+1, "--replay", "check.json")
        assert actual==status, (events,actual,status)

    # Create a second local player, verify that it cannot resume the first
    # player's game, then switch back and resume the original line.
    original = [(201,376),(0,0),(627,569)]
    secondary = original + [(1120,651),(631,322),(622,448),(1021,122),(201,306)]
    replay(secondary, 'title:0')
    replay(secondary+[(1120,651),(631,235),(201,306)], 'say:2')
    replay([(1120,651),(631,522)], 'rename:0')
    rename = [(1120,651),(631,522)]
    replay(rename + [(0,0)], "accounts:0")
    replay(rename + [dict(text="Марко"), dict(key="delete"), dict(text="ія"), (630,450)], "accounts:0")
    replay([dict(key="back", press=True, x=201, y=376)], "settings:0")
    replay([(201,580),(650,501),(0,0),(0,0)], "title:0")
    down, up, enter = dict(key="down"), dict(key="up"), dict(press=True)
    replay([(201,512), down, enter], "chapter:2359")
    replay([(201,580), up, enter], "help:0")
    replay([(1120,651), down, down, enter], "rename:0")
    replay([(201,443), down, up, enter], "title:0")
    replay([(201,443)], "load:0")
    replay([(201,512),(641,561)], "chapter:2359")
    replay([(201,306)], "title:0")
    replay([(201,376),(0,0),(627,569),(201,306)], "say:2")
    replay([(201,580),(650,501)], "updates:0")
    game = (src/"game.lua").read_text(encoding="utf8")
    for collect in ('true','false'):
        mod_test = """
local tick=update
local frames=0
function update(dt)
 frames=frames+1
 if frames==1 then action('lantern')
 elseif S.screen=='title' then A.mode('done',false);return
 elseif S.screen=='menu' then action(collect and 'choice1' or 'choice2')
 elseif S.screen=='name' then S.edit='Марко';action('next')
 else action('next') end
 if S.screen=='say' and S.oil and S.pc>labels.lantern_light then
  assert((S.bg=='pier_bright')==collect)
 end
 tick(dt)
end
"""
        (project/'game.lua').write_text(game+'\nlocal collect='+collect+'\n'+mod_test, encoding='utf8')
        assert run(80)=='done'
    welcome = """
local tick,drawLayer,frame,seen=update,A.draw,0,{}
A.draw=function(layer)
 assert(layer[1]~='frame' and layer[1]~='plate')
 if layer[1]=='menuText' then seen[layer[2]]=true end
 drawLayer(layer)
end
A.portal=function() return 'welcome','Марко',frame==1,'','' end
options.lang=1
function update(dt)
 frame=frame+1
 tick(dt)
 if frame==2 then
  assert(seen['Вітаємо, Марко!'] and seen['З поверненням, Марко!'])
  A.mode('welcome-ok',false)
 end
end
"""
    (project/'game.lua').write_text(game+'\n'+welcome,encoding='utf8')
    assert run(2)=='welcome-ok'
    # Feed a private library through the same menu entry points used by SDL.
    workshop = """
local onlineVersion='1'
local bells=0
options.sound=true
A.sound=function(key) if key=='bell' then bells=bells+1 end end
A.portal=function() return 'ready','Player',false,'',onlineVersion end
A.library=function()
 if onlineVersion=='3' then return {} end
 return {{id='sample',name='Sample',version=onlineVersion,blocked=onlineVersion=='2',
   story={start=1,nodes={{scene='market',effect='bell',text='Prompt',choices={{text='Left',target=2},{text='Right',target=3}}},
          {text='Left',next=0},{text='Right',next=0}}}}}
end
local tick=update
function update(dt)
 readPortal()
 action('mods')
 action('story1')
 assert(overlay=='episode' and node.text=='Prompt')
 action('branch2')
 assert(node.text=='Right' and episodeBg=='market' and bells==1)
 action('advance')
 assert(overlay=='mods' and not episode)
 library[1].story.media={['images/valley.webp']='webp:AAAA',['audio/tap.ogg']='pcm:AAA'}
 local first=library[1].story.nodes[1]
 first.scene='images/valley.webp';first.effect='audio/tap.ogg'
 local clips=0
 A.sound=function(key) if key=='pcm:AAA' then clips=clips+1 end end
 for pass=1,2 do
  options.sound=pass==1
  action('story1')
  action('branch1')
  assert(episodeBg=='webp:AAAA' and clips==1)
  action('advance')
 end
 onlineVersion='2';readPortal();action('story1')
 assert(overlay=='mods' and library[1].blocked)
 onlineVersion='3';readPortal()
 assert(#library==0)
 tick(dt)
 A.mode('library-ok',false)
end
"""
    (project/'game.lua').write_text(game+'\n'+workshop,encoding='utf8')
    assert run(1)=='library-ok'
    driver = (here/"test.lua").read_text(encoding="utf8")
    for route in range(1,7):
        lang = route%3+1
        config = f"\nlocal seed,route,language={20+route},{route},{lang}\n"
        (project/"game.lua").write_text(game+config+driver,encoding="utf8")
        status = run(2600)
        print(route,lang,status,flush=True)
        assert status=="complete"
