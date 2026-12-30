local gold,cream,muted=0xffdf9fff,0xfff9edff,0xc6c5e6ff
local controls={}
local function draw(typ,value,x,y,w,h,c,size)
 A.draw{typ,value or '',x,y,w,h,c or 0xffffffff,size or 22}
end
local function img(file,x,y,w,h,opacity)
 draw('image',file,x,y,w,h,0xffffff00+(opacity or 255))
end
local function txt(t,x,y,w,h,size,c,align)
 draw(align or 'text',t,x,y,w,h,c or cream,size)
end
local function box(x,y,w,h,c) draw('box','',x,y,w,h,c) end
local function panel(x,y,w,h)
 draw('frame','gui/sys/panel.png',x,y,w,h)
end
local function hot(id,x,y,w,h) controls[#controls+1]={id,x,y,w,h} end
local function button(id,t,x,y,w,h,on,icon,size)
 draw('plate',on and 'gui/sys/plate_hover.png' or 'gui/sys/plate_idle.png',x,y,w,h)
 hot(id,x,y,w,h)
 if icon then img('images/'..icon..'.png',x+18,y+5,h-10,h-10);x=x+h+8;w=w-h-8 end
 txt(t,x+6,y+1,w-12,h-2,size or 23,on and gold or cream)
end
local function particles()
 for i=1,25 do
  local frame=options.motion and ticks or 0
  local d=6+i%4*3
  img('images/spark.png',(i*137+15*math.sin(frame/90+i))%1280,(i*113-frame*.24)%720,d,d,175)
 end
end
local function backdrop(bg)
 if bg=='black' or bg=='white' then box(0,0,1280,720,bg=='black' and 0x030313ff or 0xfffaf0ff);return end
 local key='bg '..bg..'.jpg'
 if not images[key] then key='bg '..assert(D.PLACES[bg],bg)[1]..'.jpg' end
 local color=0xffffffff
 if D.PLACES[bg] and not images['bg '..bg..'.jpg'] then
  local tint=D.PLACES[bg][2]
  if tint~='#ffffff' then color=tonumber(tint:sub(2),16)*256+255 end
 end
 local shake=options.motion and S.shake and S.shake>ticks and math.sin(ticks*2)*6 or 0
 local pad=shake~=0 and 6 or 0
 draw('image','images/'..key,shake-pad,0,1280+pad*2,720,color)
end
local function actor(name,mood,x,y,h)
 if (name=='kaede' and S.travel) or (name=='marianna' and S.trousers) then name=name..'_travel' end
 local path='pose/'..name..'/'..(mood or '')..'.webp'
 if not images[path] then path=name..'.webp' end
 if images[path] then draw('actor','images/'..path,x,y,0,h) end
end
local function stage()
 local prompt=(S.screen=='say' or S.screen=='menu') and P[S.last]
 local cue=prompt and prompt[5]
 if cue=='evening_guests' or cue=='capital_evening' then
  local garden=cue=='evening_guests'
  draw('image',garden and 'images/bg mansion.jpg' or 'images/bg gate.jpg',0,0,1280,720,0x6269b1ff)
  if garden then actor('marianna','love',640,720,710)
  else actor('kaede','joy',308,720,620);actor('toru','thoughtful',966,720,710) end
  return
 end
 backdrop(S.bg)
 if S.screen=='chapter_card' then box(0,0,1280,720,0x130c32bf);img('images/magic_circle.png',288,8,704,704,110);particles();return end
 for i,k in ipairs(S.order) do
  local a=S.actors[k]
  local bob=options.motion and 2*math.sin(ticks*.021+i) or 0
  actor(a.key,a.mood,a.x*1280,a.y*720+bob,a.h*710)
 end
 if S.sparks then particles() end
end
local function validSave(p)
 return type(p)=='table' and p.version==1 and p.screen and P[p.current] and p.pc
   and type(p.hero)=='string' and type(p.xp)=='number' and p.skills and p.actors and true
end
local resume=validSave(A.restore(slot(0)))
local slotLabels={}
local focus,mx,my=nil,0,0
local function lobby()
 img('images/cover.jpg',0,0,1280,720)
 img('gui/shade.png',0,0,1280,720)
 particles()
 img('gui/title/failoria.png',54,36,482,161)
 txt(tr('Не той призов, не та Система','Не тот призыв, не та Система','Wrong Summon, Wrong System'),46,187,502,56,34,gold,'title')
 local rows={
  {'continue',tr('ПРОДОВЖИТИ','ПРОДОЛЖИТЬ','CONTINUE')},
  {'new',tr('НОВА ГРА','НОВАЯ ИГРА','NEW GAME')},
  {'load',tr('ЗАВАНТАЖИТИ','ЗАГРУЗИТЬ','LOAD GAME')},
  {'mods',tr('МОДИ','МОДЫ','MODS')},
  {'settings',tr('НАЛАШТУВАННЯ','НАСТРОЙКИ','SETTINGS')},
  {'quit',tr('ВИХІД','ВЫХОД','QUIT')}
 }
 local widths={{281,189,296,118,333,120},{280,236,241,145,247,148},{227,239,260,128,217,104}}
 -- Align the optical centre of each painted icon to the row.
 local icons={{76,-2,-1},{75,0,0},{76,3,-1},{70,-2,3},{72,3,3},{70,2,3}}
 for i,row in ipairs(rows) do
  local y=306+(i-1)*68.5
  local enabled=i~=1 or resume
  local active=enabled and focus==i
  local x=active and 106 or 100
  if enabled then hot(row[1],55,y-34,443,68) end
  img('gui/title/filigree.png',x,y-32,370,64,active and 245 or 172)
  local icon='gui/title/'..row[1]..'.png'
  local d=icons[i][1]
  local cx=x+icons[i][2]
  local cy=y+icons[i][3]
  draw('image',icon,cx-d/2+1,cy-d/2+3,d,d,0x1208259a)
  img(icon,cx-d/2,cy-d/2,d,d,enabled and 255 or 207)
  if i==3 then img('gui/title/glint.png',cx-16,cy-32,24,24,255) end
  local function label(dx,dy,c)
   draw('inscription',row[2],x+43+dx,y-15+dy,widths[options.lang][i],29,c,62)
  end
  label(2,5,0x1109223a);label(1,4,0x140c2555);label(0,3,0x24112a77)
  label(0,1,0x936346cc)
  local ink=active and 0xffffffff or enabled and 0xfffbf6ff or 0xede2dfca
  label(1,0,ink);label(0,0,ink)
 end
 local p=options.profiles[options.active]
 if focus==7 then box(855,622,389,72,0xffda7888) end
 img('gui/title/account.png',822,615,440,88)
 hot('accounts',822,615,440,88)
 txt(playerName(p),911,625,144,39,28,gold)
 txt('ID: '..p.id,911,659,144,31,20,gold)
 txt(tr('КЕРУВАННЯ','УПРАВЛЕНИЕ','MANAGE'),1118,634,115,24,20,gold)
 txt(tr('АКАУНТОМ','АККАУНТОМ','ACCOUNT'),1118,655,115,24,20,gold)
end
local function dialogue()
 local o=P[S.last];if not o then return end
 img('gui/textbox.png',0,493,1280,227)
 txt(text(names[o[2]]),240,531,855,43,32,gold,'titleLeft')
 local line=text(o[4])
 if o[5]=='evening_guests' and S.screen=='say' then line=line:match('^.-%.') or line end
 txt(line,243,575,812,102,27,cream,'dialogueLeft')
 if S.quick_menu then
  local quick={{'back',tr('Назад','Назад','Back')},{'history',tr('Історія','История','History')},{'skip',tr('Пропуск','Пропуск','Skip')},{'auto',tr('Авто','Авто','Auto')},{'save',tr('Зберегти','Сохранить','Save')},{'qs',tr('Швидко зберегти','Быстро сохранить','Quick save')},{'ql',tr('Швидко відновити','Быстро загрузить','Quick load')},{'settings',tr('Налаштування','Настройки','Settings')}}
  local x=212
  for i,v in ipairs(quick) do
   local w=({74,90,91,65,108,168,169,132})[i]
   hot(v[1],x,678,w,42);txt(v[2],x,693,w,30,16,(v[1]=='auto' and auto or v[1]=='skip' and skip) and gold or muted)
   x=x+w
  end
 end
 if S.hud_on then button('bag',tr('Система','Система','System'),1048,18,213,54,false,'item/bag',20) end
end
local function summary(o)
 panel(213,82,854,556)
 txt(text(o[2]),246,103,788,83,51,gold,'title')
 txt(S.hero..'   ·   '..tr('рівень ','уровень ','level ')..(1+S.xp//60)..'   ·   '..format(S.coins)..'  ◇',260,178,760,54,28)
 local all=clone(S.skills);for _,k in ipairs(S.awakened) do table.insert(all,k) end
 local rows=math.max(1,math.ceil(#all/10));local n=math.ceil(#all/rows)
 for i,k in ipairs(all) do
  img('images/skill/'..k..'.png',640-n*66/2+(i-1)%n*66,232+((i-1)//n)*62,58,58)
 end
 local i=0
 for _,k in ipairs(friends) do
  local p=S.trust[k]
  if p then
   local r=p>=90 and 5 or p>=71 and 4 or p>=46 and 3 or p>=21 and 2 or 1
   local x=243+(i%3)*264;local y=378+(i//3)*57
   txt(lang(D.FRIENDS[k])..' · '..p,x,y,260,29,23,cream)
   txt(lang((index(D.LOVES,k) and D.LOVE_RANKS or D.FRIEND_RANKS)[r]),x,y+27,260,26,19,muted)
   i=i+1
  end
 end
 button('next',tr('Далі','Дальше','Next'),536,550,208,65)
end
local function battleView()
 local b=S.fight
 backdrop(S.bg)
 local count=#b.pack
 for i,k in ipairs(b.team) do
  actor(k:match('%w+'),k:match(' (%w+)'),i==1 and 225 or 454,i==1 and 563 or 514,i==1 and 516 or 371)
 end
 for i,f in ipairs(b.pack) do
  if f[2]>0 then
   local x=count==1 and 924 or (920+(i-2)*212)
   local y=count==1 and 468 or 421+(i%2)*31
   local h=count==1 and 421 or 205
   actor(f[1],b.open[i] and 'scared' or i==b.attacker and 'rage' or 'angry',x,y,h)
   local width=count==1 and 278 or 155
   box(x-width/2,y-h+18,width,10,0x251531ef)
   box(x-width/2,y-h+18,width*f[2]/b.max[i][2],10,i==b.target and gold or 0xfd6275ff)
   if i==b.attacker then img('images/item/'..(b.open[i] and 'stun' or b.intent)..'.png',x-39,math.max(4,y-h-70),78,78) end
   hot('aim'..i,x-width/2,0,width,y)
  end
 end
 panel(17,485,1246,235)
 txt(tr('Здоров’я ','Здоровье ','Health ')..S.health,69,506,270,36,23,cream,'textLeft')
 box(68,548,221,14,0x3e2549ff);box(68,548,221*S.health/100,14,0xff596aff)
 txt(fightText(b),376,492,809,86,26,cream,'textLeft')
 local moves={{'strike',tr('Удар','Удар','Strike'),'item/sword'},{'dodge',tr('Ухил','Уклон','Dodge'),'item/dodge'}}
 for _,k in ipairs({'blade','dash','flurry','tea'}) do
  if own(k) then table.insert(moves,{k,'','skill/'..k}) end
 end
 if (S.bag.potion or 0)>0 and S.health<100 then table.insert(moves,{'potion',tostring(S.bag.potion),'item/potion'}) end
 local x=66
 for i,a in ipairs(moves) do
  local wait=b.wait[a[1]] or 0
  local w=i<=2 and 188 or 132
  button(wait==0 and a[1] or 'wait',wait>0 and tostring(wait) or a[2],x,594,w,70,false,a[3],21)
  x=x+w+12
 end
end
local function skills()
 box(0,0,1280,720,0x0e0a25d6)
 txt(tr('Обери шість навичок','Выбери шесть навыков','Choose six skills')..'     '..#S.skills..' / 6',50,15,1180,66,42,gold,'title')
 for i,key in ipairs(S.offer) do
  local data=D.SKILLS[key]
  local x=36+((i-1)%4)*305;local y=88+((i-1)//4)*148
  img('gui/sys/card_'..data[1]..(index(S.skills,key) and '_on' or '')..'.png',x,y,292,143)
  img('images/skill/'..key..'.png',x+14,y+34,74,74)
  txt(lang(data[2]),x+86,y+11,192,121,21)
  hot('pick'..i,x,y,292,143)
 end
 txt(lang(D.SKILLS[S.highlight or S.offer[1]][3]),100,532,1080,83,23)
 button('confirm',tr('Підтвердити','Подтвердить','Confirm'),450,623,380,73,#S.skills==6)
end
local function bag()
 panel(96,54,1088,622)
 txt(S.hero..'   ·   '..tr('Рівень ','Уровень ','Level ')..(S.xp//60+1)..'   ·   '..S.health..' HP    ·    '..format(S.coins)..' ◇',138,77,1004,74,34,gold,'title')
 local list={}
 for k,n in pairs(S.bag) do if n>0 then list[#list+1]=k end end
 table.sort(list)
 for i,k in ipairs(list) do
  local x=146+(i-1)%10*99;local y=172+((i-1)//10)*94
  local file='item/'..k..'.png'
  if not images[file] then file=D.STAND_IN[k]..'.png' end
  if S.worn[k] then box(x-3,y-3,85,85,0xbb8d4233) end
  img('images/'..file,x,y,77,77)
  txt(tostring(S.bag[k]),x+49,y+51,35,31,20)
  hot('item:'..k,x,y,84,84)
 end
 local item=D.ITEMS[S.item]
 if item then txt(lang(item[1])..' · '..lang(item[2]),150,447,980,70,24) end
 if S.quest then txt(lang(D.QUESTS[S.quest+1][1]),155,514,965,43,24,gold) end
 button('leave',tr('Далі','Далее','Continue'),480,575,320,63)
end
local function pageButtons(total)
 if page>1 then button('prev','‹',189,565,112,65) end
 if page<total then button('more','›',976,565,112,65) end
end
local function popup()
 box(0,0,1280,720,0x08041999)
 if overlay=='bag' then bag();return end
 panel(155,60,970,605)
 button('close','×',981,90,102,56)
 if overlay=='accounts' then
  txt(tr('Локальні профілі','Локальные профили','Local profiles'),225,125,827,70,45,gold,'title')
  for i=1,3 do
   local p=options.profiles[i]
   if p then
    button('profile'..i,playerName(p)..'   ·   ID: '..p.id,302,206+90*(i-1),676,76,i==options.active)
   elseif i==#options.profiles+1 then
    button('profile'..i,tr('+ Додати профіль','+ Добавить профиль','+ Add profile'),302,206+90*(i-1),676,76)
   end
  end
  button('rename',tr('Змінити ім’я','Изменить имя','Rename'),390,485,500,68)
  txt(tr('Збереження доступні лише на цьому пристрої.','Сохранения доступны только на этом устройстве.','Saves are only available on this device.'),225,560,830,46,21,muted)
 elseif overlay=='rename' then
  txt(tr('Ім’я гравця','Имя игрока','Player name'),225,193,827,70,42,gold,'title')
  box(323,295,634,78,0x08071baa)
  txt(S.edit..'|',327,295,626,81,37)
  button('apply',tr('Зберегти','Сохранить','Save'),466,418,348,70)
 elseif overlay=='history' then
  for i=1,4 do
   local l=logbook[#logbook-4*page+i]
   if l then
    local y=123+(i-1)*106
    txt(l[1],230,y,810,31,21,gold,'textLeft')
    txt(l[2],230,y+31,810,71,21,cream,'textLeft')
   end
  end
  pageButtons(math.ceil(#logbook/4))
 elseif overlay=='save' or overlay=='load' then
  txt(overlay=='save' and tr('Зберегти','Сохранить','Save') or tr('Завантажити','Загрузить','Load'),296,102,680,68,42,gold,'title')
  for i=1,6 do
   button('slot'..i,i..'   '..slotLabels[i],212+(i-1)%2*433,192+((i-1)//2)*112,419,94)
  end
 elseif overlay=='mods' then
  txt(tr('Моди','Моды','Mods'),230,114,820,68,44,gold,'title')
  img('images/bg pier.jpg',361,192,558,314)
  button('lantern',lang(D.lantern),300,525,680,81)
 elseif overlay=='updates' then
  local entry=D.updates[page]
  txt(entry[1]..'  ·  '..lang(entry[2]),226,150,826,78,38,gold,'title')
  for i,line in ipairs(entry[3]) do txt(lang(line),247,236+(i-1)*96,788,92,24,cream,'textLeft') end
  pageButtons(#D.updates)
 elseif overlay=='settings' then
  txt(tr('Налаштування','Настройки','Settings'),274,95,715,71,43,gold,'title')
  for i,t in ipairs({'Українська','Русский','English'}) do button('lang'..i,t,239+270*(i-1),195,261,66,options.lang==i) end
  button('sound',tr('Звук','Звук','Audio')..(options.sound and '  ✓' or '  —'),266,303,350,68,options.sound)
  button('motion',tr('Анімація','Анимация','Animation')..(options.motion and '  ✓' or '  —'),655,303,350,68,options.motion)
  button('speed',tr('Авто','Авто','Auto')..'  × '..options.speed,466,400,344,68)
  for i,v in ipairs({{'about',tr('Про гру','Об игре','About')},{'updates',tr('Що нового','Что нового','Updates')},{'help',tr('Допомога','Помощь','Help')}}) do
   button(v[1],v[2],240+(i-1)*268,477,261,56)
  end
  if S.screen~='title' then button('home',tr('Головне меню','Главное меню','Main menu'),393,537,494,70) end
 else
  local about=overlay=='about'
  txt(about and 'Failoria' or overlay=='help' and tr('Допомога','Помощь','Help') or tr('Моди','Моды','Mods'),230,160,820,72,48,gold,'title')
  txt(about and 'GCDEV Studio  ·  Asgard Game Engine' or overlay=='help' and tr('Торкнися екрана або натисни пробіл, щоб читати далі. Цифри — вибір. Esc — меню.','Коснись экрана или нажми пробел для продолжения. Цифры — выбор. Esc — меню.','Tap or press Space to continue. Numbers select choices. Esc opens the menu.'),269,263,742,155,29)
 end
end
local function render()
 controls={}
 local k=S.screen
 local o=P[S.current]
 local elapsed=ticks-(S.start or 0)
 local nextText=tr('Далі','Далее','Next')
 if k=='title' then lobby()
 elseif k=='battle' then battleView()
 elseif k=='chapter' then
  backdrop(S.bg)
  box(0,0,1280,720,({flame=0x330d12ba,clock=0x1c1240ba,portal=0x0d1c44ba,page=0x2c1c14ba})[o[5]])
  img('images/magic_circle.png',285,5,710,710,110)
  particles()
  txt(text(o[2]),195,184,890,63,34,gold,'title')
  img('gui/turn/line.png',274,257,732,21)
  txt(text(o[3]),120,274,1040,137,71,gold,'title')
  img('gui/turn/line.png',274,411,732,21)
  if o[6] then txt(text(o[6]),160,442,960,68,28) end
 else
  stage()
  if k=='say' or k=='menu' then
   dialogue()
   if k=='menu' then
    for i,m in ipairs(S.options) do
     local h=math.min(77,440//#S.options)
     button('choice'..i,text(m[1]),148,487-(#S.options-i+1)*h,984,h-3,false,nil,23)
    end
   end
  elseif k=='name' then
   panel(224,163,832,387)
   txt(text(o[3]),278,196,725,76,42,gold,'title')
   box(327,298,626,78,0x08071baa)
   txt(S.edit..'|',327,295,626,81,37)
   button('next',nextText,466,413,348,72,S.edit~='')
  elseif k=='skill_select' then skills()
  elseif k=='search' then
   panel(330,40,620,117)
   txt(tr('Знайди три речі','Найди три вещи','Find three items')..'   '..#S.found..' / 3',370,64,540,67,32)
   for i,p in ipairs({{'bag',373,533},{'sword',167,413},{'ring',753,593}}) do
    if not index(S.found,p[1]) then
     img('images/spark.png',p[2]-59,p[3]-59,118,118)
     img('images/item/'..p[1]..'.png',p[2]-32,p[3]-32,64,64)
     hot('find:'..p[1],p[2]-71,p[3]-71,142,142)
    end
   end
  elseif k=='sys_menu' then bag()
  elseif k=='chapter_card' then summary(o)
  elseif k=='grab' then
   panel(160,132,960,415)
   txt(text(o[3]),238,168,804,113,27)
   local tries=S.tries or 0
   local slow=tonumber(o[5]:match('[%d.]+'))+tries*.3+(o[5]:find('dash') and own('dash') and .3 or 0)
   S.marker=.5-.5*math.cos(elapsed*math.pi/(slow*60))
   S.width=tonumber(o[5]:match(', ([%d.]+)'))+.05*tries
   box(290,327,700,22,0x080719ff)
   box(640-S.width*700,300,S.width*1400,76,0xffc96caa)
   img(o[2],250+700*S.marker,296,80,80)
   button('catch',text(o[4]),435,420,410,65)
  elseif k=='chase_goblin' then
   panel(170,160,940,370)
   txt(text(D.TRACKS[S.track][1]),225,187,830,153,27)
   button('left',tr('Ліворуч','Налево','Left'),300,366,305,75,own('detector') and D.TRACKS[S.track][2]==0)
   button('right',tr('Праворуч','Направо','Right'),676,366,305,75,own('detector') and D.TRACKS[S.track][2]==1)
  elseif k~='pause' then
   panel(159,111,962,510)
   local header,detail='',''
   if k=='awaken' then
    local sk=D.SKILLS[o[2]]
    header=lang(sk[2]);detail=lang(sk[3]);img('images/skill/'..o[2]..'.png',590,239,100,100)
   elseif k=='quest_close' then
    local q=D.QUESTS[o[2]+1];header=lang(q[1]);detail='+'..S.reward[1]..' XP     ·     +'..format(S.reward[2])..' ◇'
    for i,p in ipairs(q[3]) do
     local file='item/'..p[1]..'.png'
     if not images[file] then file=D.STAND_IN[p[1]]..'.png' end
     img('images/'..file,640-#q[3]*50+(i-1)*100,248,86,86)
    end
   elseif k=='alien_note' then
    header=text(o[2]);for i=3,#o do detail=detail..'   '..text(o[i]) end
   elseif k=='inspect' then
    for i,row in ipairs(D.FANGS) do txt(lang(row[2])..' · '..row[3]..' · '..lang(row[4])..' · '..lang(row[5]),235,155+85*(i-1),810,80,24) end
   elseif k=='conflict' then
    header=lang(D.TORU_ROWS[1][2]);detail=lang(D.TORU_TALENTS)
    txt(lang(D.TORU_ROWS[2][1])..' 300',343,252,590,64,29)
   end
   txt(header,222,137,836,96,38,gold,'title')
   txt(detail,227,322,826,157,24)
   button('next',nextText,480,508,320,67)
  end
 end
 if overlay then controls={};popup() end
 if expiry>ticks and not overlay then
  box(320,21,640,55,0x100c2bcc);txt(message,327,20,626,56,22,gold)
 end
end
