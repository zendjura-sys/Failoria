local gold,cream,muted=0xffdf9fff,0xfff9edff,0xc6c5e6ff
local controls={}
local selected
local function underPointer(x,y)
 for _,b in ipairs(controls) do
  if x>=b[2] and x<b[2]+b[4] and y>=b[3] and y<b[3]+b[5] then return b[1] end
 end
end
local function navigate(key)
 local ids={}
 local interactive=overlay or S.screen=='menu' or S.screen=='battle' or S.screen=='skill_select' or S.screen=='sys_menu' or S.screen=='chase_goblin'
 for _,b in ipairs(controls) do
  if overlay or (S.screen=='menu' and b[1]:match('^choice')) or (interactive and S.screen~='menu' and b[1]~='wait') then
   table.insert(ids,b[1])
  end
 end
 if #ids==0 then return end
 local current=index(ids,selected)
 if not current then
  if key=='up' then return ids[#ids] end
  return ids[ids[1]=='close' and #ids>1 and 2 or 1]
 end
 return ids[1+(current-1+(key=='up' and -1 or 1))%#ids]
end
local veil=1 -- how visible everything drawn now is; the opening fades its texts, windows and buttons with it
local function draw(typ,value,x,y,w,h,c,size)
 c=c or 0xffffffff
 if veil<1 then c=(c&0xffffff00)+math.floor((c&255)*veil) end
 A.draw{typ,value or '',x,y,w,h,c,size or 22}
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
 local focused=selected==id
 draw('plate',(on or focused) and 'gui/sys/plate_hover.png' or 'gui/sys/plate_idle.png',x,y,w,h)
 hot(id,x,y,w,h)
 if focused then img('gui/turn/line.png',x+w*.2,y+h-10,w*.6,9) end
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
local function backdrop(bg,zoom)
 if bg=='black' or bg=='white' then box(0,0,1280,720,bg=='black' and 0x030313ff or 0xfffaf0ff);return end
 local key='bg '..bg..'.jpg'
 if not images[key] then key='bg '..assert(D.PLACES[bg],bg)[1]..'.jpg' end
 local color=0xffffffff
 if D.PLACES[bg] and not images['bg '..bg..'.jpg'] then
  local tint=D.PLACES[bg][2]
  if tint~='#ffffff' then color=tonumber(tint:sub(2),16)*256+255 end
 end
 local shake=options.motion and S.shake and S.shake>ticks and math.sin(ticks*2)*6 or 0
 local pad=(shake~=0 and 6 or 0)+640*((zoom or 1)-1)
 local dy=360*((zoom or 1)-1)
 draw('image','images/'..key,shake-pad,-dy,1280+pad*2,720+dy*2,color)
end
local function portrait(name,mood)
 if (name=='kaede' and S.travel) or (name=='marianna' and S.trousers) then name=name..'_travel' end
 local path='pose/'..name..'/'..(mood or '')..'.webp'
 local alt=({angry='smug',confused='scared',calm='indifferent'})[mood]
 if not images[path] and alt then path='pose/'..name..'/'..alt..'.webp' end
 if not images[path] then path=name..'.webp' end
 return images[path] and 'images/'..path
end
local function actor(name,mood,x,y,h,limit,flip)
 local path=portrait(name,mood)
 if path then A.draw{'actor',path,x,y,limit or 0,h,0xffffffff,22,flipX=flip or false} end
end
-- Pictures of the next lines: the engine decodes them while the player is reading this one.
local foreseen
local function foresee()
 if not A.preload or S.pc==foreseen then return end
 foreseen=S.pc
 local list,known={},{}
 local function want(path) if path and not known[path] and #list<8 then known[path]=true;list[#list+1]=path end end
 local function scan(pc,depth)
  for _=1,24 do
   local op=pc and P[pc]
   if not op or #list>=8 then return end
   local k=op[1]
   pc=pc+1
   if k=='scene' or k=='chapter' then
    local place=k=='scene' and op[2] or op[4]:gsub('^bg ','')
    local key='bg '..place..'.jpg'
    if not images[key] and D.PLACES[place] then key='bg '..D.PLACES[place][1]..'.jpg' end
    want(images[key] and 'images/'..key)
   elseif k=='show' then want(portrait(op[2],op[3]))
   elseif k=='say' and op[2]~='' and op[3]~='' and tags[op[2]] then want(portrait(tags[op[2]],op[3]))
   elseif k=='goto' then pc=op[2]
   elseif k=='jump' then pc=labels[op[2]]
   elseif k=='return' then return
   elseif k=='menu' then
    if depth<1 then for _,o in ipairs(op[2]) do scan(o[2],depth+1) end end
    return
   end
  end
 end
 if S.screen~='title' and S.screen~='quit' then scan(S.pc,0) end
 A.preload(list)
end
local function stage()
 local prompt=(S.screen=='say' or S.screen=='menu') and P[S.last]
 local cue=prompt and prompt[5]
 if cue=='evening_guests' or cue=='capital_evening' then
  local garden=cue=='evening_guests'
  local location=garden and 'roan_house' or 'capital_gate'
  local file='bg '..location..'.jpg'
  if not images[file] then file=garden and 'bg mansion.jpg' or 'bg gate.jpg' end
  local night='bg '..location..'_night.jpg'
  draw('image','images/'..(images[night] and night or file),0,0,1280,720,images[night] and 0xffffffff or 0x7881caff)
  if garden then actor('marianna','love',640,720,710)
  else actor('kaede','joy',308,720,620);actor('toru','thoughtful',966,720,710) end
  return
 end
 backdrop(S.bg)
 if S.screen=='chapter_card' then box(0,0,1280,720,0x130c32bf);img('images/magic_circle.png',288,8,704,704,110);particles();return end
 for i,k in ipairs(S.order) do
  local a=S.actors[k]
  local bob=options.motion and 2*math.sin(ticks*.021+i) or 0
  actor(a.key,a.mood,a.x*1280,a.y*720+bob,a.h*710,nil,a.flip)
 end
 if S.sparks then particles() end
end
local resume=readSave(0) and true or false
local slotLabels={}
local focus,mx,my=nil,0,0
local phase,accountName,firstLogin,pairCode,revision
local library,dlcItems,episode,node,episodeBg={},{},nil,nil,nil
local modsTab,modNotice='mods',''
local dlActive,dlDone,dlTotal,dlItemsDone,dlItemsTotal,dlItem=false,0,0,0,0,''
local cloud,lastCloudStatus={},''
local GAME_VERSION,ENGINE_VERSION='0.22','1.0.0'
local syncedDlcCsv=nil
local function disabledDlcCsv()
 local ids={}
 for id,off in pairs(options.disabledDlc or {}) do
  if off then ids[#ids+1]=id end
 end
 table.sort(ids)
 return table.concat(ids,',')
end
local function syncDisabledDlc(force)
 local csv=disabledDlcCsv()
 if force or csv~=syncedDlcCsv then
  syncedDlcCsv=csv
  if csv~='' or force then A.portal('dlc_off:'..csv) end
 end
end
local function formatBytes(n)
 n=tonumber(n) or 0
 if n>=1048576 then return string.format('%.1f MiB',n/1048576) end
 if n>=1024 then return string.format('%.0f KiB',n/1024) end
 return tostring(math.floor(n))..' B'
end
local function progressText()
 local pct=dlTotal>0 and math.min(100,math.floor(dlDone*100/dlTotal)) or 0
 local label=tr('Завантаження','Загрузка','Downloading')
 if dlItem and dlItem~='' then label=label..': '..dlItem end
 local count=dlItemsTotal>0 and (' · '..math.min(dlItemsDone+1,dlItemsTotal)..'/'..dlItemsTotal) or ''
 if dlTotal>0 then
  return label..' · '..pct..'% ('..formatBytes(dlDone)..' / '..formatBytes(dlTotal)..count..')'
 end
 return label..count
end
local function drawProgressBar(x,y,w,h)
 local ratio=dlTotal>0 and math.min(1,math.max(0,dlDone/dlTotal)) or 0
 box(x,y,w,h,0x0b091fdd)
 if ratio>0 then box(x+2,y+2,math.floor((w-4)*ratio),h-4,0x49b6e0ee) end
 txt(progressText(),x+8,y,w-16,h,18,cream)
end
local function parseVersion(v)
 local out={}
 for part in tostring(v or '0'):gmatch('%d+') do out[#out+1]=tonumber(part) or 0 end
 if #out==0 then out[1]=0 end
 return out
end
local function cmpVersion(a,b)
 local va,vb=parseVersion(a),parseVersion(b)
 local n=math.max(#va,#vb)
 for i=1,n do
  local x,y=va[i] or 0,vb[i] or 0
  if x<y then return -1 elseif x>y then return 1 end
 end
 return 0
end
local function findMod(id)
 for _,item in ipairs(library) do if item.id==id then return item end end
end
local function evaluateMod(m)
 if not m then return {ok=false,disabled=false,blocked=true,reason=''} end
 if options.disabledMods[m.id] then
  return {ok=false,disabled=true,blocked=false,
   reason=tr('Мод вимкнено. Натисніть «Увімкнути», щоб повернути без повторного завантаження.',
             'Мод выключен. Нажмите «Включить», чтобы вернуть без повторной загрузки.',
             'Mod is disabled. Click Enable to restore it without redownloading.')}
 end
 local minG=m.min_game or m.game_version
 if type(minG)=='string' and minG~='' and cmpVersion(GAME_VERSION,minG)<0 then
  return {ok=false,disabled=false,blocked=true,
   reason=tr('Потрібна версія гри '..minG..' або новіша (поточна '..GAME_VERSION..').',
             'Требуется версия игры '..minG..' или новее (текущая '..GAME_VERSION..').',
             'Requires game version '..minG..' or newer (current '..GAME_VERSION..').')}
 end
 if type(m.max_game)=='string' and m.max_game~='' and cmpVersion(GAME_VERSION,m.max_game)>0 then
  return {ok=false,disabled=false,blocked=true,
   reason=tr('Несумісно з версією гри '..GAME_VERSION..' (макс. '..m.max_game..').',
             'Несовместимо с версией игры '..GAME_VERSION..' (макс. '..m.max_game..').',
             'Incompatible with game version '..GAME_VERSION..' (max '..m.max_game..').')}
 end
 local minE=m.min_engine or m.engine_version
 if type(minE)=='string' and minE~='' and cmpVersion(ENGINE_VERSION,minE)<0 then
  return {ok=false,disabled=false,blocked=true,
   reason=tr('Потрібна версія рушія '..minE..' або новіша (поточна '..ENGINE_VERSION..').',
             'Требуется версия движка '..minE..' или новее (текущая '..ENGINE_VERSION..').',
             'Requires engine version '..minE..' or newer (current '..ENGINE_VERSION..').')}
 end
 if type(m.requires)=='table' then
  for _,req in ipairs(m.requires) do
   local depId=type(req)=='table' and req.id or req
   local minV=type(req)=='table' and req.min_version or nil
   if type(depId)=='string' and depId~='' then
    local dep=findMod(depId)
    if not dep then
     return {ok=false,disabled=false,blocked=true,
      reason=tr('Відсутня залежність: '..depId..'. Встановіть її у каталозі.',
                'Отсутствует зависимость: '..depId..'. Установите её в каталоге.',
                'Missing dependency: '..depId..'. Install it from the catalog.')}
    end
    if options.disabledMods[depId] then
     return {ok=false,disabled=false,blocked=true,
      reason=tr('Залежність «'..depId..'» вимкнена. Увімкніть її у списку модів.',
                'Зависимость «'..depId..'» выключена. Включите её в списке модов.',
                'Dependency "'..depId..'" is disabled. Enable it in the mods list.')}
    end
    if type(minV)=='string' and minV~='' and cmpVersion(dep.version or '0',minV)<0 then
     return {ok=false,disabled=false,blocked=true,
      reason=tr('Застаріла залежність «'..depId..'»: потрібна v'..minV..', є v'..tostring(dep.version or '0')..'.',
                'Устаревшая зависимость «'..depId..'»: нужна v'..minV..', есть v'..tostring(dep.version or '0')..'.',
                'Outdated dependency "'..depId..'": requires v'..minV..', installed v'..tostring(dep.version or '0')..'.')}
    end
   end
  end
 end
 if type(m.conflicts)=='table' then
  for _,cid in ipairs(m.conflicts) do
   if type(cid)=='string' and findMod(cid) and not options.disabledMods[cid] then
    return {ok=false,disabled=false,blocked=true,
     reason=tr('Конфлікт із модом «'..cid..'». Вимкніть його, щоб запустити цей мод.',
               'Конфликт с модом «'..cid..'». Выключите его, чтобы запустить этот мод.',
               'Conflicts with active mod "'..cid..'". Disable it to launch this mod.')}
   end
  end
 end
 for _,other in ipairs(library) do
  if other.id~=m.id and not options.disabledMods[other.id] and type(other.conflicts)=='table' then
   for _,cid in ipairs(other.conflicts) do
    if cid==m.id then
     return {ok=false,disabled=false,blocked=true,
      reason=tr('Конфлікт із модом «'..other.id..'». Вимкніть його, щоб запустити цей мод.',
                'Конфликт с модом «'..other.id..'». Выключите его, чтобы запустить этот мод.',
                'Conflicts with active mod "'..other.id..'". Disable it to launch this mod.')}
    end
   end
  end
 end
 if m.blocked then
  local detail=type(m.reason)=='string' and m.reason~='' and lang(m.reason)
   or tr('Заблоковано через конфлікт або відсутню залежність у бібліотеці.',
         'Заблокировано из-за конфликта или отсутствующей зависимости в библиотеке.',
         'Blocked due to a library conflict or missing dependency.')
  return {ok=false,disabled=false,blocked=true,reason=detail}
 end
 return {ok=true,disabled=false,blocked=false,reason=''}
end
local function readPortal()
 local old,prev=revision,phase
 phase,accountName,firstLogin,pairCode,revision=A.portal('')
 if A.portalProgress then
  dlActive,dlDone,dlTotal,dlItemsDone,dlItemsTotal,dlItem=A.portalProgress()
 end
 if A.cloud then
  cloud=A.cloud() or {}
  local st=cloud.status or ''
  if st~=lastCloudStatus then
   lastCloudStatus=st
   if st=='conflict' then
    overlay='cloud_conflict'
   elseif st=='resolved_server' then
    resume=readSave(0) and true or false
    for i=1,6 do
     local p=readSave(i)
     slotLabels[i]=p==false and protectedLabel()
      or p and ((p.hero~='' and p.hero or tr('Герой','Герой','Hero'))..'  ·  '..tr('Рів. ','Ур. ','LV ')..(p.xp//60+1))
      or '—'
    end
    alert(tr('Завантажено з хмари (резервну копію збережено)','Загружено из облака (резервная копия сохранена)','Loaded from cloud (backup saved)'))
   elseif st=='resolved_client' then
    alert(tr('Залишено локальну версію (резервну копію збережено)','Оставлена локальная версия (резервная копия сохранена)','Kept local copy (backup saved)'))
   elseif st=='created' or st=='updated' or st=='unchanged' then
    alert(tr('Синхронізовано з хмарою · v'..tostring(cloud.revision or 1),'Синхронизировано с облаком · v'..tostring(cloud.revision or 1),'Synced with cloud · v'..tostring(cloud.revision or 1)))
   elseif st=='offline' then
    alert(tr('Немає зв’язку. Локальне збереження в безпеці.','Нет связи. Локальное сохранение в безопасности.','Offline. Local save is safe.'))
   end
  end
 end
 if old~=revision or prev~=phase then
  library=A.library()
  dlcItems=A.dlcList and A.dlcList() or {}
  syncDisabledDlc(false)
 end
end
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
 txt(accountName and accountName~="" and accountName or playerName(p),911,625,144,39,28,gold)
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
 txt(S.hero..'   ·   '..tr('рівень ','уровень ','level ')..(1+S.xp//60)..'   ·   '..tr('монет: ','монет: ','coins: ')..format(S.coins),260,178,760,54,28)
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
   txt(lang(D.FRIENDS[k])..' · '..p,x,y,260,29,23,gold)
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
 local team=#b.team
 for i,k in ipairs(b.team) do
  local x=20+(i-.5)*600/team
  actor(k:match('[%w_]+'),k:match(' (%w+)'),x,514,i%2==1 and 467 or 392)
 end
 local boss=count==1
 local span=team>0 and 600 or 1080
 local step=span/count
 local spec=D.FOES[b.key]
 -- Draw distant ranks first. Keep indicators above the sprite bounds.
 for row=0,1 do
  for i,f in ipairs(b.pack) do
   if f[2]>0 and i%2==row then
    local x=boss and 940 or (team>0 and 653 or 100)+(i-.5)*step
    local y=row==0 and 443 or 481
    local h=math.min(boss and 351 or 302,(spec and spec.tall or 610)*2/3)*(row==0 and .84 or 1)
    local width=boss and 278 or math.min(174,step*.8)
    local limit=boss and 626 or step*1.1
    local mood=b.open[i] and 'confused' or i~=b.attacker and 'indifferent' or b.intent=='leap' and 'rage' or 'angry'
    local bob=options.motion and math.sin(ticks*.055+i)*2 or 0
    img('images/shadow.png',x-limit*.43,y-h*.09,limit*.86,h*.13)
    actor(f[1],mood,x,y+bob,h,limit,team>0)
    local bar=y-h-15
    box(x-width/2,bar,width,13,0x251531ef)
    box(x-width/2,bar,width*f[2]/b.max[i][2],13,i==b.target and gold or 0xfd6275ff)
    if i==b.attacker or b.open[i] then
     local icon=b.open[i] and 'item/stun' or trick(b) and 'item/'..trick(b)[1] or b.key=='Duel' and b.intent=='leap' and 'skill/dragon' or 'item/'..b.intent
     local size=math.floor(width/3)
     img('images/'..icon..'.png',x-size/2,bar-size-6,size,size)
    end
    local hit=boss and limit or step
    hot('aim'..i,x-hit/2,bar-width/3-6,hit,y-bar+width/3+6)
   end
  end
 end
 panel(17,485,1246,235)
 txt(tr('Здоров’я ','Здоровье ','Health ')..S.health,69,506,270,36,23,cream,'textLeft')
 box(68,548,280,14,0x3e2549ff);box(68,548,280*S.health/100,14,0xff596aff)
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
 button('confirm',tr('Підтвердити','Подтвердить','Confirm'),450,623,380,73,#S.skills>=1)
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
 if item then txt(lang(item[1])..' · '..lang(item[2]),150,447,980,70,24)
 elseif S.screen=='sys_menu' and not S.worn.sword then txt(tr('Торкнися меча двічі й візьми його в руки. Зілля поверне здоров’я.','Коснись меча дважды и возьми его в руки. Зелье вернёт здоровье.','Tap the sword twice to equip it. Potions restore health.'),150,447,980,70,24) end
 if S.quest then txt(lang(D.QUESTS[S.quest+1][1]),155,514,965,43,24,gold) end
 button('leave',S.screen=='sys_menu' and tr('У дорогу','В дорогу','Onward') or tr('Далі','Далее','Continue'),480,575,320,63,S.screen~='sys_menu' or S.worn.sword)
end
local function pageButtons(total)
 if page>1 then button('prev','‹',189,565,112,65) end
 if page<total then button('more','›',976,565,112,65) end
end
local function popup()
 if overlay=='episode' and episodeBg then
  if episodeBg:sub(1,5)=='webp:' then
   box(0,0,1280,720,0x030313ff)
   img(episodeBg,0,0,1280,720)
  else backdrop(episodeBg) end
  panel(20,430,1240,282)
  button('close','×',1125,447,100,57)
  txt(lang(episode.name),65,449,1030,55,35,gold,'textLeft')
  txt(lang(node.text),65,505,1150,101,25,cream,'textLeft')
  if node.choices then
   local width=1170/#node.choices
   for i,c in ipairs(node.choices) do
    button('branch'..i,lang(c.text),65+(i-1)*width,610,width-20,80)
   end
  else
   button('advance',node.next==0 and tr('Завершити','Завершить','Finish') or tr('Далі','Далее','Next'),420,610,440,80)
  end
  return
 end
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
  if phase=='pair' then
   button('disconnect',tr('Звірте код','Сверьте код','Match code')..' · '..pairCode..'  ×',290,560,700,64)
  elseif phase=='guest' then
   button('login',tr('Увійти','Войти','Sign in')..' · Failoria / Discord',290,560,700,64)
  elseif phase~='' then
   local syncLabel=cloud.status=='conflict'
    and tr('Конфлікт збережень!','Конфликт сохранений!','Save conflict!')
    or cloud.status=='syncing'
    and tr('Синхронізація…','Синхронизация…','Syncing…')
    or tr('Хмарна синхронізація','Облачная синхронизация','Cloud sync')
   button(cloud.status=='conflict' and 'cloudConflict' or 'cloudSync',syncLabel,215,560,395,64,cloud.status=='conflict',nil,20)
   button('disconnect',accountName..' · '..tr('Відключити','Отключить','Disconnect'),625,560,440,64,false,nil,20)
  else
   txt(tr('Локальний режим','Локальный режим','Local mode'),225,560,830,46,21,muted)
  end
 elseif overlay=='cloud_conflict' then
  txt(tr('Конфлікт хмарного збереження','Конфликт облачного сохранения','Cloud save conflict'),210,96,760,64,38,gold,'title')
  txt(tr('Прогрес змінено на двох пристроях. Оберіть версію — інша збережеться як резервна копія.',
         'Прогресс изменён на двух устройствах. Выберите версию — другая сохранится как резервная копия.',
         'Progress diverged on two devices. Pick a copy — the other is kept as a backup.'),210,164,860,54,21,cream)
  local localMeta=type(cloud.client)=='table' and cloud.client or {}
  local serverMeta=type(cloud.server)=='table' and cloud.server or {}
  local function formatTime(ts)
   if type(ts)~='string' or ts=='' then return '—' end
   return ts:gsub('T',' '):gsub('Z',' UTC'):sub(1,23)
  end
  local cards={
   {tr('На цьому пристрої','На этом устройстве','This device'),localMeta,215,
    tostring(localMeta.base_revision or 0)},
   {tr('У хмарі (інший пристрій)','В облаке (другое устройство)','In cloud (other device)'),serverMeta,655,
    tostring(serverMeta.revision or 0)}
  }
  for _,c in ipairs(cards) do
   local x=c[3];local m=c[2]
   box(x,232,410,248,0x171933ee)
   txt(c[1],x+16,244,378,38,24,gold)
   txt(tostring(m.chapter or 'Failoria'),x+16,292,378,56,22,cream)
   txt(tr('Прогрес: ','Прогресс: ','Progress: ')..tostring(m.progress_pct or 0)..'%  ·  v'..c[4],x+16,356,378,38,21,0x56ccf2ff)
   txt(formatTime(m.client_saved_at),x+16,400,378,34,18,muted)
   if m.device_name and m.device_name~='' then
    txt(tostring(m.device_name),x+16,434,378,32,17,muted)
   end
  end
  button('cloudKeepClient',tr('Залишити локальну','Оставить локальную','Keep local copy'),215,512,410,72,false,nil,22)
  button('cloudKeepServer',tr('Завантажити з хмари','Загрузить из облака','Use cloud copy'),655,512,410,72,true,nil,22)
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
  txt(overlay=='save' and tr('Зберегти','Сохранить','Save') or tr('Завантажити','Загрузить','Load'),296,96,680,64,42,gold,'title')
  for i=1,6 do
   button('slot'..i,i..'   '..slotLabels[i],212+(i-1)%2*433,180+((i-1)//2)*106,419,88)
  end
  if phase=='ready' or phase=='offline' then
   local syncLabel=cloud.status=='conflict'
    and tr('Конфлікт збережень · Вирішити','Конфликт сохранений · Решить','Save conflict · Resolve')
    or cloud.status=='syncing'
    and tr('Синхронізація з хмарою…','Синхронизация с облаком…','Syncing with cloud…')
    or tr('Синхронізувати з хмарою','Синхронизировать с облаком','Sync with cloud')
   button(cloud.status=='conflict' and 'cloudConflict' or 'cloudSync',syncLabel,315,528,650,64,cloud.status=='conflict',nil,21)
  end
 elseif overlay=='mods' then
  local showTabs=#library>0 or #dlcItems>0 or phase~='' or dlActive
  if showTabs then
   txt(tr('Моди та DLC','Моды и DLC','Mods & DLC'),208,92,340,52,36,gold,'title')
   button('modsTab:mods',tr('Моди','Моды','Mods')..' ('..#library..')',556,92,204,52,modsTab=='mods',nil,20)
   button('modsTab:dlc','DLC ('..#dlcItems..')',768,92,196,52,modsTab=='dlc',nil,20)
  else
   txt(tr('Моди','Моды','Mods'),230,114,820,68,44,gold,'title')
  end
  if dlActive then drawProgressBar(215,152,850,28) end
  if not showTabs then
   img('images/bg pier.jpg',410,187,460,259)
   button('lantern',lang(D.lantern),300,525,680,81)
  elseif modsTab=='dlc' then
   if #dlcItems==0 then
    txt(tr('Немає підключених DLC. Доступні доповнення з’являться після синхронізації.',
           'Нет подключённых DLC. Доступные дополнения появятся после синхронизации.',
           'No DLC installed yet. Granted add-ons appear here after sync.'),240,248,800,110,23,muted)
   else
    page=math.max(1,math.min(page,math.ceil(#dlcItems/3)))
    for i=1,3 do
     local idx=(page-1)*3+i
     local d=dlcItems[idx]
     if d then
      local y=188+(i-1)*74
      local off=options.disabledDlc[d.id]==true
      box(215,y,660,66,off and 0x16142ecc or 0x1c1b3ecc)
      local label=(d.name and d.name~='' and lang(d.name) or d.id)..' · '..formatBytes(d.size or 0)
       ..(off and tr(' · Вимкнено',' · Выкл.',' · Disabled') or tr(' · Активне',' · Активно',' · Active'))
      txt(label,230,y+4,630,58,21,off and muted or gold,'textLeft')
      button('toggleDlc:'..d.id,off and tr('Увімкнути','Включить','Enable') or tr('Вимкнути','Выключить','Disable'),885,y,180,66,not off,nil,20)
     end
    end
    pageButtons(math.ceil(#dlcItems/3))
   end
   if modNotice~='' then
    box(215,418,850,40,0x19183bdd)
    txt(modNotice,225,420,830,36,18,cream)
   else
    txt(tr('Вимкнення DLC зберігає кеш і не впливає на збереження основної гри.',
           'Выключение DLC сохраняет кэш и не влияет на сохранения основной игры.',
           'Disabling DLC keeps cached files and preserves base-game saves.'),215,420,850,38,18,muted)
   end
   if phase~='' then button('catalog',tr('Каталог','Каталог','Catalog')..' · failoria.sbs',348,468,584,58) end
   button('lantern',lang(D.lantern),310,540,660,62)
  else
   if #library==0 then
    img('images/bg pier.jpg',440,188,400,224)
   else
    page=math.max(1,math.min(page,math.ceil(#library/3)))
    for i=1,3 do
     local idx=(page-1)*3+i
     local m=library[idx]
     if m then
      local y=188+(i-1)*74
      local ev=evaluateMod(m)
      local title=lang(m.name)..' · v'..tostring(m.version)
      if ev.disabled then title=title..tr(' · Вимкнено',' · Выкл.',' · Disabled')
      elseif ev.blocked then title=title..tr(' · Несумісний',' · Несовместим',' · Blocked') end
      button('story'..idx,title,215,y,660,66,ev.ok,nil,21)
      button('toggleMod:'..m.id,ev.disabled and tr('Увімкнути','Включить','Enable') or tr('Вимкнути','Выключить','Disable'),885,y,180,66,not ev.disabled,nil,20)
     end
    end
    pageButtons(math.ceil(#library/3))
   end
   if modNotice~='' then
    box(215,418,850,40,0x3a1426dd)
    txt(modNotice,225,420,830,36,18,0xffcfd6ff)
   end
   if phase~='' then button('catalog',tr('Каталог','Каталог','Catalog')..' · failoria.sbs',348,468,584,58) end
   button('lantern',lang(D.lantern),310,540,660,62)
  end
 elseif overlay=='updates' then
  local entry=D.updates[page]
  txt(entry[1]..'  ·  '..lang(entry[2]),226,150,826,78,38,gold,'title')
  for i,line in ipairs(entry[3]) do txt(lang(line),247,236+(i-1)*96,788,92,24,cream,'textLeft') end
  pageButtons(#D.updates)
 elseif overlay=='settings' then
  txt(tr('Налаштування','Настройки','Settings'),274,95,715,71,43,gold,'title')
  for i,t in ipairs({'Українська','Русский','English'}) do button('lang'..i,t,239+270*(i-1),195,261,66,options.lang==i) end
  button('sound',tr('Звук','Звук','Audio')..(options.sound and tr(' · Увімк.',' · Вкл.',' · On') or tr(' · Вимк.',' · Выкл.',' · Off')),266,303,350,68,options.sound)
  button('motion',tr('Анімація','Анимация','Animation')..(options.motion and tr(' · Увімк.',' · Вкл.',' · On') or tr(' · Вимк.',' · Выкл.',' · Off')),655,303,350,68,options.motion)
  button('speed',tr('Авто','Авто','Auto')..'  × '..options.speed,466,400,344,68)
  for i,v in ipairs({{'about',tr('Про гру','Об игре','About')},{'updates',tr('Що нового','Что нового','Updates')},{'help',tr('Допомога','Помощь','Help')}}) do
   button(v[1],v[2],240+(i-1)*268,477,261,56)
  end
  if S.screen~='title' then button('home',tr('Головне меню','Главное меню','Main menu'),393,537,494,70) end
 else
  local about=overlay=='about'
  txt(about and 'Failoria' or overlay=='help' and tr('Допомога','Помощь','Help') or tr('Моди','Моды','Mods'),230,160,820,72,48,gold,'title')
  txt(about and 'GCDEV Studio  ·  Valkyrie Game Engine' or overlay=='help' and tr('Торкнися екрана або натисни пробіл, щоб читати далі. Цифри — вибір. Esc — меню.','Коснись экрана или нажми пробел для продолжения. Цифры — выбор. Esc — меню.','Tap or press Space to continue. Numbers select choices. Esc opens the menu.'),269,263,742,155,29)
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
  local tone=({flame=0xff8a5cff,clock=0xffe9b8ff,portal=0x8fd0ffff,page=0xf4d7a0ff})[o[5]]
  local function reveal(delay,seconds)
   if not options.motion then return 1 end
   return 1-(1-math.min(1,math.max(0,(elapsed/60-delay)/seconds)))^3
  end
  local function fade(color,value) return (color & 0xffffff00)+math.floor(255*value) end
  backdrop(S.bg,1+.12*(1-reveal(0,9)))
  box(0,0,1280,720,({flame=0x330d12ba,clock=0x1c1240ba,portal=0x0d1c44ba,page=0x2c1c14ba})[o[5]])
  A.draw{'image','images/magic_circle.png',304,11,672,672,fade(tone,.4),22,angle=options.motion and elapsed*.1 or 0}
  particles()
  local offset=o[6] and -30 or 0
  txt(text(o[2]),195,184+offset,890,63,34,fade(tone,reveal(.9,1.1)),'title')
  local progress=reveal(1.2,1)
  if progress>0 then
   for _,y in ipairs({257,411}) do
    img('gui/turn/line.png',640-366*progress,y+offset,732*progress,21,math.floor(255*progress))
   end
  end
  txt(text(o[3]),120,274+offset,1040,137,71,fade(gold,reveal(1.5,1.1)),'title')
  if o[6] then txt(text(o[6]),160,442+offset,960,68,28,fade(cream,reveal(2.4,1.1))) end
 else
  stage()
  if k=='say' or k=='menu' then
   dialogue()
   if k=='menu' then
    for i,m in ipairs(S.options) do
     local h=math.min(76,316//#S.options)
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
   local tries=o[5]:find('tries') and (S.tries or 0) or 0
   local slow=tonumber(o[5]:match('[%d.]+'))+tries*.3+(o[5]:find('dash') and own('dash') and .3 or 0)
   S.marker=.5-.5*math.cos(elapsed*math.pi/(slow*60))
   S.width=tonumber(o[5]:match(', ([%d.]+)'))+.05*tries
   box(290,327,700,22,0x080719ff)
   box(640-S.width*700,300,S.width*1400,76,0xffc96caa)
   img(o[2],250+700*S.marker,296,80,80)
   button('catch',text(o[4]),435,420,410,65)
  elseif k=='chase_goblin' then
   if S.track<=3 then
    panel(170,160,940,370)
    txt(text(D.TRACKS[S.track][1]),225,187,830,153,27)
    button('left',tr('Ліворуч','Налево','Left'),300,366,305,75,own('detector') and D.TRACKS[S.track][2]==0)
    button('right',tr('Праворуч','Направо','Right'),676,366,305,75,own('detector') and D.TRACKS[S.track][2]==1)
   else
    actor('goblin','',640,720,483)
    panel(160,132,960,415)
    txt(tr('Перехопи, коли мішок буде в золотому полі!','Перехвати, когда мешок будет в золотом поле!','Catch it when the sack is in the golden zone!'),238,168,804,113,27)
    local tries=S.tries or 0
    local slow=1.1+tries*.3+((S.misses or 0)==0 and .2 or 0)
    S.marker=.5-.5*math.cos(elapsed*math.pi/(slow*60))
    S.width=.09+.05*tries
    box(290,327,700,22,0x080719ff)
    box(640-S.width*700,300,S.width*1400,76,0xffc96caa)
    img('images/item/bag.png',250+700*S.marker,296,80,80)
    button('catch',tr('Хапай!','Хватай!','Grab!'),435,420,410,65)
   end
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
 if expiry>ticks and not overlay and k~='chapter' and k~='chapter_card' and k~='battle' then
  box(320,21,640,55,0x100c2bcc);txt(message,327,20,626,56,22,gold)
 end
end
