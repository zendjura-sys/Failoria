local function proceed()
 if S.screen=='say' or S.screen=='menu' then
  if S.screen=='say' then seen[S.last]=true end
  history[#history+1]=clone(S)
  if #history>64 then table.remove(history,1) end
 end
 step()
 if S.current then earn() end
end
local function save(n)
 local p=snapshot()
 p.saved=A.date()
 local ok=writeSave(n,p)
 if ok and (n==0 or writeSave(0,p)) then resume=true end
 refreshSlots()
 if not ok and readSave(n)==false then alert(protectedLabel());return end
 alert(ok and tr('Збережено','Сохранено','Saved') or tr('Помилка запису','Ошибка записи','Write error'))
end
local function restore(n)
 local p=readSave(n)
 if p==false then overlay=nil;alert(protectedLabel());return end
 if p then
  S=p;history={};logbook={};S.start=ticks;timeout=ticks+160;overlay=nil;skip=false;auto=false
 else alert(tr('Немає збереження','Нет сохранения','No saved game')) end
end
local effects={bell=true,chime=true,splash=true,door=true,coins=true,wood=true,fire=true,blade=true}
local function enterNode(index)
 node=episode.story.nodes[index]
 local media=episode.story.media or {}
 local bg=media[node.scene]
 if type(bg)=='string' and bg:sub(1,5)=='webp:' then
  episodeBg=bg
 elseif type(node.scene)=='string' and (node.scene=='black' or images['bg '..node.scene..'.jpg']) then
  episodeBg=node.scene
 end
 local clip=media[node.effect]
 if type(clip)=='string' and clip:sub(1,4)=='pcm:' then sound(clip)
 elseif effects[node.effect] then sound(node.effect) end
end
local gateCalled
-- A window opened from another window returns to it.
local cameFrom={}
local shelf={save=true,load=true,cloud=true}
local function open(id)
 if overlay and overlay~=id and not (shelf[overlay] and shelf[id]) then cameFrom[id]=overlay
 elseif overlay and shelf[overlay] then cameFrom[id]=cameFrom[overlay]
 elseif not overlay then cameFrom={} end
 overlay=id;auto=false;skip=false;page=1
end
local heard
local function loudness()
 if not A.volume then return end
 local v=options.volume
 local now=v.master*1000000+v.music*10000+v.ambience*100+v.effects
 if heard==now then return end
 heard=now
 A.volume('music',v.master*v.music/10000);A.volume('ambience',v.master*v.ambience/10000);A.volume('sound',v.master*v.effects/10000)
end
local function slide(id,value)
 local key=id:sub(7)
 value=math.floor(math.max(0,math.min(100,value))+.5)
 if key=='text' then options.textSpeed=value elseif key=='auto' then options.autoSpeed=value elseif key=='glass' then options.glass=math.max(40,value)
 else options.volume[key]=value end
 loudness()
end
local function typing()
 local o=S.screen=='say' and P[S.last]
 return o and typed(utf8.len(text(o[4])))~=nil
end
local function action(id)
 local k=S.screen
 local n=tonumber(id:match('%d+$'))
 if id=='accounts' then open('accounts')
 elseif id:find('^tab:') then settingsTab=id:sub(5)
 elseif id:find('^bookTab:') then bookTab=id:sub(9);page=1
 elseif id:find('^who:') then bookWho=id:sub(5)
 elseif id:find('^slide:') then
  local key=id:sub(7)
  local now=options.volume[key] or ({text=options.textSpeed,auto=options.autoSpeed,glass=options.glass})[key]
  slide(id,now>=100 and 0 or now+10);storeSettings(options)
 elseif id=='langnext' then options.lang=options.lang%3+1;storeSettings(options)
 elseif id:find('^size%d') then options.textSize=n;storeSettings(options)
 elseif id=='defaults' then
  if settingsTab=='sound' then
   options.volume=nil;options.sound=true;for key in pairs(usual) do options[key]=nil end
  else options.motion=true;options.evening=nil;options.motes=nil end
  complete();loudness();storeSettings(options)
 elseif id=='gate' then overlay=nil;gateCalled=true
 elseif id=='disconnect' then A.portal('logout')
 elseif id=='catalog' then A.portal('catalog')
 elseif id=='cloudConflict' then open('cloud_conflict')
 elseif id=='cloudKeepClient' then A.portal('cloud_keep_client');overlay=nil
 elseif id=='cloudKeepServer' then A.portal('cloud_keep_server');overlay=nil
 elseif id=='cloudSync' then
  local targetSlot,saved=nil,nil
  for _,candidate in ipairs({0,1,2,3,4,5,6}) do
   local p=readSave(candidate)
   if type(p)=='table' then targetSlot=candidate;saved=p;break end
  end
  if not saved then
   alert(tr('Немає збереження для синхронізації','Нет сохранения для синхронизации','No local save to sync'))
  else
   local q=saved.quest and D.QUESTS[saved.quest+1]
   local chap=q and lang(q[1]) or ((saved.hero~='' and saved.hero or 'Failoria')..' · LV '..(1+saved.xp//60))
   chap=chap:gsub('[\r\n]',' ')
   local pct=saved.quest and math.min(100,math.floor((saved.quest+1)*100/math.max(1,#D.QUESTS))) or math.min(100,math.floor((saved.xp or 0)/10))
   local slotKey=targetSlot==0 and 'auto' or ('slot_'..targetSlot)
   A.portal('cloud_sync:'..options.active..':'..slot(targetSlot)..':'..slotKey..':'..pct..':'..chap)
  end
 elseif id:match('^story%d+$') then
  local m=library[n]
  if m then
   local ev=evaluateMod(m)
   if ev.ok then
    modNotice='';episode=m;episodeBg='pier';enterNode(m.story.start);overlay='episode'
   else
    modNotice=ev.reason
   end
  end
 elseif id=='modsTab:mods' or id=='modsTab:dlc' then
  modsTab=id:sub(9);page=1;modNotice=''
 elseif id:find('^toggleMod:') then
  local key=id:sub(11)
  if key~='' then
   options.disabledMods[key]=not options.disabledMods[key] or nil
   storeSettings(options)
   modNotice=options.disabledMods[key]
    and tr('Мод вимкнено без видалення файлів. Збереження основної гри не змінено.',
           'Мод выключен без удаления файлов. Сохранения основной игры не затронуты.',
           'Mod disabled without deleting files. Base-game saves are untouched.')
    or tr('Мод знову ввімкнено.','Мод снова включён.','Mod re-enabled.')
  end
 elseif id:find('^toggleDlc:') then
  local key=id:sub(11)
  if key~='' then
   options.disabledDlc[key]=not options.disabledDlc[key] or nil
   storeSettings(options)
   syncDisabledDlc(true)
   modNotice=options.disabledDlc[key]
    and tr('DLC вимкнено без видалення кешу. Збереження основної гри не змінено.',
           'DLC выключено без удаления кэша. Сохранения основной игры не затронуты.',
           'DLC disabled without deleting cache. Base-game saves are untouched.')
    or tr('DLC знову ввімкнено з локального кешу.','DLC снова включено из локального кэша.','DLC re-enabled from local cache.')
  end
 elseif id=='advance' or id:match('^branch%d+$') then
  local target=id=='advance' and node.next or node.choices[n].target
  if target==0 then overlay='mods';episode=nil;node=nil
  else enterNode(target) end
 elseif id:find('^profile') then
  local prev=options.active
  local added=not options.profiles[n]
  if added then options.profiles[n]=profile() end
  options.active=n
  if storeSettings(options) then
   start();S.screen='title';seen={}
   refreshSlots()
   if added then S.edit='';overlay='rename';cameFrom={rename='accounts'} end
  else
   options.active=prev
   if added then options.profiles[n]=nil end
   overlay=nil;alert(tr('Помилка запису','Ошибка записи','Write error'))
  end
 elseif id=='rename' then S.edit=options.profiles[options.active].name;open('rename')
 elseif id=='apply' then
  local p=options.profiles[options.active]
  local old=p.name
  p.name=S.edit:match('^%s*(.-)%s*$')
  if storeSettings(options) then overlay=cameFrom.rename or 'accounts'
  else p.name=old;overlay=nil;alert(tr('Помилка запису','Ошибка записи','Write error')) end
 elseif id=='continue' then restore(0)
 elseif id=='lantern' then start();S.pc=labels.lantern_start;step()
 elseif id=='new' then start();step()
 elseif id=='quit' then S.screen='quit'
 elseif id=='home' then if S.current then save(0) end;start();S.screen='title';expiry=0;refreshSlots()
 elseif id=='close' then
  if overlay=='episode' then overlay='mods';episode=nil;node=nil
  else
   if overlay=='settings' then storeSettings(options) end
   overlay=cameFrom[overlay]
  end
 elseif id=='prev' then page=page-1
 elseif id=='more' then page=page+1
 elseif id=='settings' or id=='history' or shelf[id] or id=='updates' or id=='credits' or id=='help' or id=='mods' or id=='bag' or id=='people' or id=='pause' or id=='awards' then
  open(id)
  if id=='mods' then modNotice='';if #library==0 and #dlcItems==0 and phase=='' then modsTab='mods' end end
  if shelf[id] then refreshSlots() end
 elseif id=='motion' or id=='sound' or id=='evening' or id=='motes' or id:find('^lang%d') then
  if n then options.lang=n else options[id]=not options[id] end
  storeSettings(options)
 elseif id:find('^slot') then
  if overlay=='save' then save(n);overlay=nil else restore(n) end
 elseif id=='qs' then overlay=nil;save(1)
 elseif id=='ql' then restore(1)
 elseif id=='back' then
  if #history>0 then S=table.remove(history);S.start=ticks;auto=false;skip=false;if #logbook>0 then table.remove(logbook) end end
 elseif id=='auto' then auto=not auto;skip=false;timeout=ticks+100
 elseif id=='skip' then skip=not skip;auto=false
 elseif id=='leave' then
  if overlay then overlay=cameFrom[overlay]
  elseif k=='sys_menu' and not S.worn.sword then alert(tr('Торкнися меча двічі, щоб узяти його в руки','Коснись меча дважды, чтобы взять его в руки','Tap the sword twice to equip it'))
  else proceed() end
 elseif id:find('^item:') then
  local key=id:sub(6)
  if S.item==key then
    if key=='potion' and S.health<100 then drink()
    elseif key=='sword' or key=='amulet' then S.worn[key]=true;sound('chisel') end
  end
  S.item=key
 elseif overlay then return
 elseif k=='battle' then
  if id:find('^aim') then if S.fight.pack[n][2]>0 then S.fight.target=n end
  elseif id~='wait' and move(id) then proceed() end
 elseif k=='menu' and n and S.options[n] then
  local nextPC=S.options[n][2]
  history[#history+1]=clone(S);S.pc=nextPC;step()
 elseif k=='name' and id=='next' then
  local key=P[S.current][2]
  if S.edit~='' then S[key]=S.edit end
  proceed()
 elseif k=='skill_select' then
  if id=='confirm' and #S.skills>=1 then proceed()
  elseif id:find('^pick') then
   local key=S.offer[n];S.highlight=key
   local i=index(S.skills,key)
   if i then table.remove(S.skills,i) elseif #S.skills<6 then table.insert(S.skills,key) end
  end
 elseif k=='search' and id:find('^find:') then
  local key=id:sub(6);table.insert(S.found,key);give(key,1);sound('chime');if #S.found==3 then proceed() end
 elseif k=='chase_goblin' then
  if S.track<=3 then
   if D.TRACKS[S.track][2]==(id=='left' and 0 or 1) then S.track=S.track+1;S.start=ticks;sound('chime') else S.misses=(S.misses or 0)+1;sound('wood') end
   if S.track>3 then
    if own('dash') then proceed() else S.tries=0;S.start=ticks end
   end
  elseif id=='catch' then
   local ok=math.abs(S.marker-.5)<=S.width
   if ok or (S.tries or 0)>=2 then S._return=ok;proceed()
   else S.tries=(S.tries or 0)+1;S.start=ticks;sound('wood') end
  end
 elseif k=='grab' then S._return=math.abs(S.marker-.5)<=S.width;proceed()
 elseif id=='next' then if typing() then S.start=-100000 else proceed() end end
end
-- Opening. The splash and the launcher have shown the marks and checked for updates; then go
-- load → poster → auth (account, sign-in window, greeting) → mods → out → menu.
-- intro.at is the start of the stage. What is on screen changes only after the previous thing has faded away.
local intro,menuSince
local hold={load=66,poster=84,mods=54,out=36}
local function curtain(value)
 if options.motion and value<1 then box(0,0,1280,720,math.floor(255*(1-math.max(0,value))+.5)) end
end
local pictures={marks={0x0000008f,274,126,732,245},poster={0x0000001e,274,126,732,245},
 gate={0,759,14,300,100},greeting={0x09092299,350,133,580,194}}
local function picture(name,opacity,bare)
 local p=pictures[name]
 veil=opacity
 if name=='gate' then gate.picture()
 else
  img('images/cover.jpg',0,0,1280,720)
  box(0,0,1280,720,p[1])
 end
 if not bare then img('gui/title/failoria.png',p[2],p[3],p[4],p[5]) end
 if name=='marks' then
  img('gui/title/valkyrie.png',411,395,193,193)
  img('gui/title/gcdev.png',653,371,241,241)
 end
 veil=1
end
local function line(text,y,size)
 return function()
  txt(text,121,y+3,1040,160,size,0x100b22cc,'menuText')
  txt(text,120,y,1040,160,size,0xfffbf6ff,'menuText')
 end
end
local function greeting()
 return (firstLogin and tr('Вітаємо','Добро пожаловать','Welcome') or tr('З поверненням','С возвращением','Welcome back'))..', '..accountName..'!'
end
local function opening(touch,press,x,y,entry,key)
 local busy=phase=='welcome' or phase=='checking' or phase=='loading'
 if not intro then
  if gateCalled and phase~='' then
   intro={stage='auth',at=ticks,view='gate',turned=-60,fade=0}
  elseif busy then
   -- The account answered while the menu was open: the greeting plays over it in the same way.
   intro={stage='auth',at=ticks,view='greeting',turned=-60,fade=0}
  else return false end
  gateCalled=nil
 end
 local function go(stage) intro.stage=stage;intro.at=ticks end
 local stage=intro.stage
 local age=ticks-intro.at
 local waiting=phase=='guest' or phase=='browser' or phase=='signing'
 local ended=hold[stage] and (age>=hold[stage] or touch and stage~='out')
 if stage=='load' and ended then go('poster')
 elseif stage=='poster' and ended then go('auth')
 elseif stage=='auth' then
  if phase=='welcome' then intro.hello=greeting();gate.hello=intro.view=='gate' and intro.hello or nil;intro.said=intro.said or ticks
  elseif phase=='checking' or waiting then intro.hello=nil;gate.hello=nil
  elseif not intro.said or ticks-intro.said>=96 then go((phase=='loading' or phase=='ready' and intro.said) and 'mods' or 'out') end
 elseif stage=='mods' and age>=hold.mods and phase~='loading' then go('out')
 elseif stage=='out' and ended then
  intro=nil;gate.hello=nil;controls={};selected=nil;menuSince=ticks
  return false
 end
 stage=intro.stage

 local face,view,paint
 if stage=='load' then
  face,view,paint='load','marks',line(tr('Завантаження','Загрузка','Loading'),570,42)
 elseif stage=='poster' then view='poster'
 elseif stage=='mods' then
  face,view='mods','greeting'
  local title=line(tr('Перевірка модів і DLC','Проверка модов и DLC','Checking mods and DLC'),351,44)
  paint=function() title();if dlActive then drawProgressBar(240,520,800,34) end end
 elseif stage=='auth' and waiting then face,view,paint='gate','gate',gate.card
 elseif stage=='auth' and gate.hello then face,view,paint='passed','gate',nil
 elseif stage=='auth' and intro.hello then face,view,paint='hello','greeting',line(intro.hello,351,62)
 elseif stage=='auth' and phase=='checking' then
  face,view,paint='check','greeting',line(tr('Перевірка акаунта','Проверка аккаунта','Checking account'),351,44)
 elseif stage=='out' then face,view,paint=intro.key,intro.view,intro.paint end

 -- Background: one picture melts into another.
 view=view or intro.view
 if view~=intro.view then intro.before,intro.view,intro.turned=intro.view,view,ticks end
 local turn=options.motion and math.min(1,(ticks-intro.turned)/30) or 1
 if turn<1 and intro.before then
  picture(intro.before,1,true);picture(view,turn,true)
  -- The title itself glides to its new place.
  local a,b,t=pictures[intro.before],pictures[view],turn*turn*(3-2*turn)
  img('gui/title/failoria.png',a[2]+(b[2]-a[2])*t,a[3]+(b[3]-a[3])*t,a[4]+(b[4]-a[4])*t,a[5]+(b[5]-a[5])*t)
 else picture(view,1) end
 -- Texts and windows: the old one fades out, then the new one fades in.
 if face==intro.key then
  intro.paint=paint
  -- The window waits below until the title has moved up.
  if view~='gate' or turn>=.7 then intro.fade=math.min(1,intro.fade+1/18) end
 else
  intro.fade=intro.fade-1/12
  if intro.fade<=0 or not intro.key or not options.motion then intro.key,intro.paint,intro.fade=face,paint,0;selected=nil end
 end
 controls={}
 if intro.paint then
  veil=options.motion and math.max(0,intro.fade) or 1
  intro.paint()
  veil=1
 end
 if stage=='auth' and waiting and face==intro.key then
  if gate.input(touch,press,x,y,entry,key)=='guest' then go('out') end
 else controls={} end
 if intro.stage=='out' then curtain(1-(ticks-intro.at)/30) end
 A.tracks(options.sound and 'menu_theme' or '','')
 return true
end
-- A new place, a new pose or the start of a battle replaces the old picture softly.
local led
local seenPlace,seenCast,seenScreen
local function blend()
 local place=S.screen=='title' and 'title' or S.bg
 local cast=''
 for _,name in ipairs(S.order or {}) do cast=cast..name..':'..((S.actors[name] or {}).mood or '')..' ' end
 if seenPlace and options.motion and not overlay and not skip and not menuSince then
  if S.screen=='battle' and seenScreen~='battle' then A.transition{kind='iris',frames=34,soft=.35,reverse=true}
  elseif place~=seenPlace then
   A.transition{kind=(place=='title' or seenPlace=='title' or place=='black') and 'fade' or 'dissolve',frames=40}
  elseif cast~=seenCast then A.transition{kind='dissolve',frames=14} end
 end
 seenPlace,seenCast,seenScreen=place,cast,S.screen
end
function update(dt)
 ticks=ticks+1
 local touch,press,choice,x,y,entry,key=A.event()
 readPortal()
 if ticks==1 and A.intro and A.intro() then intro={stage='load',at=1,view='marks',turned=-60,fade=0} end
 if opening(touch,press,x,y,entry,key) then if intro and intro.stage=='auth' and intro.view=='gate' then gate.mode() else A.mode('title:0',false) end;return end
 if S.screen=='quit' then A.mode('quit',false);return end
 local k=S.screen
 local id
 local previous=overlay
 loudness()
 if interactive() then
  if x~=mx or y~=my then
   mx,my=x,y
   selected=underPointer(x,y)
   if not overlay and k=='menu' and selected and not selected:match('^choice') then selected=nil end
   if not overlay and selected=='wait' then selected=nil end
  end
  if key=='up' or key=='down' then selected=navigate(key)
  elseif press and not touch and selected then id=selected end
 end
 if key=='back' then
  id=nil;touch=false
  if overlay then action(overlay=='bag' and 'leave' or 'close') else action(k=='title' and 'settings' or 'pause') end
 elseif (k=='name' and not overlay) or overlay=='rename' then
  if overlay=='rename' and press and not touch and not id then id='apply' end
  if key=='delete' then S.edit=S.edit:sub(1,(utf8.offset(S.edit,-1) or 1)-1) end
  for _,v in utf8.codes(entry) do
   if v==8 then S.edit=S.edit:sub(1,(utf8.offset(S.edit,-1) or 1)-1)
   elseif utf8.len(S.edit)<16 and (v>=65 and v<=90 or v>=97 and v<=122 or v>=1024 and v<=1327 or v==32 or v==39 or v==45 or v==8217) then S.edit=S.edit..utf8.char(v) end
  end
 end
 if touch then id=underPointer(x,y) end
 -- A finger on a slider leads it until it is lifted.
 if overlay=='settings' then
  if touch and id and id:find('^slide:') then led=id;local at=sliders[id];slide(id,(x-at[1])*100/at[2]);id=nil
  elseif led then
   local finger=A.touches and A.touches()[1]
   if finger then local at=sliders[led];slide(led,(finger.x-at[1])*100/at[2]) else led=nil;storeSettings(options) end
  end
 end
 if not overlay and not id and key~='back' then
  if choice>0 and k=='menu' and S.options[choice] then id='choice'..choice
  elseif press then
   if k=='say' or k=='chapter' or k=='pause' or k=='chapter_card' or k=='inspect' or k=='conflict' or k=='quest_close' or k=='alien_note' or k=='awaken' or (k=='name' and not touch) then id='next'
   elseif not touch then id=(k=='chase_goblin' and S.track==4) and 'catch' or ({title=resume and 'continue' or 'new',battle='strike',skill_select='confirm',sys_menu='leave',grab='catch'})[k] end
  elseif k=='say' and (auto and ticks>=timeout and not typing() or skip and seen[S.last] and ticks%4==0) then id='next'
  elseif k=='chapter' and ticks-S.start>=(P[S.current][6] and 276 or 228) or k=='pause' and ticks-S.start>60*P[S.current][2] then id='next' end
 end
 local wait=patience()
 if wait then
  if overlay or intro then S.start=S.start+1
  else
   local left=wait*60-(ticks-S.start)
   if left>0 and left<=180 and left%60==0 then sound('wood') end
   -- Time is up: the story goes on, but another way.
   if left<=0 and not id then
    S.late=true;S._return=false;sound('chisel')
    if k=='search' then for _,key in ipairs({'bag','sword','ring'}) do if not index(S.found,key) then give(key,1) end end;S.found={'bag','sword','ring'} end
    proceed();wait=nil
   end
  end
 end
 if id then action(id) end
 if previous~=overlay or k~=S.screen or touch or id=='prev' or id=='more' then selected=nil end
 if S.screen=='chapter' and k~='chapter' and writeSave(0,snapshot()) then resume=true end
 if S.screen~='quit' then blend();render();foresee() end
 if menuSince then
  curtain((ticks-menuSince)/42)
  if ticks-menuSince>=42 then menuSince=nil end
 end
 A.mode((overlay or S.screen)..':'..(S.current or 0),(S.screen=='name' and not overlay) or overlay=='rename')
 A.tracks(options.sound and (S.screen=='title' and 'menu_theme' or S.music or '') or '',options.sound and (S.ambience or '') or '')
end
