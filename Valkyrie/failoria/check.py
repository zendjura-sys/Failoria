"""Run against a temporary copy. The shipping project never contains the test driver."""
from concurrent.futures import ThreadPoolExecutor
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

here = Path(__file__).resolve().parent
src = here.parent / "build-failoria"
binary = Path(sys.argv[1]).resolve()
# A test lives in a function of its own: the game itself uses most of the 200 locals Lua allows in one.
APART = '\n(function()'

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
    # Places of the controls on the 1280×720 canvas.
    resume, fresh, load, mods, settings = [(201,y) for y in (291,357,423,489,555)]
    back, home, accounts, about = (0,0), (627,600), (870,650), (564,83)
    original = [fresh,back,home]
    secondary = original + [accounts,(631,334),(622,268),(959,116),resume]
    replay(secondary, 'title:0')
    replay(secondary+[accounts,(631,196),resume], 'say:4')
    replay([accounts,(631,426)], 'rename:0')
    rename = [accounts,(631,426)]
    replay(rename + [back], "accounts:0")
    replay(rename + [dict(text="Марко"), dict(key="delete"), dict(text="ія"), (630,268)], "accounts:0")
    replay([dict(key="back", press=True, x=201, y=357)], "settings:0")
    replay([settings,about,(640,321),back], "settings:0")
    replay([settings,about,(640,321),back,back], "title:0")
    replay([settings,(447,179),back], "title:0") # The finger on a slider never closes the window.
    down, up, enter = dict(key="down"), dict(key="up"), dict(press=True)
    replay([mods, up, enter], "chapter:5160")
    replay([settings, about, up, up, up, enter], "help:0")
    replay([accounts, down, down, down, down, enter], "rename:0")
    replay([load, down, down, down, enter], "title:0")
    replay([load], "load:0")
    replay([mods,(641,605)], "chapter:5160")
    replay([resume], "title:0")
    replay([fresh,back,home,resume], "say:4")
    replay([settings,about,(640,321)], "updates:0")
    replay([(950,650)], "awards:0")
    replay([(1160,650),back], "title:0")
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
    # Opening: banner, then the sign-in window or a greeting, then the menu. Nothing is skipped or shown twice.
    opening = """
local tick,drawLayer,event,frame,shown,order=update,A.draw,A.event,0,{},{}
local now,name='guest',''
local function saw(text) if not shown[text] then shown[text]=frame;order[#order+1]=text end end
options.lang=2
A.draw=function(layer)
 local t=layer[2]
 if t=='Загрузка' or t=='Проверка аккаунта' or t=='Проверка модов и DLC' or t=='Стой, путник! Покажи пропуск.' or t=='С возвращением, Марко!' or t=='РОДОЛЖИТЬ' then saw(t) end
 drawLayer(layer)
end
A.portal=function() return now,name,false,'','' end
A.intro=function() return true end
function update(dt)
 frame=frame+1
 if CASE=='known' then
  now=frame<200 and 'checking' or frame<310 and 'welcome' or frame<320 and 'loading' or 'ready'
  name=frame<200 and '' or 'Марко'
 elseif CASE=='local' then now=''
 elseif frame==250 then selected='guest';A.event=function() return false,true,0,0,0,'','' end
 elseif frame==251 then A.event=event end
 tick(dt)
 local expected=({guest={'Загрузка','Стой, путник! Покажи пропуск.','РОДОЛЖИТЬ'},
  known={'Загрузка','Проверка аккаунта','С возвращением, Марко!','Проверка модов и DLC','РОДОЛЖИТЬ'},
  ['local']={'Загрузка','РОДОЛЖИТЬ'}})[CASE]
 if frame==600 then
  assert(#order==#expected,table.concat(order,' > '))
  for i,v in ipairs(expected) do assert(order[i]==v,table.concat(order,' > ')) end
  assert(not intro and not menuSince)
  A.mode('opening-'..CASE,false)
 end
end
"""
    for case in ('guest', 'known', 'local'):
        (project/'game.lua').write_text(game+"\nlocal CASE='"+case+"'\n"+opening,encoding='utf8')
        assert run(600)=='opening-'+case
    # The gate: typing, mistakes, a new account, sending once, a refusal, success.
    (project/'game.lua').write_text(game+APART+"""
local now,note,sent,words='guest','',{},{}
local queue={}
options.lang=2
A.draw=function(layer) words[layer[2]]=true end
A.portal=function(command) if command~='' then sent[#sent+1]=command end;return now,now=='welcome' and 'Марко' or '',false,note,'' end
A.enter=function(form) sent[#sent+1]=form;now='signing';note='' end
A.ways=function() return {google=true,registration=true} end
A.intro=function() return true end
A.keyboard=function() return KEYS end
local mode=A.mode
local typing,kind
A.mode=function(s,t,k) typing,kind=t,k;mode(s,t,k) end
A.event=function()
 local e=table.remove(queue,1) or {}
 return e.touch or false,e.press or false,0,e.x or 0,e.y or 0,e.text or '',e.key or ''
end
local tick=update
local function go(n) for _=1,n or 1 do words={};tick(1/60);coroutine.yield() end end
local function tap(id)
 for _,b in ipairs(controls) do
  if b[1]==id then queue[1]={touch=true,press=true,x=b[2]+b[4]/2,y=b[3]+b[5]/2};go(2);return end
 end
 error('No '..id)
end
local function put(text) queue[1]={text=text};go(2) end
local play=coroutine.wrap(function()
 KEYS=false
 go(300)
 assert(words['Стой, путник! Покажи пропуск.'] and not typing)
 tap('enter');assert(words['А кто идёт? Напиши логин.'] and gate.field=='login' and typing and kind=='name')
 put('mar ko1\b2я');assert(gate.login=='marko2',gate.login)
 queue[1]={key='down'};go(2);assert(gate.field=='password' and kind=='password')
 put('secret\b');assert(gate.password=='secre' and words['•••••'] or words['•••••|'])
 tap('show');assert(words['secre'] or words['secre|'])
 tap('fresh');assert(gate.fresh)
 tap('enter');assert(words['Слишком короткий пароль. Нужно не меньше 10 знаков.'] and #sent==0)
 put('t-word');
 KEYS=true;go(1);assert(#controls==3,'only the field on top of the keyboard')
 queue[1]={press=true};go(2);assert(gate.field=='email' and kind=='email')
 queue[1]={key='hidden'};go(2);assert(not typing and not gate.field)
 KEYS=false;go(1)
 tap('field:email');put('odd');tap('enter');assert(gate.note=='bad email')
 put('\b\b\bm@k.ua');tap('enter')
 assert(#sent==1 and sent[1].new and sent[1].login=='marko2' and sent[1].password=='secret-word' and sent[1].email=='m@k.ua')
 assert(gate.password=='' and words['Минутку, сверяю печать…'])
 now='guest';note='taken';go(2);assert(words['Такой герой или почта уже есть в книге. Выбери другое.'])
 tap('old');assert(words['Стой, путник! Покажи пропуск.'])
 tap('login');assert(sent[2]=='login')
 now='browser';note='';go(2);assert(words['Открыть ещё раз'])
 now='welcome';go(3);assert(words['С возвращением, Марко! Проходи!'])
 now='ready';go(400);assert(not intro and not typing and words['РОДОЛЖИТЬ'])
 now='guest';action('gate');go(60);assert(intro and words['Войти в ворота'])
 queue[1]={key='back'};go(120);assert(not intro and #sent==2)
 while true do mode('gate-ok',false);coroutine.yield() end
end)
function update() play() end
end)()
""",encoding='utf8')
    assert run(1200)=='gate-ok'
    print('Gate: typing, mistakes, new account, refusal, browser and success work')
    # Foes with their own strong move show its icon and words.
    (project/'game.lua').write_text(game+APART+"""
function update(dt)
 local function sign(key,turn,attacker)
  S.party={};beginFight{'battle',key,{},'again_'..key};S.screen='battle'
  local b=S.fight;b.turn=turn;b.attacker=attacker or b.attacker
  local seen={};local keep=A.draw;A.draw=function(l) seen[l[2]]=true;keep(l) end
  render();A.draw=keep
  for _,n in ipairs{'spores','acid','bomb','leap'} do if seen['images/item/'..n..'.webp'] then return n,fightText(b) end end
 end
 local a,at=sign('golems',0,2);local g=sign('golems',0,1)
 local q=sign('queen',0);local k=sign('kraken',0);local m,mt=sign('kraken',2)
 assert(a=='spores' and g=='leap' and q=='acid' and k=='leap' and m=='bomb',table.concat({a,g,q,k,m},' '))
 assert(at~='' and mt~='' and at~=mt)
 A.mode('signs-ok',false)
end
end)()
""",encoding='utf8')
    assert run(1)=='signs-ok'
    # Feed a private library through the same menu entry points used by SDL.
    workshop = """
local onlineVersion='1'
local bells=0
local portalCmds={}
local currentDlc={{id='bonus',name='Bonus Pack',size=2097152}}
local progActive=false
local seenText={}
local origDraw=A.draw
A.draw=function(layer)
 if type(layer[2])=='string' then seenText[layer[2]]=true end
 origDraw(layer)
end
options.sound=true
A.sound=function(key) if key=='bell' then bells=bells+1 end end
A.portal=function(cmd)
 if cmd and cmd~='' then portalCmds[#portalCmds+1]=cmd end
 return 'ready','Player',false,'',onlineVersion
end
A.dlcList=function() return currentDlc end
A.portalProgress=function()
 if progActive then return true,524288,1048576,0,2,'bonus' end
 return false,0,0,0,0,''
end
local sampleStory={start=1,nodes={{scene='market',effect='bell',text='Prompt',choices={{text='Left',target=2},{text='Right',target=3}}},
       {text='Left',next=0},{text='Right',next=0}}}
local customLibrary=nil
A.library=function()
 if customLibrary then return customLibrary end
 if onlineVersion=='3' then return {} end
 return {{id='sample',name='Sample',version=onlineVersion,blocked=onlineVersion=='2',
   story=clone(sampleStory)}}
end
local tick=update
function update(dt)
 readPortal()
 -- Save base-game state in slot 1 to verify mod/DLC toggling never alters base progress.
 start();step();S.hero='Марко';S.coins=777;save(1)
 assert(readSave(1) and readSave(1).coins==777)
 action('mods')
 action('story1')
 assert(overlay=='episode' and node.text=='Prompt')
 action('branch2')
 assert(node.text=='Right' and episodeBg=='market' and bells==1)
 action('advance')
 assert(overlay=='mods' and not episode)
 -- Disable and re-enable mod without deletion; base-game save remains intact.
 action('toggleMod:sample')
 assert(options.disabledMods.sample==true)
 action('story1')
 assert(overlay=='mods' and modNotice~='')
 assert(readSave(1) and readSave(1).coins==777)
 action('toggleMod:sample')
 assert(options.disabledMods.sample==nil)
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
 -- Missing dependency, outdated dependency, disabled dependency, version mismatch, and conflict checks.
 customLibrary={{id='addon',name='Addon',version='1',blocked=false,requires={'core_lib'},story=clone(sampleStory)}}
 onlineVersion='10';readPortal();action('story1')
 assert(overlay=='mods' and modNotice:find('core_lib',1,true))
 customLibrary={
  {id='addon',name='Addon',version='1',blocked=false,requires={{id='core_lib',min_version='2'}},story=clone(sampleStory)},
  {id='core_lib',name='Core',version='1',blocked=false,story=clone(sampleStory)}
 }
 onlineVersion='11';readPortal();action('story1')
 assert(overlay=='mods' and modNotice:find('core_lib',1,true) and modNotice:find('v2',1,true))
 customLibrary[2].version='2'
 onlineVersion='12';readPortal();action('story1')
 assert(overlay=='episode');action('close')
 action('toggleMod:core_lib')
 action('story1')
 assert(overlay=='mods' and modNotice:find('core_lib',1,true))
 action('toggleMod:core_lib')
 customLibrary[1].requires=nil;customLibrary[1].min_game='0.99'
 onlineVersion='13';readPortal();action('story1')
 assert(overlay=='mods' and modNotice:find('0.99',1,true))
 customLibrary[1].min_game='0.22';customLibrary[1].conflicts={'core_lib'}
 onlineVersion='14';readPortal();action('story1')
 assert(overlay=='mods' and modNotice:find('core_lib',1,true))
 action('toggleMod:core_lib')
 action('story1')
 assert(overlay=='episode');action('close')
 action('toggleMod:core_lib')
 customLibrary=nil
 -- DLC tab toggle sends dlc_off without deleting cache or touching base save.
 action('modsTab:dlc')
 assert(modsTab=='dlc')
 action('toggleDlc:bonus')
 assert(options.disabledDlc.bonus==true and portalCmds[#portalCmds]=='dlc_off:bonus')
 assert(readSave(1) and readSave(1).coins==777)
 action('toggleDlc:bonus')
 assert(options.disabledDlc.bonus==nil and portalCmds[#portalCmds]=='dlc_off:')
 action('modsTab:mods')
 -- Active download progress renders in mods overlay.
 progActive=true
 onlineVersion='2';readPortal();action('story1')
 assert(overlay=='mods' and library[1].blocked and modNotice~='')
 tick(dt)
 local sawProgress=false
 for txtLine in pairs(seenText) do
  if txtLine:find('50%',1,true) and txtLine:find('bonus',1,true) then sawProgress=true end
 end
 assert(sawProgress,'missing download progress text')
 progActive=false
 onlineVersion='3';readPortal()
 assert(#library==0)
 A.mode('library-ok',false)
end
"""
    (project/'game.lua').write_text(game+'\n'+workshop,encoding='utf8')
    assert run(1)=='library-ok'
    driver = (here/"test.lua").read_text(encoding="utf8")
    def walk(route):
        # Every route in a copy of its own: they can go at the same time.
        copy = Path(temp)/f"route{route}"
        shutil.copytree(project, copy, copy_function=os.link)
        (copy/"game.lua").unlink()
        config = f"\nlocal seed,route,language={20+route},{route},{route%3+1}\n"
        (copy/"game.lua").write_text(game+config+driver,encoding="utf8")
        output = subprocess.run([binary, "--headless", copy, "--frames", "5200"], capture_output=True, text=True, encoding="utf8")
        return route, json.loads(output.stdout)["status"] if output.returncode==0 else output.stderr[-500:]
    with ThreadPoolExecutor(min(4, os.cpu_count() or 1)) as pool:
        for route, status in pool.map(walk, range(1,7)):
            print(route,status,flush=True)
            assert status=="complete", status
