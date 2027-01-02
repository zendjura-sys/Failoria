-- The look of the game: frosted glass over the scene. Sizes are in units of the 1280×720 canvas.
-- Names of pictures and controls stay the same in every language; words go through tr().
local navy,soft,white,blue=0x1b2140ff,0x434b74ff,0xffffffff,0x3f62d8ff
local cream=0xfff9edff
local controls={}
local selected
local function underPointer(x,y)
 for i=#controls,1,-1 do
  local b=controls[i]
  if x>=b[2] and x<b[2]+b[4] and y>=b[3] and y<b[3]+b[5] then return b[1] end
 end
end
local function interactive()
 local k=S.screen
 return overlay or k=='title' or k=='menu' or k=='battle' or k=='skill_select' or k=='sys_menu' or k=='chase_goblin'
end
local function navigate(key)
 local ids={}
 for _,b in ipairs(controls) do
  if index(ids,b[1]) then -- One action may have two buttons.
  elseif overlay or (S.screen=='menu' and b[1]:match('^choice')) or (interactive() and S.screen~='menu' and b[1]~='wait') then
   ids[#ids+1]=b[1]
  end
 end
 if #ids==0 then return end
 local current=index(ids,selected)
 if not current then return key=='up' and ids[#ids] or ids[1] end
 return ids[1+(current-1+(key=='up' and -1 or 1))%#ids]
end
local veil=1 -- how visible everything drawn now is; the opening fades its texts, windows and buttons with it
local function fade(c,k) return (c&0xffffff00)+math.floor((c&255)*math.max(0,math.min(1,k))+.5) end
local function draw(typ,value,x,y,w,h,c,size)
 c=c or white
 if veil<1 then c=fade(c,veil) end
 A.draw{typ,value or '',x,y,w,h,c,size or 22}
end
local function img(file,x,y,w,h,opacity)
 draw('image',file,x,y,w,h,0xffffff00+math.floor(opacity or 255))
end
local function txt(t,x,y,w,h,size,c,align)
 draw(align or 'text',t,x,y,w,h,c or navy,size)
end
-- Words that begin at the top of their place, not in its middle.
local function para(t,x,y,w,size,c)
 local _,_,n=A.measure(t,size,w)
 local h=n*size*1.2+4
 txt(t,x,y,w+8,h,size,c,'textLeft')
 return h
end
local function box(x,y,w,h,c) draw('box','',x,y,w,h,c) end
local function wide(t,size,face) return (A.measure(t,size,nil,face)) end
-- A gradient from top to bottom over a part of the scene.
local function shade(x,y,w,h,from,to,blend)
 A.draw{'round','',x,y,w,h,fade(from,veil),8,to=fade(to,veil),blend=blend}
end
local looks={
 light={0xffffffa8,0xf0f2ff84,0xffffffa6,18},strong={0xfffffff0,0xf6f7ffd0,0xffffffe0,18},
 night={0x262c5cb0,0x161a3ebc,0xffffff57,18},pill={0xffffffbc,0xf4f5ffa8,0xffffffc0,9}}
local function glass(x,y,w,h,radius,look,alpha)
 local s=looks[look or 'light']
 local k=alpha or 1
 A.draw{'glass','',x,y,w,h,fade(s[1],k),math.floor(radius or 20),to=fade(s[2],k),edge=s[3],shadow=s[4],fade=veil}
end
-- The same shape without the blur: for parts that lie on a glass window.
local function plate(x,y,w,h,radius,c,edge,shadow)
 A.draw{'round','',x,y,w,h,fade(c,veil),math.floor(radius or 16),edge=edge and fade(edge,veil) or 0,shadow=(shadow or 0)*veil}
end
local function icon(name,x,y,d,c) draw('image','gui/icon/'..name..'.svg',x,y,d,d,c or navy) end
local function hot(id,x,y,w,h) controls[#controls+1]={id,x,y,w,h} end
local function focusRing(id,x,y,w,h,radius)
 if selected==id then plate(x-4,y-4,w+8,h+8,radius+4,0x3f62d800,blue) end
end
-- kind: nil on a window, 'float' over the scene, 'bare' only words, 'night' on the dark card, 'main' the chief one.
local function button(id,t,x,y,w,h,on,pic,size,kind)
 local radius=math.min(24,h//2)
 size=size or 23
 local ink=(kind=='night' or kind=='nightpill') and white or kind=='main' and white or navy
 if kind=='nightpill' then glass(x,y,w,h,radius,'night')
 elseif kind=='float' or kind=='round' then
  if on then A.draw{'glass','',x,y,w,h,0xfffffff8,radius,to=0xfffffff8,edge=white,shadow=14,fade=veil}
  else glass(x,y,w,h,radius,'pill') end
 elseif kind=='night' then plate(x,y,w,h,radius,0xffffff1c,0xffffff60)
 elseif kind=='main' then plate(x,y,w,h,radius,blue,0xffffff70,10)
 elseif kind~='bare' then plate(x,y,w,h,radius,on and 0xffffffff or 0xfffffff0,on and 0x3f62d8a0 or 0xffffffff,on and 12 or 6) end
 focusRing(id,x,y,w,h,radius)
 hot(id,x,y-3,w,h+6)
 local face=(on or kind=='main') and 'bold' or 'text'
 if pic then
  local d=math.floor(math.min(h*.56,size*1.35))
  if t=='' then icon(pic,x+(w-d)/2,y+(h-d)/2,d,ink);return end
  local room=math.min(wide(t,size,face),w-d-34)
  local left=x+(w-d-10-room)/2
  icon(pic,left,y+(h-d)/2,d,ink)
  txt(t,left+d+10,y,room+4,h,size,ink,face..'Left')
 else txt(t,x+10,y,w-20,h,size,ink,face) end
end
-- The value is taken from the place of the finger: see `drag` in play.lua.
local sliders={}
local function bar(x,y,w,h,part,c)
 plate(x,y,w,h,h/2,0x191e4690,0xffffffc0)
 if part>0 then plate(x+2,y+2,math.max(h-4,(w-4)*math.min(1,part)),h-4,h/2-2,c) end
end

local function motes(count,petals,from)
 if options.motes==false then return end
 local frame=options.motion and ticks or 0
 for i=1,count do
  local twinkle=.5+.5*math.sin(frame*.03+i*2.1)
  local d=10+i%4*5
  local x=(i*197+31+18*math.sin(frame/110+i))%1280
  local y=(from or 0)+(i*131-frame*.16)%(720-(from or 0))
  draw('image','gui/icon/glow.svg',x,y,d,d,0xffefb000+math.floor(70+130*twinkle))
 end
 for i=1,petals or 0 do
  local d=11+i%3*4
  local y=(i*167+frame*(.35+i%3*.12))%780-40
  A.draw{'image','gui/icon/petal.svg',(i*233+40*math.sin(frame/130+i*1.7)+frame*.15)%1340-30,y,d,d,fade(0xffffffd8,veil),22,angle=(i*57+frame*.5)%360}
 end
end
local portrait
function portrait(name,mood)
 -- Festive clothes come by themselves as soon as their pictures are in the game.
 local at,plain=S.current or 0,name
 local function has(kind) return images[name..'_'..kind..'.webp'] end
 if at>=labels.day_tailor and at<labels.chapter_six and has('ball') then name=name..'_ball'
 elseif (S.outfit or '')~='' and has(S.outfit) then name=name..'_'..S.outfit
 elseif name=='toru' and S.armored and has('armor') then name='toru_armor'
 elseif name=='nei' and at>=labels.chapter_nine and has('wounded') then name='nei_wounded'
 elseif name=='soara' and at>=labels.soara_wakes and has('free') then name='soara_free'
 elseif (name=='kaede' and S.travel) or (name=='marianna' and S.trousers) then name=name..'_travel' end
 local path='pose/'..name..'/'..(mood or '')..'.webp'
 local alt=({angry='smug',confused='scared',calm='indifferent',windup='rage',attack='rage',cry='sad',tired='gloomy',shock='scared',determined='angry',grateful='joy',relieved='joy',skeptical='thoughtful',sweet='joy',gloomy='sad',sorrow='sad',proud='smug',sad='sorrow',scared='shock'})[mood]
 if not images[path] and alt then path='pose/'..name..'/'..alt..'.webp' end
 if not images[path] and mood=='angry' then path='pose/'..name..'/rage.webp' end
 -- Tears in a summer hat have no picture of their own: the face matters more than the clothes.
 if not images[path] and S.outfit=='summer' and index({'cry','sad','sorrow','shy'},mood) then
  path='pose/'..plain..'/'..mood..'.webp'
 end
 if not images[path] then path=name..'.webp' end
 if images[path] then return 'images/'..path end
 -- No picture yet: somebody of the same build stands there as a dark shape.
 local other=D.NEWCOMERS[name] or D.STAND_FOE[name]
 if other and other[1]~=name then return portrait(other[1],mood),other[2] and 0x3a3468ff or nil end
end
local function actor(name,mood,x,y,h,limit,flip,tone)
 local path,shape=portrait(name,mood)
 if path then A.draw{'actor',path,x,y,limit or 0,h,fade(shape and shape-255+(tone or white)%256 or tone or white,veil),22,flipX=flip or false} end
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
local resume=readSave(0) and true or false
local mx,my=0,0
local settingsTab='sound'
local bookTab,bookWho='people',nil
-- What lies in the save slots: read from the disk only when a list of them opens.
local slots={}
local chapterAt
local function refreshSlots()
 for i=0,6 do
  local p=readSave(i)
  slots[i]=p and {hero=p.hero~='' and p.hero or tr('Герой','Герой','Hero'),level=p.xp//60+1,place=p.bg,chapter=chapterAt(p.current,p.stack),saved=p.saved or ''} or p
 end
 resume=slots[0] and true or false
end
local phase,accountName,firstLogin,portalNote,revision
local library,dlcItems,episode,node,episodeBg={},{},nil,nil,nil
local modsTab,modNotice='mods',''
local dlActive,dlDone,dlTotal,dlItemsDone,dlItemsTotal,dlItem=false,0,0,0,0,''
local cloud,lastCloudStatus={},''
local GAME_VERSION,ENGINE_VERSION='0.31','1.0.0'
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
 bar(x,y,w,h,dlTotal>0 and dlDone/dlTotal or 0,blue)
 txt(progressText(),x+12,y,w-24,h,18,white,'bold')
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
 phase,accountName,firstLogin,portalNote,revision=A.portal('')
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
    refreshSlots()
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
local earn,render,typed
-- Lua keeps at most 200 locals in one function: the screens live in their own.
local function screens()
local gold,muted=0xffe7adff,0xd3d6f2ff
-- Words in a round button that is as wide as they need. Returns the width.
local function chip(id,t,x,y,h,on,pic,size,kind,right)
 local w=wide(t,size or 23,on and 'bold' or 'text')+(pic and math.floor((size or 23)*1.35)+10 or 0)+46
 button(id,t,right and x-w or x,y,w,h,on,pic,size,kind)
 return w
end
local function toggle(id,x,y,on)
 plate(x,y,76,42,21,on and blue or 0x3c426e66,0xffffffd0)
 plate(on and x+38 or x+4,y+4,34,34,17,white,nil,6)
 focusRing(id,x,y,76,42,21)
end
local function slider(id,x,y,w,value)
 local at=x+w*value/100
 plate(x,y-5,w,10,5,0x3c426e66)
 if value>0 then plate(x,y-5,math.max(10,w*value/100),10,5,blue) end
 plate(at-16,y-16,32,32,16,white,nil,8)
 if selected==id then plate(at-20,y-20,40,40,20,0x3f62d800,blue) end
 hot(id,x-22,y-30,w+44,60)
 sliders[id]={x,w}
end
-- Several choices in one frame.
local function segment(list,x,y,w,h,current,size)
 plate(x,y,w,h,15,0x5a62962e,0xffffffb0)
 local step=(w-8)/#list
 for i,v in ipairs(list) do
  local left=x+4+(i-1)*step
  local on=v[1]==current
  if on then plate(left,y+4,step,h-8,12,white,nil,6) end
  focusRing(v[1],left,y+4,step,h-8,12)
  txt(v[2],left+4,y,step-8,h,size or 22,navy,on and 'bold' or 'text')
  hot(v[1],left,y-5,step,h+10)
 end
end
local function cross(x,y)
 plate(x,y,54,54,27,0xffffffa0,0xffffffd0,5)
 focusRing('close',x,y,54,54,27)
 icon('close',x+14,y+14,26)
 hot('close',x-8,y-8,70,70)
end
-- Everything behind a window melts: no heads above it and no legs under it.
local function melt(c) draw('mist','',0,0,1280,720,c or 0xc9cdeaff) end
local function window(x,y,w,h,title,closing)
 glass(x,y,w,h,26,'strong')
 if title then txt(title,x+38,y+18,w-76-(closing and 130 or 0),58,33,navy,closing and 'boldLeft' or 'bold') end
 if closing then cross(x+w-78,y+18) end
end
-- Windows that come from the story have an owner, and the owner is seen at once:
-- own — the System of the hero, toru — the dragon's one, eye — the cursed eye of Sein, guild — a parchment of the guild,
-- heaven — a form of the goddess's office.
local tones={
 own={0x16306ce6,0x0a1240f0,0x7fd6ffff,0xeef8ffff,0x9fdcffff,0x8ea8e8ff},
 toru={0x541a14ec,0x1c0809f4,0xff9a5cff,0xffeedcff,0xffb98aff,0xc79a98ff},
 eye={0x50164cec,0x1b0724f4,0xff74c8ff,0xffe9f8ff,0xff9bd8ff,0xc79acfff},
 guild={0xfff4d6fa,0xf0d9a8f6,0xb07a30ff,0x4a2f16ff,0x94591aff,0xe8d4b0ff},
 heaven={0xfffdf2fa,0xefe9fff4,0xd9a741ff,0x37346aff,0xa8751cff,0xded8f6ff}}
-- corners, a second thin line and the tag with the owner's name; returns the colours.
local function systemFrame(tone,x,y,w,h,tag,accent)
 local t=tones[tone]
 local edge=accent or t[3]
 local dark=tone=='own' or tone=='toru' or tone=='eye'
 local radius=tone=='guild' and 8 or tone=='heaven' and 26 or 14
 A.draw{'glass','',x,y,w,h,t[1],radius,to=t[2],edge=edge,shadow=22,fade=veil}
 plate(x+9,y+9,w-18,h-18,math.max(4,radius-6),0xffffff00,fade(edge,.45))
 if dark then
  -- A torn or a straight bracket in every corner.
  for _,c in ipairs{{x-5,y-5,1,1},{x+w+5,y-5,-1,1},{x-5,y+h+5,1,-1},{x+w+5,y+h+5,-1,-1}} do
   local px,py=c[1],c[2]
   box(c[3]>0 and px or px-46,c[4]>0 and py or py-4,46,4,edge)
   box(c[3]>0 and px or px-4,c[4]>0 and py or py-46,4,46,edge)
  end
  -- The light that runs down the window.
  if options.motion then
   local run=(ticks*1.6)%(h+160)-80
   if run>10 and run<h-34 then shade(x+12,y+run,w-24,22,fade(edge,0),fade(edge,.16)) end
  end
 else
  for _,c in ipairs{{x+22,y+22},{x+w-22,y+22},{x+22,y+h-22},{x+w-22,y+h-22}} do icon('star',c[1]-8,c[2]-8,16,edge) end
 end
 if tag then
  local tw=wide(tag,17,'bold')+64
  plate(x+w/2-tw/2,y-20,tw,40,tone=='guild' and 6 or 20,dark and 0x0b1030ff or edge,edge,10)
  icon(tone=='eye' and 'eye' or tone=='guild' and 'quest' or tone=='heaven' and 'star' or tone=='toru' and 'quick' or 'target',x+w/2-tw/2+14,y-9,18,dark and edge or white)
  txt(tag,x+w/2-tw/2+36,y-20,tw-46,40,17,dark and t[4] or white,'bold')
 end
 return t[4],t[5],dark
end
-- Places under an open sky get a light evening tint, a few lights and petals.
local sky={}
for name in ('meadow road mountain_road mountains crossroads market capital_gate gate roan_house crater_day luntatta einark tavern camp_forest'):gmatch('%S+') do sky[name]=true end
local function evening(power)
 if options.evening==false then return end
 shade(-10,-10,1300,400,fade(0x4a46aa78,power),fade(0xffb09640,power),'multiply')
 shade(-10,390,1300,340,fade(0xffb09640,power),fade(0x28306e58,power),'multiply')
end
local function backdrop(bg,zoom)
 if bg=='black' or bg=='white' then box(0,0,1280,720,bg=='black' and 0x030313ff or 0xfffaf0ff);return end
 local key='bg '..bg..'.jpg'
 if not images[key] then key='bg '..assert(D.PLACES[bg],bg)[1]..'.jpg' end
 local color=white
 if D.PLACES[bg] and not images['bg '..bg..'.jpg'] then
  local tint=D.PLACES[bg][2]
  if tint~='#ffffff' then color=tonumber(tint:sub(2),16)*256+255 end
 end
 local shake=options.motion and S.shake and S.shake>ticks and math.sin(ticks*2)*6 or 0
 local pad=(shake~=0 and 6 or 0)+640*((zoom or 1)-1)
 local dy=360*((zoom or 1)-1)
 draw('image','images/'..key,shake-pad,-dy,1280+pad*2,720+dy*2,color)
 if sky[bg] or not images['bg '..bg..'.jpg'] and D.PLACES[bg] and sky[D.PLACES[bg][1]] then evening(1) end
end
-- How much of the picture above the head is empty, and who is drawn larger than the others.
local empty={ant=.285,demon_soldier=.144,dog=.08,dragonling=.145,foxfire=.04,mimic=.38,mushroom=.065,owl=.09,panta=.094,rat=.09,slime=.43,spirit=.08,rozuke=.055}
local build={merchant=.9,demon=1.03,elia_mini=1}
-- A face in a round frame. The place of the face comes from the same table as the cut-in portraits.
local function face(name,mood,x,y,d)
 local path,shape=portrait(name,mood)
 if not path then return end
 local at=D.FACES_AT[name] or {380,90}
 plate(x-3,y-3,d+6,d+6,(d+6)/2,0xeef1ffff,white,6)
 local side=300
 if path:find('hero_ball',1,true) then at={278,0};side=400 -- The head is in one place on all of them.
 elseif path:find('hero_summer',1,true) or path:find('hero_auction',1,true) then at={path:find('shock',1,true) and 225 or 265,0};side=400
 elseif name=='hero' then at=D.HERO_AT[mood or 'smile'] or {285,0};side=400 else at={at[1]-30,math.max(0,at[2]-30)} end
 A.draw{'image',path,x,y,d,d,fade(shape or white,veil),22,src={at[1],at[2],side,side},radius=d/2}
end
-- ---- the scene ------------------------------------------------------------
-- The chapter that is going on at this instruction.
local chapterPages={}
function chapterAt(pc,stack)
 -- Dates and the ball are called from different chapters: the call site knows which one it is.
 if pc>=labels.day_luntatta and pc<labels.chapter_six and stack and #stack>0 then
  pc=stack[1]-1
 end
 local known=chapterPages[pc]
 if known==nil then
  known=false
  for i=pc,1,-1 do if P[i][1]=='chapter' then known=i;break end end
  -- The words before the first title belong to the prologue.
  for i=pc,known and 0 or #P do if P[i][1]=='chapter' then known=i;break end end
  chapterPages[pc]=known
 end
 return known and P[known]
end
local function chapterTitle(op) return op and lang(op[2])..'  ·  '..lang(op[3]) or 'Failoria' end
local stands={} -- Where everybody stands now: they step aside softly.
local lit={} -- Who speaks has the true colours, everybody else is darker.
local function light(k,speaks)
 local goal=speaks and 1 or 0
 lit[k]=options.motion and lit[k] and lit[k]+(goal-lit[k])*.16 or goal
 local c=math.floor(140+115*lit[k]+.5)
 return c*0x1000000+c*0x10000+math.min(255,c+14)*0x100+255
end
-- A whole painted scene fills the screen, with everybody already in it.
local function painted() return S.bg:sub(1,3)=='cg_' and images['bg '..S.bg..'.jpg'] end
local function stage()
 local prompt=(S.screen=='say' or S.screen=='menu') and P[S.last]
 local cue=prompt and prompt[5]
 if cue=='evening_guests' or cue=='capital_evening' then
  local garden=cue=='evening_guests'
  local location=garden and 'roan_house' or 'capital_gate'
  local file='bg '..location..'.jpg'
  if not images[file] then file=garden and 'bg mansion.jpg' or 'bg gate.jpg' end
  local night='bg '..location..'_night.jpg'
  draw('image','images/'..(images[night] and night or file),0,0,1280,720,images[night] and white or 0x7881caff)
  if garden then actor('marianna','love',640,720,665,nil,nil,light('marianna',tags[prompt[2]]=='marianna'))
  else actor('kaede','joy',308,720,620,nil,nil,light('kaede',tags[prompt[2]]=='kaede'));actor('toru','thoughtful',966,720,665,nil,nil,light('toru',tags[prompt[2]]=='toru')) end
  motes(14,0)
  return
 end
 backdrop(S.bg)
 if painted() then motes(10,0);return end -- Everybody is already in the picture.
 if S.screen=='chapter_card' then motes(20,0);return end
 if sky[S.bg] then motes(9,0) end
 local people,speaker=0,prompt and tags[prompt[2]]
 for _,k in ipairs(S.order) do if S.actors[k].h==1 and S.actors[k].y==1 then people=people+1 end end
 if not S.actors[speaker] then speaker=nil end
 for i,k in ipairs(S.order) do
  local a=S.actors[k]
  local x,y,h=a.x*1280,a.y*720,a.h*710
  if a.h==1 and a.y==1 then
   -- People are seen from the knees up with the head under the top line; three of them stand wider and smaller.
   h=668*(build[a.key] or 1)*(people>=3 and .9 or 1)
   if people>=3 then x=640+(x-640)*1.14 end
   if people==2 then
    -- Two never stand closer than their shoulders allow.
    local other
    for _,n in ipairs(S.order) do local b=S.actors[n];if n~=k and b.h==1 and b.y==1 then other=b.x*1280 end end
    local gap=520-math.abs(x-other)
    if gap>0 then x=math.max(250,math.min(1030,x+(x<other and -gap or gap)/2)) end
   end
   -- The answers are on the right, so all step to the left of them.
   if S.screen=='menu' then x=people==1 and 340 or people==2 and 210+(x-210)*.5 or 130+(x-130)*.5;h=h*(people>=3 and .86 or .95) end
   local was=stands[k]
   if options.motion and was and was[2]==S.bg and was[3]>=ticks-2 then x=was[1]+(x-was[1])*.14;h=was[4]+(h-was[4])*.14 end
   stands[k]={x,S.bg,ticks,h}
  elseif a.y>.6 then
   h=math.min(h,(y-78)/(1-(empty[a.key] or 0))) -- Large beasts keep their heads on the screen.
  end
  local bob=options.motion and 2*math.sin(ticks*.021+i) or 0
  actor(a.key,a.mood,x,y+bob,h,nil,a.flip,light(k,not prompt or speaker==k or S.bg:sub(1,3)=='cg_'))
 end
 if sky[S.bg] then motes(0,5) end
 if S.sparks then motes(26,0) end
end
local function caps(words,x,y,h,size,c,face)
 -- Small capitals: the first letter of every word is larger and all stand on one line.
 local large=math.floor(size*1.28)
 for word in words:gmatch('%S+') do
  local cut=(utf8.offset(word,2) or #word+1)
  for i,part in ipairs{word:sub(1,cut-1),word:sub(cut)} do
   if part~='' then
    local s=i==1 and large or size
    local w=wide(part,s,'title')+1
    local top=y-(i==1 and (large-size)*.22 or 0)
    for _,d in ipairs{{0,3,0x0f164a90},{2,2,0x0f164a70},{-1,2,0x0f164a70},{0,0,c},{.7,0,c}} do
     txt(part,x+d[1],top+d[2],w+6,h,s,d[3],'titleLeft')
    end
    x=x+w
   end
  end
  x=x+size*.32
 end
 return x
end
local function onlineState()
 if phase=='ready' then return tr('У мережі','В сети','Online'),0x6ff0b4ff end
 if phase=='offline' then return tr('Без мережі','Нет связи','Offline'),0xffc46bff end
 if phase=='' then return tr('На пристрої','На устройстве','On device'),0xc9d2ffff end
 return tr('Гість','Гость','Guest'),0xc9d2ffff
end
local function lobby()
 img('images/cover.jpg',0,0,1280,720)
 draw('image','gui/icon/shade.svg',0,0,660,720,0x163290a8)
 motes(14,7)
 img('gui/title/failoria.png',62,38,470,157)
 for _,d in ipairs{{1,2,0x0f164aa0},{0,0,cream}} do
  txt(tr('Не той призов, не та Система','Не тот призыв, не та Система','Wrong Summon, Wrong System'),60+d[1],194+d[2],474,40,29,d[3],'title')
 end
 if overlay then return end
 local rows={
  {'continue',tr('ПРОДОВЖИТИ','ПРОДОЛЖИТЬ','CONTINUE')},
  {'new',tr('НОВА ГРА','НОВАЯ ИГРА','NEW GAME')},
  {'load',tr('ЗАВАНТАЖИТИ','ЗАГРУЗИТЬ','LOAD GAME')},
  {'mods',tr('МОДИ','МОДЫ','MODS')},
  {'settings',tr('НАЛАШТУВАННЯ','НАСТРОЙКИ','SETTINGS')},
  {'quit',tr('ВИХІД','ВЫХОД','QUIT')}
 }
 for i,row in ipairs(rows) do
  local y=258+(i-1)*66
  local enabled=i~=1 or resume
  local active=enabled and selected==row[1]
  local x=active and 146 or 138
  local c=active and white or enabled and 0xfff4cfff or 0xfff4cf70
  if active then draw('image','gui/icon/glow.svg',84,y+1,64,64,0xffe9a8d0) end
  icon('star',active and 101 or 104,y+(active and 18 or 21),active and 30 or 24,c)
  caps(row[2],x,y,66,36,c)
  if enabled then hot(row[1],70,y,440,66) end
 end
 txt('v'..GAME_VERSION..'  ·  GCDEV Studio',38,677,420,30,18,0xffffffd8,'textLeft')
 button('langnext',({'UA','RU','EN'})[options.lang],1168,28,72,50,false,nil,22,'nightpill')
 -- The card of the player stays dark: it stands out on the bright picture.
 local x,y=788,498
 glass(x,y,460,192,22,'night')
 local save=slots[0]
 face('hero','joy',x+24,y+20,76)
 local status,tone=onlineState()
 local sw=wide(status,18)+44
 txt(accountName and accountName~='' and accountName or playerName(options.profiles[options.active]),x+118,y+18,460-118-sw-34,42,28,white,'titleLeft')
 txt(save and lang(save.chapter[2])..'  ·  '..tr('рівень ','уровень ','level ')..save.level or tr('Пригода ще попереду','Приключение ещё впереди','The adventure awaits'),x+118,y+60,320,30,20,muted,'textLeft')
 plate(x+460-sw-20,y+20,sw,36,18,fade(tone,.2),fade(tone,.75))
 plate(x+460-sw-4,y+33,10,10,5,tone)
 txt(status,x+460-sw+14,y+20,sw-30,36,18,tone,'textLeft')
 box(x+24,y+112,412,1,0xffffff55)
 button('accounts',tr('Профіль','Профиль','Profile'),x+20,y+126,136,52,false,'user',20,'night')
 button('awards',tr('Нагороди','Награды','Awards'),x+162,y+126,140,52,false,'cup',20,'night')
 button('cloud',tr('Хмара','Облако','Cloud'),x+308,y+126,132,52,false,'cloud',20,'night')
end
-- ---- conversation ---------------------------------------------------------
-- How many letters of the line are already seen; nil when all of them are.
function typed(length)
 local speed=options.textSpeed or 60
 if speed>=100 or not options.motion or skip then return end
 local n=math.floor((ticks-(S.start or 0))*(.2+(speed/100)^1.5*1.6))
 if n<length then return n end
end
local function header()
 shade(-10,-10,1300,128,0x10164ab4,0x10164a00)
 local op=S.current and chapterAt(S.current,S.stack)
 if op then
  local t=lang(op[2])..'  //  '..lang(op[3])
  txt(t,41,24,760,46,25,0x10164ab0,'textLeft');txt(t,40,22,760,46,25,white,'textLeft')
 end
 local x=1186
 button('pause','',x,18,58,58,false,'menu',26,'round')
 if S.hud_on then
  button('bag','',x-72,18,58,58,false,'bag',26,'round')
  button('people','',x-144,18,58,58,false,'heart',26,'round')
 end
end
local function dialogue()
 local o=P[S.last];if not o then return end
 local asking=S.screen=='menu'
 local clear=(options.glass or 70)/70
 glass(64,508,1152,188,24,'light',clear)
 local name=text(names[o[2]])
 if name~='' then
  local w=math.max(120,wide(name,28,'bold')+56)
  glass(104,478,w,56,18,'strong')
  txt(name,104,477,w,56,28,navy,'bold')
 end
 local line=text(o[4])
 if o[5]=='evening_guests' and S.screen=='say' then line=line:match('^.-%.') or line end
 local size=({25,28,32})[options.textSize or 2]
 while size>18 do
  local _,_,n=A.measure(line,size,1052)
  if n*size*1.24<=134 then break end
  size=size-1
 end
 local length=utf8.len(line)
 local n=not asking and typed(length) or nil
 A.draw{'richLeft',(line:gsub('{','{{')),114,546,1056,140,navy,size,reveal=n or -1}
 if not n and not asking then
  local d=options.motion and 3*math.sin(ticks*.09) or 0
  plate(1162,648+d,22,22,4,0xffffff00)
  icon('mark',1158,646+d,30,white)
 end
 if S.quick_menu then
  local quick={{'settings',tr('Налаштування','Настройки','Settings'),'gear'},{'save',tr('Зберегти','Сохранить','Save'),'save'},{'history',tr('Історія','История','History'),'log'},
   {'skip',tr('Пропуск','Пропуск','Skip'),'skip'},{'auto',tr('Авто','Авто','Auto'),'auto'}}
  local x=1216
  for _,v in ipairs(quick) do
   x=x-chip(v[1],v[2],x,440,52,v[1]=='auto' and auto or v[1]=='skip' and skip,v[3],21,'float',true)-10
  end
  if #history>0 then button('back','',x-52,440,52,52,false,'back',21,'float') end
 end
 header()
end
local function choices()
 local n=#S.options
 local step=math.min(86,338//n)
 local h=step-12
 -- Over a painted scene the answers stand lower, so they do not hide the faces.
 local y=painted() and 430-n*step or math.max(92,258-n*step/2)
 for i,m in ipairs(S.options) do
  local id='choice'..i
  local t=text(m[1])
  local w=560
  local on=selected==id
  glass(656,y,w,h,18,on and 'strong' or 'light',on and 1 or 1.12)
  focusRing(id,656,y,w,h,18)
  txt(t,684,y,w-50,h,math.min(26,h//2),navy,'textLeft')
  hot(id,656,y-5,w,h+10)
  y=y+step
 end
end
-- ---- chapters and the summary --------------------------------------------
local ranks={ex={0xc98a12ff,'EX'},sss={0xa24be0ff,'SSS'},ss={0xe0457fff,'SS'},s={0xe2682aff,'S'},a={0xd23f3fff,'A'},
 b={0x2f74e0ff,'B'},c={0x1f9a9cff,'C'},d={0x2f9e5bff,'D'},e={0x6f7f9cff,'E'},f={0x8d8672ff,'F'}}
-- The mark of a rank: a coloured tag with white letters.
local function badge(rank,x,y,h)
 local r=ranks[rank]
 local size=math.floor(h*.68)
 local w=math.floor(math.max(h*1.25,wide(r[2],size,'bold')+h*.7))
 plate(x,y,w,h,h/2,r[1],0xffffffd0)
 txt(r[2],x,y,w,h,size,white,'bold')
 return w
end
local function divider(x,y,w,c)
 box(x,y,w/2-26,1.5,c);box(x+w/2+26,y,w/2-26,1.5,c)
 icon('star',x+w/2-9,y-8,18,c)
end
local function chapterView(o,elapsed)
 local tone=({flame=0xffb48cff,clock=0xffe9b8ff,portal=0xa9dcffff,page=0xf8dfb4ff})[o[5]]
 local function reveal(delay,seconds)
  if not options.motion then return 1 end
  return 1-(1-math.min(1,math.max(0,(elapsed/60-delay)/seconds)))^3
 end
 backdrop(S.bg,1+.12*(1-reveal(0,9)))
 local veilTone=({flame=0x330d12,clock=0x1c1240,portal=0x0d1c44,page=0x2c1c14})[o[5]]<<8
 shade(-10,-10,1300,370,veilTone+0xd8,veilTone+0x90);shade(-10,360,1300,370,veilTone+0x90,veilTone+0xe0)
 A.draw{'image','gui/icon/circle.png',304,24,672,672,fade(tone,.3),22,angle=options.motion and elapsed*.1 or 0}
 motes(18,0)
 local offset=o[6] and -30 or 0
 txt(text(o[2]),195,184+offset,890,63,34,fade(tone,reveal(.9,1.1)),'title')
 local progress=reveal(1.2,1)
 if progress>0 then for _,y in ipairs({262,424}) do divider(640-330*progress,y+offset,660*progress,fade(tone,progress*.8)) end end
 for _,d in ipairs{{2,3,0x0a0c2490},{0,0,gold}} do txt(text(o[3]),120+d[1],274+offset+d[2],1040,137,68,fade(d[3],reveal(1.5,1.1)*(d[3]&255)/255),'title') end
 if o[6] then txt(text(o[6]),160,448+offset,960,68,28,fade(cream,reveal(2.4,1.1))) end
end
local function summary(o)
 melt(tones.heaven[6])
 local trusted={}
 for _,k in ipairs(friends) do if S.trust[k] then trusted[#trusted+1]=k end end
 local all=clone(S.skills);for _,k in ipairs(S.awakened) do all[#all+1]=k end
 local rows=math.max(1,math.ceil(#all/14))
 local lines=math.ceil(#trusted/3)
 local h=math.min(672,268+rows*64+lines*70)
 local y=(720-h)/2
 systemFrame('heaven',150,y,980,h)
 txt(text(o[2]),190,y+16,900,66,42,navy,'title')
 txt(S.hero..'   ·   '..tr('рівень ','уровень ','level ')..(1+S.xp//60)..'   ·   '..tr('монет: ','монет: ','coins: ')..format(S.coins),190,y+78,900,38,24,soft)
 divider(190,y+130,900,0x434b7470)
 local n=math.ceil(#all/rows)
 for i,k in ipairs(all) do img('images/skill/'..k..'.webp',640-math.min(n,#all)*62/2+(i-1)%n*62,y+150+((i-1)//n)*64,56,56) end
 local top=y+158+rows*64
 for i,k in ipairs(trusted) do
  local p=S.trust[k]
  local r=p>=90 and 5 or p>=71 and 4 or p>=46 and 3 or p>=21 and 2 or 1
  local x,cy=186+(i-1)%3*306,top+(i-1)//3*70
  plate(x,cy,296,62,16,0xffffff90,0xffffffd0)
  txt(lang(D.FRIENDS[k]),x+16,cy+4,190,30,21,navy,'boldLeft')
  txt(lang((index(D.LOVES,k) and D.LOVE_RANKS or D.FRIEND_RANKS)[r]),x+16,cy+30,200,26,18,soft,'textLeft')
  icon('heart',x+220,cy+17,26,index(D.LOVES,k) and 0xe0567eff or blue)
  txt(tostring(p),x+246,cy,44,62,21,navy)
 end
 button('next',tr('Далі','Дальше','Next'),520,y+h-82,240,62,true)
end
-- A block of its own: Lua allows 200 locals in one.
local battleView
do
-- ---- battle ---------------------------------------------------------------
local foeNames={rois='Роїс¦Роис¦Rois',rois_full='Роїс¦Роис¦Rois',gargoyle='Горгулья¦Горгулья¦Gargoyle',zombie='Солдат Роїса¦Солдат Роиса¦Soldier of Rois',white_alligator='Білий алігатор¦Белый аллигатор¦White alligator',rat='Щур¦Крыса¦Rat',dog='Дикий пес¦Дикий пёс¦Wild dog',goblin='Гоблін¦Гоблин¦Goblin',ant='Мураха¦Муравей¦Ant',bio_golem='Голем-прибиральник¦Голем-уборщик¦Janitor golem',demon_general='Генерал демонів¦Генерал демонов¦Demon General',ant_queen='Королева мурах¦Королева муравьёв¦Ant Queen',
 skeleton='Скелет¦Скелет¦Skeleton',golem='Голем¦Голем¦Golem',slime='Слиз¦Слизень¦Slime',mushroom='Гриб¦Гриб¦Mushroom',minotaur='Мінотавр¦Минотавр¦Minotaur',mimic='Мімік¦Мимик¦Mimic',
 kraken='Кракен¦Кракен¦Kraken',demon='Демон¦Демон¦Demon',demon_soldier='Солдат демонів¦Солдат демонов¦Demon soldier',wolfrider='Вершник на вовку¦Всадник на волке¦Wolf rider',
 dragon='Дракон¦Дракон¦Dragon',ceratops='Цератопс¦Цератопс¦Ceratops',bandit='Розбійник¦Разбойник¦Bandit'}
-- What has just happened: numbers that fly up, cuts, a shake of the hero. Only for the eyes, never saved.
local fx={}
local windup,lunge=21,16 -- Frames: the wind-up and the blow itself.
local function watchBlows(b)
 if fx.fight~=b then fx={fight=b,foes={},marks={},health=S.health,blow=b.blow};for i,f in ipairs(b.pack) do fx.foes[i]=f[2] end end
 for i,f in ipairs(b.pack) do
  local lost=(fx.foes[i] or f[2])-f[2]
  if lost>0 then fx.marks[#fx.marks+1]={at=ticks,foe=i,n=lost,last=f[2]<=0} end
  fx.foes[i]=f[2]
 end
 -- The foe winds up, leaps at the party and only then it hurts.
 if b.blow~=fx.blow then
  fx.blow=b.blow
  fx.strike=b.blow and {at=ticks,foe=b.blow.foe,leap=b.blow.kind=='leap',voice=b.blow.voice,hurt=b.blow.hurt} or nil
 end
 local hit=fx.strike
 if hit and not hit.done and (ticks-hit.at>=windup or not options.motion) then
  hit.done=true
  if hit.leap then sound(hit.voice) end
  sound(hit.hurt and 'wood' or 'swing')
 end
 local change=S.health-fx.health
 if change~=0 and (change>0 or not hit or hit.done) then fx.marks[#fx.marks+1]={at=ticks,n=-change};fx.health=S.health end
 for i=#fx.marks,1,-1 do if ticks-fx.marks[i].at>46 then table.remove(fx.marks,i) end end
end
function battleView()
 local b=S.fight
 watchBlows(b)
 local hurt
 for _,m in ipairs(fx.marks) do if not m.foe and m.n>0 and ticks-m.at<16 then hurt=1-(ticks-m.at)/16 end end
 if hurt and options.motion then S.shake=ticks+2 end
 backdrop(S.bg)
 local count,team=#b.pack,#b.team
 shade(-10,430,1300,300,0x10164a00,0x10164a90)
 for i,k in ipairs(b.team) do
  local x=20+(i-.5)*560/team
  actor(k:match('[%w_]+'),k:match(' (%w+)'),x,i%2==1 and 640 or 600,(i%2==1 and 500 or 450)*(team>=3 and .88 or 1))
 end
 local boss=count==1
 local left,span=team>0 and 600 or 90,team>0 and 660 or 1100
 local step=span/count
 local spec=D.FOES[b.key]
 local plates={}
 -- Draw distant ranks first, and whoever strikes in front of everyone. Names and bars go over all of them.
 local striker=fx.strike and options.motion and ticks-fx.strike.at<windup+lunge+12 and fx.strike.foe
 for row=0,2 do
  for i,f in ipairs(b.pack) do
   local gone
   if f[2]<=0 then for _,m in ipairs(fx.marks) do if m.foe==i and m.last and ticks-m.at<26 then gone=1-(ticks-m.at)/26 end end end
   local rank=i%2
   if (f[2]>0 or gone) and (i==striker and 2 or rank)==row then
    local x=boss and 930 or left+(i-.5)*step
    local y=boss and 572 or rank==0 and 528 or 570
    local other=not images[f[1]..'.webp'] and D.STAND_FOE[f[1]]
    local air=empty[other and other[1] or f[1]] or 0
    local tall=math.min(boss and 400 or 300,(spec and spec.tall or 610)*.7)*(rank==0 and not boss and .88 or 1)
    local limit=boss and 640 or math.min(330,step*1.12)
    -- Wide pictures are limited by their width: the bar must still lie right above the head.
    local aspect=({ant=1.266,ant_queen=1.792,ceratops=1.825,dog=1.333,dragon=1.778,kraken=1.776,rat=1.605,mushroom=1.3,bio_golem=.746,demon_general=.759,gargoyle=.774,white_alligator=.769,rois_full=.694,zombie=.647,demon_soldier=1.013,minotaur=1.011,wolfrider=1.277,skeleton=1.2,golem=1.168,mimic=.75,slime=.75,goblin=.75})[f[1]] or 1
    local h=math.min(tall/(1-air),limit/aspect)
    local mood=b.open[i] and 'confused' or i~=b.attacker and 'indifferent' or b.intent=='leap' and 'rage' or 'angry'
    -- The blow in motion: back, then forward at the party, then home. A foe without these two poses uses its usual ones.
    local hit,dx,dy,swell=fx.strike,0,0,1
    local age=hit and hit.foe==i and options.motion and ticks-hit.at
    if age and age<windup+lunge+12 then
     local forward=team>0 and -1 or 0
     if age<windup then
      local t=age/windup
      mood='windup';dx=-forward*26*t;dy=6*t;swell=1-.03*t
     elseif age<windup+lunge then
      local t=(age-windup)/lunge
      local far=math.sin(math.min(1,t*1.6)*math.pi/2)
      mood='attack';dx=forward*(hit.leap and 190 or 110)*far;dy=(team>0 and -26 or 34)*math.sin(t*math.pi)+(team>0 and 0 or 20*far);swell=1+(team>0 and .05 or .22)*far
     else
      local t=1-(age-windup-lunge)/12
      mood='angry';dx=forward*(hit.leap and 190 or 110)*t;swell=1+(team>0 and .05 or .22)*t
     end
    elseif mood=='rage' then mood='windup' end
    local bob=options.motion and math.sin(ticks*.055+i)*2 or 0
    local push=0
    for _,m in ipairs(fx.marks) do if m.foe==i and ticks-m.at<12 then push=8*math.sin((ticks-m.at)*1.3)*(1-(ticks-m.at)/12) end end
    local body=math.min(limit,h*aspect)
    draw('image','images/shadow.png',x+dx-body*.42,y-h*.07,body*.84,h*.12,fade(white,gone or 1))
    actor(f[1],mood,x+push+dx,y+bob+dy,h*swell,limit*swell,team>0,fade(white,gone or 1))
    if not gone then
     plates[#plates+1]={i,f,x,math.max(104,y-h*(1-air)-58)}
     local hit=boss and limit or step
     hot('aim'..i,x-hit/2,y-h*(1-air)-60,hit,h*(1-air)+60)
    end
   end
  end
 end
 for _,p in ipairs(plates) do
  local i,f,x,y=table.unpack(p)
  local target=i==b.target
  local ready=i==b.attacker or b.open[i]
  local w=boss and 330 or math.min(210,step-10)
  glass(x-w/2,y,w,48,15,target and 'strong' or 'light')
  if target and count>1 then plate(x-w/2-2,y-2,w+4,52,17,0x3f62d800,blue) end
  local at,room=x-w/2+12,w-24
  if ready then
   local pic=b.open[i] and 'item/stun' or trick(b) and 'item/'..trick(b)[1] or b.key=='Duel' and b.intent=='leap' and 'skill/dragon' or 'item/'..b.intent
   img('images/'..pic..'.webp',at-4,y+3,42,42);at=at+44;room=room-44
  end
  if room>70 then
   txt(lang(foeNames[f[1]] or 'Ворог¦Враг¦Foe'),at,y+3,room-44,24,17,navy,'boldLeft')
   txt(tostring(f[2]),at+room-44,y+3,44,24,17,soft)
  end
  bar(at,y+29,room,12,f[2]/b.max[i][2],0xf0566fff)
 end
 -- Blows.
 for _,m in ipairs(fx.marks) do
  local age=(ticks-m.at)/46
  local x,y=250,96
  if m.foe then for _,p in ipairs(plates) do if p[1]==m.foe then x,y=p[3],p[4]+130 end end
   if y==96 then x,y=boss and 930 or left+(m.foe-.5)*step,300 end
   if age<.3 then A.draw{'image','images/slash.png',x-90,y-60,180,180,fade(white,1-age/.3),22,angle=-20+age*60,blend='add'} end
  end
  local t=(m.n>0 and '−' or '+')..math.abs(m.n)
  local c=m.n<0 and 0x7df0b0ff or m.foe and 0xffe07aff or 0xff8294ff
  for _,d in ipairs{{2,3,0x10123ad0},{0,0,c}} do txt(t,x-80+d[1],y-(options.motion and 54*age or 0)+d[2],160,50,40,fade(d[3],(1-age)*1.6),'bold') end
 end
 if hurt then box(0,0,1280,720,0xe0304a00+math.floor(70*hurt)) end
 -- The hero, the words of the turn and the moves.
 glass(30,20,316,68,24,'strong')
 face('hero',S.health<35 and 'scared' or 'determined',42,28,52)
 txt(S.hero~='' and S.hero or tr('Герой','Герой','Hero'),108,24,140,32,21,navy,'boldLeft')
 txt(fx.health..' / 100',232,24,96,32,18,soft)
 bar(108,58,220,16,fx.health/100,fx.health<35 and 0xf0566fff or 0x45c98bff)
 glass(362,20,888,68,24,'strong')
 txt(fightText(b),386,20,840,68,23,navy)
 local moves={{'strike',tr('Удар','Удар','Strike'),'item/sword'},{'dodge',tr('Ухил','Уклон','Dodge'),'item/dodge'}}
 for _,k in ipairs({'blade','dash','flurry','tea'}) do if own(k) then moves[#moves+1]={k,lang(D.SKILLS[k][2]),'skill/'..k} end end
 if (S.bag.potion or 0)>0 then moves[#moves+1]={'potion',lang(D.ITEMS.potion[1]),'item/potion',S.bag.potion} end
 local w=math.min(170,1120/#moves)
 local x=640-w*#moves/2
 glass(x-22,578,w*#moves+44,128,26,'light',1.1)
 for i,a in ipairs(moves) do
  local wait=b.wait[a[1]] or 0
  local id=wait==0 and a[1] or 'wait'
  local cx=x+(i-.5)*w
  local off=wait>0 or a[1]=='potion' and S.health>=100
  if selected==id and id~='wait' then plate(cx-41,583,82,82,24,0xffffff90,blue) end
  draw('image','images/'..a[3]..'.webp',cx-37,587,74,74,off and 0xffffff60 or white)
  if wait>0 then txt(tostring(wait),cx-39,586,78,78,40,navy,'bold') end
  if a[4] then plate(cx+16,640,30,26,13,blue,white);txt(tostring(a[4]),cx+16,640,30,26,17,white,'bold') end
  txt(a[2],cx-w/2+4,664,w-8,40,wide(a[2],18)>w-8 and 16 or 18,off and soft or navy)
  hot(id,cx-w/2,578,w,128)
 end
 button('pause','',1186,100,54,54,false,'menu',24,'round')
end
end
-- ---- skills and the bag ---------------------------------------------------
local function skills()
 melt(0x6f86d8ff)
 box(0,0,1280,720,0x0a1240a0)
 A.draw{'image','gui/icon/circle.png',290,10,700,700,0x7fd6ff50,22,angle=options.motion and ticks*.1 or 0}
 txt(tr('Обери шість навичок','Выбери шесть навыков','Choose six skills'),60,10,560,62,34,white,'boldLeft')
 txt(#S.skills..' / 6',1096,10,130,62,34,white,'bold')
 -- How often every rank comes.
 local x=640
 for i=10,1,-1 do
  local rank=rankOrder[i]
  badge(rank,x,20,24)
  txt(D.CHANCES[rank][1]..'%',x-6,45,46,24,16,0xcfe6ffff,'bold')
  x=x+45
 end
 local age=options.motion and ticks-(S.start or 0) or 1000
 for i,key in ipairs(S.offer) do
  local data=D.SKILLS[key]
  local x=48+((i-1)%4)*300;local y=84+((i-1)//4)*142
  local on=index(S.skills,key)
  -- The simplest card opens first, the best one last.
  local open=math.max(0,math.min(1,(age-(12-i)*5)/14))
  local rare=index(rankOrder,data[1])>=7
  A.draw{'glass','',x,y,286,130,on and 0x2b57b8f0 or 0x16306cd8,14,to=on and 0x17338af0 or 0x0a1240e4,edge=on and 0xffffffff or 0x7fd6ff90,shadow=12,fade=veil}
  if rare then plate(x,y,286,130,14,fade(ranks[data[1]][1],.14),fade(ranks[data[1]][1],.9)) end
  if on then plate(x,y,286,130,14,0x3f62d800,0xbfeaffff) end
  focusRing('pick'..i,x,y,286,130,20)
  local was=veil
  veil=was*open
  if rare and options.motion then
   local pulse=6*math.sin(ticks*.06+i)
   draw('image','gui/icon/glow.svg',x-8-pulse/2,y+6-pulse/2,118+pulse,118+pulse,ranks[data[1]][1])
  end
  img('images/skill/'..key..'.webp',x+14,y+28,74,74)
  badge(data[1],x+100,y+12,24)
  txt(lang(data[2]),x+100,y+38,176,82,21,white,'textLeft')
  if on then plate(x+244,y+12,30,30,15,blue);icon('check',x+249,y+17,20,white) end
  veil=was
  hot('pick'..i,x,y,286,130)
 end
 systemFrame('own',48,518,1186,90)
 txt(lang(D.SKILLS[S.highlight or S.offer[1]][3]),80,520,1122,84,23,white)
 button('confirm',tr('Підтвердити','Подтвердить','Confirm'),490,628,300,68,#S.skills>=1,nil,26,#S.skills>=1 and 'main' or 'night')
end
local function itemPicture(k)
 local file='item/'..k..'.webp'
 if not images[file] then file=(D.STAND_IN[k] or 'item/bag')..'.webp' end
 return 'images/'..file
end
local function bag()
 melt()
 window(70,34,1140,652)
 txt(tr('Сумка','Сумка','Bag'),110,50,240,58,35,navy,'boldLeft')
 local x=1172
 for _,v in ipairs{{'coin',format(S.coins)},{'heart',S.health..' / 100'},{'star',tr('Рівень ','Уровень ','Level ')..(S.xp//60+1)},{'user',S.hero~='' and S.hero or tr('Герой','Герой','Hero')}} do
  local w=wide(v[2],21)+62
  x=x-w
  plate(x,56,w,46,23,0xffffffa0,0xffffffd0)
  icon(v[1],x+14,67,24,v[1]=='coin' and 0xb57a10ff or v[1]=='heart' and 0xe0566fff or blue)
  txt(v[2],x+45,56,w-50,46,21,navy,'textLeft')
  x=x-10
 end
 local list={}
 for k,n in pairs(S.bag) do if n>0 then list[#list+1]=k end end
 table.sort(list)
 local cols,d=7,94
 if #list>28 then cols,d=9,73 end
 if not (S.item and (S.bag[S.item] or 0)>0) then S.item=S.screen=='sys_menu' and not S.worn.sword and (S.bag.sword or 0)>0 and 'sword' or list[1] end
 for i,k in ipairs(list) do
  local cx=108+(i-1)%cols*(d+8);local cy=126+((i-1)//cols)*(d+8)
  local on=S.item==k
  plate(cx,cy,d,d,18,on and white or 0xffffff78,on and blue or 0xffffffc8,on and 10 or 0)
  focusRing('item:'..k,cx,cy,d,d,18)
  img(itemPicture(k),cx+7,cy+5,d-14,d-14)
  if S.bag[k]>1 then
   local w=math.max(28,wide(tostring(S.bag[k]),17,'bold')+16)
   plate(cx+d-w-4,cy+d-30,w,26,13,navy);txt(tostring(S.bag[k]),cx+d-w-4,cy+d-30,w,26,17,white,'bold')
  end
  if S.worn[k] then plate(cx+5,cy+5,26,26,13,0x2f9e6bff,white);icon('check',cx+9,cy+9,18,white) end
  hot('item:'..k,cx-4,cy-4,d+8,d+8)
 end
 -- Everything about the chosen thing is on the right.
 plate(842,126,330,452,22,0xffffff90,0xffffffd0)
 local item=D.ITEMS[S.item]
 if item then
  img(itemPicture(S.item),932,146,150,150)
  txt(lang(item[1]),862,300,290,58,26,navy,'bold')
  txt(lang(item[2]),866,358,282,136,20,soft)
  if S.worn[S.item] then txt(tr('Надіто','Надето','Equipped'),866,510,282,50,21,0x1f7e52ff,'bold')
  elseif S.item=='sword' or S.item=='amulet' then button('item:'..S.item,S.item=='sword' and tr('Узяти в руки','Взять в руки','Equip') or tr('Надіти','Надеть','Wear'),872,504,270,58,false,nil,22,'main')
  elseif S.item=='potion' and S.health<100 then button('item:potion',tr('Випити','Выпить','Drink'),872,504,270,58,false,nil,22,'main') end
 end
 if S.quest then
  icon('quest',110,606,26,blue)
  txt(lang(D.QUESTS[S.quest+1][1]),146,594,660,50,22,navy,'textLeft')
 elseif S.screen=='sys_menu' and not S.worn.sword then
  txt(tr('Візьми меч у руки. Зілля повертає здоров’я.','Возьми меч в руки. Зелье возвращает здоровье.','Equip the sword. Potions restore health.'),110,594,696,50,22,navy,'textLeft')
 end
 button('leave',S.screen=='sys_menu' and tr('У дорогу','В дорогу','Onward') or tr('Закрити','Закрыть','Close'),872,596,270,62,S.screen~='sys_menu' or S.worn.sword)
end
-- ---- windows --------------------------------------------------------------
local function pageButtons(total,x,y)
 if total<=1 then return end
 x=x or 640;y=y or 606
 if page>1 then button('prev','',x-122,y,58,58,false,'prev',24) end
 txt(page..' / '..total,x-60,y,120,58,23,soft)
 if page<total then button('more','',x+64,y,58,58,false,'next',24) end
end
local function row(label,x,y,size) txt(label,x,y-26,230,52,size or 24,navy,'textLeft') end
local function settings()
 window(70,36,1140,648)
 local tabs={{'tab:sound',tr('Звук і текст','Звук и текст','Sound and text')},{'tab:screen',tr('Екран','Экран','Screen')},{'tab:account',tr('Акаунт','Аккаунт','Account')},{'tab:about',tr('Про гру','Об игре','About')}}
 local x=108
 for _,t in ipairs(tabs) do
  local on=settingsTab==t[1]:sub(5)
  local w=wide(t[2],23,on and 'bold' or 'text')+48
  button(t[1],t[2],x,56,w,54,on,nil,23,not on and 'bare' or nil)
  x=x+w+8
 end
 cross(1130,56)
 box(108,126,1064,1.5,0x434b7450)
 if settingsTab=='sound' then
  local v=options.volume
  for i,r in ipairs{{'master',tr('Загальна','Общая','Master')},{'music',tr('Музика','Музыка','Music')},{'ambience',tr('Природа','Природа','Ambience')},{'effects',tr('Ефекти','Эффекты','Effects')}} do
   local y=176+(i-1)*82
   row(r[2],110,y);slider('slide:'..r[1],290,y,240,v[r[1]])
   txt(v[r[1]]..'%',556,y-26,78,52,22,soft)
  end
  row(tr('Звук','Звук','Sound'),110,504);toggle('sound',544,483,options.sound);hot('sound',110,468,530,72)
  local r=690
  row(tr('Швидкість тексту','Скорость текста','Text speed'),r,176,22);slider('slide:text',r+226,176,166,options.textSpeed)
  txt(options.textSpeed>=100 and tr('Одразу','Сразу','Instant') or options.textSpeed..'%',r+408,150,84,52,20,soft)
  row(tr('Автоперехід','Автопереход','Auto-advance'),r,258,22);slider('slide:auto',r+226,258,166,options.autoSpeed)
  txt(options.autoSpeed..'%',r+408,232,84,52,20,soft)
  row(tr('Вікно тексту','Окно текста','Text window'),r,340,22);slider('slide:glass',r+226,340,166,options.glass)
  txt(options.glass..'%',r+408,314,84,52,20,soft)
  row(tr('Розмір','Размер','Size'),r,422,22);segment({{'size1','А'},{'size2','А+'},{'size3','А++'}},r+196,392,286,60,'size'..options.textSize)
  row(tr('Мова','Язык','Language'),r,504,22);segment({{'lang1','Укр'},{'lang2','Рус'},{'lang3','Eng'}},r+196,474,286,60,'lang'..options.lang)
 elseif settingsTab=='screen' then
  for i,r in ipairs{{'motion',tr('Анімація','Анимация','Animation'),tr('Плавні переходи, подих героїв, рух фону','Плавные переходы, дыхание героев, движение фона','Smooth changes, breathing heroes, moving scenes')},
   {'evening',tr('Вечірнє світло','Вечерний свет','Evening light'),tr('Теплий відтінок на відкритих місцях','Тёплый оттенок на открытых местах','A warm tint outdoors')},
   {'motes',tr('Вогники й пелюстки','Огоньки и лепестки','Lights and petals'),tr('Вимкни, якщо вони заважають','Выключи, если они мешают','Turn off if they distract you')}} do
   local y=150+(i-1)*116
   plate(110,y,1060,98,20,0xffffff80,0xffffffc8)
   txt(r[2],140,y+12,780,40,25,navy,'boldLeft');txt(r[3],140,y+50,780,34,20,soft,'textLeft')
   toggle(r[1],1064,y+28,options[r[1]]~=false);hot(r[1],110,y,1060,98)
  end
 elseif settingsTab=='account' then
  local p=options.profiles[options.active]
  face('hero','joy',116,160,120)
  txt(accountName and accountName~='' and accountName or playerName(p),266,164,600,54,34,navy,'boldLeft')
  txt((onlineState())..'   ·   ID: '..p.id,266,216,700,38,22,soft,'textLeft')
  button('accounts',tr('Гравці на цьому пристрої','Игроки на этом устройстве','Players on this device'),110,320,520,66,false,'user')
  button('rename',tr('Змінити ім’я','Изменить имя','Rename'),650,320,520,66,false,'pen')
  button('awards',tr('Нагороди','Награды','Awards'),110,404,520,66,false,'cup')
  button('cloud',tr('Хмарні збереження','Облачные сохранения','Cloud saves'),650,404,520,66,false,'cloud')
  if phase=='guest' or phase=='browser' or phase=='signing' then button('gate',tr('Увійти в акаунт','Войти в аккаунт','Sign in'),110,488,1060,66,false,nil,25,'main')
  elseif phase~='' then button('disconnect',tr('Вийти з акаунта','Выйти из аккаунта','Sign out'),110,488,1060,66,false,'exit') end
 else
  img('gui/title/failoria.png',110,146,330,110)
  txt(tr('Версія ','Версия ','Version ')..GAME_VERSION,480,150,680,40,26,navy,'boldLeft')
  txt('GCDEV Studio  ·  Valkyrie Game Engine',480,192,680,36,22,soft,'textLeft')
  for i,v in ipairs{{'updates',tr('Що нового','Что нового','What’s new'),'news'},{'help',tr('Як грати','Как играть','How to play'),'help'},{'credits',tr('Автори звуків і музики','Авторы звуков и музыки','Sound and music authors'),'sound'},{'catalog',tr('Сайт гри','Сайт игры','Website'),'globe'}} do
   button(v[1],v[2],110,262+(i-1)*76,1060,64,false,v[3],24)
  end
 end
 box(108,574,1064,1.5,0x434b7450)
 if settingsTab=='sound' or settingsTab=='screen' then button('defaults',tr('За замовчуванням','По умолчанию','Defaults'),108,598,290,62,false,'reset',22) end
 if S.screen~='title' then button('home',tr('Головне меню','Главное меню','Main menu'),640,598,300,62,false,'home',22) end
 button('close',tr('Готово','Готово','Done'),962,598,210,62,true,nil,24)
end
local function placePicture(bg,x,y,w,h)
 local key='bg '..tostring(bg)..'.jpg'
 if not images[key] and D.PLACES[bg] then key='bg '..D.PLACES[bg][1]..'.jpg' end
 if images[key] then
  local part=1920*h/w
  A.draw{'image','images/'..key,x,y,w,h,fade(white,veil),22,src={0,math.max(0,(1080-part)*.55),1920,math.min(1080,part)},radius=14}
 else plate(x,y,w,h,14,0x2a3060ff) end
end
local function cloudPane()
 local state=phase=='ready' or phase=='offline' or phase=='loading'
 plate(110,136,1060,420,24,0xffffff80,0xffffffc8)
 icon('cloud',590,180,100,blue)
 if not state then
  txt(tr('Увійди в акаунт — і збереження будуть на кожному твоєму пристрої.','Войди в аккаунт — и сохранения будут на каждом твоём устройстве.','Sign in to have your saves on every device.'),260,290,760,90,26,navy)
  if phase~='' then button('gate',tr('Увійти','Войти','Sign in'),470,410,340,68,false,nil,26,'main') end
  return
 end
 local words=({syncing=tr('Звіряємо з хмарою…','Сверяем с облаком…','Syncing…'),conflict=tr('Є дві різні версії. Вибери, яку залишити.','Есть две разные версии. Выбери, какую оставить.','There are two versions. Choose which one to keep.'),
  offline=tr('Немає зв’язку. Збереження на пристрої в безпеці.','Нет связи. Сохранение на устройстве в безопасности.','Offline. The save on this device is safe.')})[cloud.status]
  or cloud.revision and tr('Збережено у хмарі. Версія ','Сохранено в облаке. Версия ','Saved in the cloud. Version ')..tostring(cloud.revision)
  or tr('Надішли останнє збереження у хмару.','Отправь последнее сохранение в облако.','Send your latest save to the cloud.')
 txt(words,260,290,760,90,26,navy)
 button(cloud.status=='conflict' and 'cloudConflict' or 'cloudSync',cloud.status=='conflict' and tr('Вибрати версію','Выбрать версию','Choose a version') or tr('Звірити з хмарою','Сверить с облаком','Sync now'),470,400,340,68,false,nil,25,'main')
end
local function saves()
 window(70,36,1140,648)
 local tabs={{'load',tr('Завантажити','Загрузить','Load')}}
 if S.current then table.insert(tabs,1,{'save',tr('Зберегти','Сохранить','Save')}) end
 tabs[#tabs+1]={'cloud',tr('У хмарі','В облаке','Cloud')}
 local x=108
 for _,t in ipairs(tabs) do
  local on=overlay==t[1]
  local w=wide(t[2],23,on and 'bold' or 'text')+48
  button(t[1],t[2],x,56,w,54,on,nil,23,not on and 'bare' or nil)
  x=x+w+8
 end
 cross(1130,56)
 if overlay=='cloud' then cloudPane()
 else
  for i=1,6 do
   local x,y=108+(i-1)%3*358,128+((i-1)//3)*244
   local s=slots[i]
   local id='slot'..i
   plate(x,y,346,230,20,selected==id and white or 0xffffff88,selected==id and blue or 0xffffffd0,6)
   if s then
    placePicture(s.place,x+10,y+10,326,128)
    txt(s.hero..'  ·  '..tr('рівень ','уровень ','level ')..s.level,x+18,y+142,310,30,21,navy,'boldLeft')
    txt(chapterTitle(s.chapter),x+18,y+171,310,26,18,soft,'textLeft')
    txt(s.saved~='' and s.saved or tr('Раніше','Ранее','Earlier'),x+18,y+198,310,24,17,soft,'textLeft')
   elseif s==false then
    icon('lock',x+153,y+60,40,soft);txt(protectedLabel(),x+20,y+112,306,60,21,soft)
   else
    icon(overlay=='save' and 'plus' or 'save',x+153,y+62,40,0x434b7490)
    txt(tr('Порожньо','Пусто','Empty'),x+20,y+112,306,46,21,soft)
   end
   plate(x+286,y+18,40,34,17,0x1b2140b0);txt(tostring(i),x+286,y+18,40,34,20,white,'bold')
   hot(id,x,y,346,230)
  end
 end
 if overlay~='cloud' then
  local auto=slots[0]
  if auto then txt(tr('Автозбереження: ','Автосохранение: ','Autosave: ')..chapterTitle(auto.chapter),110,616,700,50,19,soft,'textLeft') end
 end
 button('close',tr('Готово','Готово','Done'),962,610,210,58,true,nil,23)
end
local awardList={
 {'skills','star','Шість дарів¦Шесть даров¦Six gifts','Обрати навички в Системи¦Выбрать навыки у Системы¦Choose skills from the System',function() return #S.skills>0 end},
 {'sword','sword','Озброєний¦Вооружён¦Armed','Узяти меч у руки¦Взять меч в руки¦Equip the sword',function() return S.worn.sword end},
 {'awake','quick','Пробудження¦Пробуждение¦Awakening','Пробудити п’ять навичок¦Пробудить пять навыков¦Awaken five skills',function() return #S.awakened>=5 end},
 {'level','shield','Бувалий¦Бывалый¦Seasoned','Досягти 10 рівня¦Достичь 10 уровня¦Reach level 10',function() return S.xp//60+1>=10 end},
 {'friend','user','Своя людина¦Свой человек¦One of us','Стати комусь вірним другом¦Стать кому-то верным другом¦Become a true friend',function() for _,n in pairs(S.trust) do if n>=46 then return true end end end},
 {'team','pad','Нерозлийвода¦Не разлей вода¦Thick as thieves','Троє вірних друзів¦Трое верных друзей¦Three true friends',function() local c=0;for _,n in pairs(S.trust) do if n>=46 then c=c+1 end end;return c>=3 end},
 {'love','heart','Союз сердець¦Союз сердец¦Union of hearts','Закохатися по-справжньому¦Полюбить по-настоящему¦Fall in love for real',function() return beloved() end},
 {'rich','coin','Повний гаманець¦Полный кошель¦Deep pockets','Мати мільйон монет¦Иметь миллион монет¦Hold a million coins',function() return S.coins>=1000000 end},
 {'dragon','target','Приборкувач¦Укротитель¦Tamer','Приручити дракона¦Приручить дракона¦Tame the dragon',function() return S.tamed==true end},
 {'chapter2','quest','Діра вниз¦Дыра вниз¦Down the hole','Дійти до розділу 2¦Дойти до главы 2¦Reach Chapter 2',function() return (S.quest or 0)>=9 end},
 {'chapter4','home','Сто грибів¦Сто грибов¦A hundred mushrooms','Дійти до розділу 4¦Дойти до главы 4¦Reach Chapter 4',function() return (S.quest or 0)>=17 end},
 {'act','cup','Перша дія¦Первый акт¦Act One','Завершити першу дію¦Завершить первый акт¦Finish Act One',function() local o=S.current and P[S.current];return o and o[1]=='chapter' and o[4]=='bg capital_gate' end}}
function earn()
 local p=options.profiles[options.active]
 local fresh
 for _,a in ipairs(awardList) do
  if not (p.awards and p.awards[a[1]]) and a[5]() then
   p.awards=p.awards or {};p.awards[a[1]]=true;fresh=a
  end
 end
 if fresh then storeSettings(options);alert(tr('Нагорода: ','Награда: ','Award: ')..lang(fresh[3]),'cup') end
end
local function awards()
 window(70,36,1140,648,tr('Нагороди','Награды','Awards'),true)
 local have=options.profiles[options.active].awards or {}
 for i,a in ipairs(awardList) do
  local x,y=108+(i-1)%3*358,116+((i-1)//3)*136
  local on=have[a[1]]
  plate(x,y,346,124,20,on and 0xffffffe8 or 0xffffff60,0xffffffc8,on and 6 or 0)
  plate(x+16,y+28,68,68,34,on and blue or 0x434b7440)
  icon(on and a[2] or 'lock',x+32,y+44,36,white)
  txt(lang(a[3]),x+98,y+16,236,34,21,on and navy or soft,'boldLeft')
  para(lang(a[4]),x+98,y+52,236,18,soft)
 end
end
local function addons()
 window(70,36,1140,648)
 local tabbed=#library>0 or #dlcItems>0 or phase~='' or dlActive
 txt(tr('Моди та доповнення','Моды и дополнения','Mods and add-ons'),110,56,440,54,30,navy,'boldLeft')
 if tabbed then segment({{'modsTab:mods',tr('Моди','Моды','Mods')..' · '..#library},{'modsTab:dlc','DLC · '..#dlcItems}},600,54,470,58,'modsTab:'..modsTab) end
 cross(1130,56)
 local y=132
 if dlActive then drawProgressBar(110,y,1060,34);y=y+46 end
 local list=modsTab=='dlc' and tabbed and dlcItems or library
 local isDlc=list==dlcItems and modsTab=='dlc' and tabbed
 if #list==0 then
  A.draw{'image','images/bg pier.jpg',110,y,620,349,fade(white,veil),22,radius=20}
  txt(isDlc and tr('Доповнень ще немає. Вони з’являться тут, щойно ти їх отримаєш на сайті.','Дополнений пока нет. Они появятся здесь, как только ты получишь их на сайте.','No add-ons yet. They appear here as soon as you get them on the website.')
   or tr('Тут живуть історії інших авторів. Спробуй приклад або знайди нові в каталозі.','Здесь живут истории других авторов. Попробуй пример или найди новые в каталоге.','Stories by other authors live here. Try the sample or find more in the catalog.'),764,y+10,406,330,25,navy,'textLeft')
 else
  page=math.max(1,math.min(page,math.ceil(#list/3)))
  for i=1,3 do
   local n=(page-1)*3+i
   local m=list[n]
   if m then
    local top=y+(i-1)*84
    local name=m.name and m.name~='' and lang(m.name) or m.id
    local off,note,key
    if isDlc then off=options.disabledDlc[m.id]==true;note=formatBytes(m.size or 0);key='toggleDlc:'..m.id
    else
     local ev=evaluateMod(m)
     off=ev.disabled;key='toggleMod:'..m.id
     note='v'..tostring(m.version)..(ev.blocked and '  ·  '..tr('не підходить','не подходит','blocked') or '')
     hot('story'..n,110,top,930,74)
    end
    plate(110,top,1060,74,18,off and 0xffffff55 or 0xffffffa0,0xffffffc8)
    if not isDlc then focusRing('story'..n,110,top,1060,74,18) end
    icon('mods',130,top+21,32,off and soft or blue)
    txt(name,180,top+8,720,32,23,off and soft or navy,'boldLeft');txt(note,180,top+40,720,26,18,soft,'textLeft')
    if not off and not isDlc then icon('next',976,top+23,28,blue) end
    toggle(key,1074,top+16,not off);hot(key,1046,top,124,74)
   end
  end
  pageButtons(math.ceil(#list/3),640,448)
 end
 if modNotice~='' then plate(110,510,1060,46,16,0xfff1dcff,0xe0a550ff);txt(modNotice,128,510,1024,46,19,0x6b4208ff) end
 button('lantern',lang(D.lantern),110,572,phase~='' and 520 or 1060,66,false,'auto',23)
 if phase~='' then button('catalog',tr('Каталог на сайті','Каталог на сайте','Catalog online'),650,572,520,66,false,'globe',23) end
end
local function players()
 local shown=math.min(3,#options.profiles+1)
 local h=302+shown*92
 local top=(720-h)/2
 window(270,top,740,h,tr('Гравці','Игроки','Players'),true)
 for i=1,3 do
  local p=options.profiles[i]
  local y=top+84+(i-1)*92
  if p then
   button('profile'..i,'',308,y,664,82,i==options.active)
   face('hero',i==1 and 'joy' or i==2 and 'proud' or 'thoughtful',324,y+10,60)
   txt(playerName(p),404,y+10,440,36,25,navy,'boldLeft');txt('ID: '..p.id,404,y+45,440,28,18,soft,'textLeft')
   if i==options.active then icon('check',918,y+25,32,blue) end
  elseif i==#options.profiles+1 then button('profile'..i,tr('Новий гравець','Новый игрок','New player'),308,y,664,82,false,'plus') end
 end
 button('rename',tr('Змінити ім’я','Изменить имя','Rename'),308,top+h-208,664,62,false,'pen')
 if phase=='guest' or phase=='browser' or phase=='signing' then button('gate',tr('Увійти в акаунт','Войти в аккаунт','Sign in'),308,top+h-106,664,64,false,nil,24,'main')
 elseif phase~='' then button('disconnect',(accountName or '')..'  ·  '..tr('Вийти','Выйти','Sign out'),308,top+h-106,664,64,false,'exit',22)
 else txt(tr('Гра без мережі: усе зберігається на пристрої.','Игра без сети: всё хранится на устройстве.','Offline mode: everything stays on this device.'),308,top+h-98,664,56,20,soft) end
end
local function conflictWindow()
 window(110,50,1060,620,tr('Дві версії збереження','Две версии сохранения','Two versions of your save'))
 txt(tr('Ти грав на двох пристроях. Вибери версію. Інша залишиться резервною копією.','Ты играл на двух устройствах. Выбери версию. Другая останется резервной копией.','You played on two devices. Pick a version. The other is kept as a backup.'),160,128,960,62,22,soft)
 local function when(ts) return type(ts)=='string' and ts~='' and ts:gsub('T',' '):sub(1,16) or '—' end
 for i,c in ipairs{{tr('На цьому пристрої','На этом устройстве','This device'),type(cloud.client)=='table' and cloud.client or {},'user','base_revision'},
  {tr('У хмарі','В облаке','In the cloud'),type(cloud.server)=='table' and cloud.server or {},'cloud','revision'}} do
  local x,m=150+(i-1)*500,c[2]
  plate(x,206,480,330,22,0xffffffa0,0xffffffd0)
  icon(c[3],x+28,230,36,blue);txt(c[1],x+78,224,380,48,26,navy,'boldLeft')
  txt(tostring(m.chapter or 'Failoria'),x+28,286,424,66,23,navy,'textLeft')
  bar(x+28,362,424,18,math.min(1,(tonumber(m.progress_pct) or 0)/100),blue)
  txt(tr('Пройдено ','Пройдено ','Progress ')..tostring(m.progress_pct or 0)..'%  ·  '..tr('версія ','версия ','version ')..tostring(m[c[4]] or 0),x+28,388,424,34,20,soft,'textLeft')
  txt(when(m.client_saved_at),x+28,424,424,32,20,soft,'textLeft')
  if m.device_name and m.device_name~='' then txt(tostring(m.device_name),x+28,458,424,32,20,soft,'textLeft') end
 end
 button('cloudKeepClient',tr('Залишити цю','Оставить эту','Keep this one'),170,556,440,70,false,nil,24)
 button('cloudKeepServer',tr('Взяти з хмари','Взять из облака','Use the cloud'),670,556,440,70,false,nil,24,'main')
end
-- The keyboard of a phone takes the lower half, so the field stays at the top.
local function nameWindow(title,id,word)
 if id=='next' then
  local ink=systemFrame('heaven',270,40,740,300,tr('НЕБЕСНА КАНЦЕЛЯРІЯ','НЕБЕСНАЯ КАНЦЕЛЯРИЯ','HEAVENLY OFFICE'))
  txt(title,308,60,664,54,33,ink,'title')
 else window(270,40,740,300,title) end
 plate(320,118,640,82,20,white,blue)
 txt(S.edit..((not options.motion or ticks%60<34) and '|' or ' '),336,118,608,82,37,navy)
 button(id,word,460,232,360,72,S.edit~='',nil,26)
end
local function pause()
 window(390,60,500,600,tr('Пауза','Пауза','Paused'),true)
 local list={{'close',tr('Продовжити','Продолжить','Resume'),'auto'},{'save',tr('Зберегти','Сохранить','Save'),'save'},{'load',tr('Завантажити','Загрузить','Load'),'load'},
  {'qs',tr('Швидке збереження','Быстрое сохранение','Quick save'),'quick'},{'ql',tr('Повернути швидке','Вернуть быстрое','Quick load'),'back'},{'settings',tr('Налаштування','Настройки','Settings'),'gear'},{'home',tr('Головне меню','Главное меню','Main menu'),'home'}}
 for i,v in ipairs(list) do button(v[1],v[2],430,138+(i-1)*72,420,62,i==1,v[3],23) end
end
local function logWindow()
 window(110,36,1060,648,tr('Історія','История','History'),true)
 for i=1,4 do
  local l=logbook[#logbook-4*page+i]
  if l then
   local y=112+(i-1)*122
   plate(148,y,984,112,18,0xffffff88,0xffffffc8)
   if l[1]~='' then txt(l[1],172,y+6,930,30,20,blue,'boldLeft') end
   para(l[2],172,y+(l[1]~='' and 38 or 16),936,22,navy)
  end
 end
 pageButtons(math.ceil(#logbook/4),640,610)
end
local function episodeView()
 if episodeBg:sub(1,5)=='webp:' then
  box(0,0,1280,720,0x030313ff)
  img(episodeBg,0,0,1280,720)
 else backdrop(episodeBg) end
 glass(64,448,1152,248,24,'light',1.1)
 local name=lang(episode.name)
 local w=math.min(760,wide(name,25,'bold')+56)
 glass(104,420,w,54,18,'strong');txt(name,122,420,w-36,54,25,navy,'bold')
 button('close','',1196-34,30,62,62,false,'close',26,'round')
 txt(lang(node.text),112,486,1056,106,26,navy,'dialogueLeft')
 if node.choices then
  local width=1072/#node.choices
  for i,c in ipairs(node.choices) do button('branch'..i,lang(c.text),104+(i-1)*width,604,width-14,70,false,nil,23) end
 else button('advance',node.next==0 and tr('Завершити','Завершить','Finish') or tr('Далі','Далее','Next'),470,604,340,70,true,nil,25) end
end
-- The same for the book of friends.
local peopleWindow
do
-- The book of the people who are near, and of everything the hero can do.
local function stageOf(who)
 local p=S.trust[who] or 0
 local step=p>=90 and 5 or p>=71 and 4 or p>=46 and 3 or p>=21 and 2 or 1
 if S['heart_'..who] then return 5,tr('Кохані','Возлюбленные','Sweethearts') end
 return step,lang((index(D.LOVES,who) and D.LOVE_RANKS or D.FRIEND_RANKS)[step])
end
local function memory(who,name)
 if name:find('_two$') then return S[name:gsub('_two$','')]=='two' end
 local v=S[name];return v and v~=''
end
local function advice(who)
 if not index(D.LOVES,who) then
  return (S.trust[who] or 0)>=46 and tr('Справжній друг: у бою б’є разом із тобою.','Настоящий друг: в бою бьёт вместе с тобой.','A true friend: strikes together with you in battle.')
   or tr('Від 46 довіри битиме в бою разом із тобою.','С 46 доверия будет бить в бою вместе с тобой.','From 46 trust strikes together with you in battle.')
 end
 if S['heart_'..who] then return tr('Ви разом. Це головний спогад вашої історії.','Вы вместе. Это главное воспоминание вашей истории.','You are together. This is the heart of your story.') end
 local date=S['date_'..who] or ''
 if date=='' then return tr('У вільний день запроси на прогулянку.','В свободный день пригласи на прогулку.','Invite her for a walk on a free day.') end
 if (S.trust[who] or 0)<46 then return tr('Для танцю на балу треба 46 довіри.','Для танца на балу нужно 46 доверия.','A dance at the ball needs 46 trust.') end
 return tr('На Балу Героїв простягни їй руку.','На Балу Героев протяни ей руку.','Offer her your hand at the Heroes’ Ball.')
end
function peopleWindow()
 window(70,34,1140,652)
 segment({{'bookTab:people',tr('Близькі','Близкие','Close ones')},{'bookTab:skills',tr('Навички','Навыки','Skills')}},110,54,440,54,'bookTab:'..bookTab,23)
 cross(1132,52)
 if bookTab=='skills' then
  local all=clone(S.skills);for _,k in ipairs(S.awakened) do all[#all+1]=k end
  table.sort(all,function(a,b) local x,y=rankOf(a),rankOf(b);if x==y then return a<b end return x>y end)
  if #all==0 then txt(tr('Тут з’являться твої навички.','Здесь появятся твои навыки.','Your skills will appear here.'),110,300,1060,60,25,soft) end
  local total=math.max(1,math.ceil(#all/8));page=math.max(1,math.min(page,total))
  for i=1,8 do
   local key=all[i+(page-1)*8]
   if key then
    local data=D.SKILLS[key]
    local x,y=108+(i-1)%2*536,126+((i-1)//2)*118
    plate(x,y,524,108,18,0xffffff90,0xffffffd0)
    img('images/skill/'..key..'.webp',x+12,y+17,74,74)
    local w=badge(data[1],x+98,y+10,24)
    txt(lang(data[2]),x+108+w,y+6,404-w,32,19,navy,'boldLeft')
    local words,size=lang(data[3]),17
    while size>13 do local _,_,n=A.measure(words,size,412);if n*size*1.2<=64 then break end;size=size-1 end
    para(words,x+98,y+39,412,size,soft)
   end
  end
  pageButtons(total,640,612)
  return
 end
 local met={}
 for _,k in ipairs(friends) do if S.trust[k] then met[#met+1]=k end end
 if #met==0 then txt(tr('Тут з’являться ті, хто стане тобі близьким.','Здесь появятся те, кто станет тебе близок.','Those who grow close to you will appear here.'),110,300,1060,60,25,soft);return end
 if not index(met,bookWho) then
  bookWho=met[1]
  for _,k in ipairs(met) do if (S.trust[k] or 0)>S.trust[bookWho] then bookWho=k end end
 end
 local step=math.min(76,536/#met)
 local tall=step-8
 for i,k in ipairs(met) do
  local y=124+(i-1)*step
  local on=bookWho==k
  plate(108,y,440,tall,18,on and 0xffffffff or 0xffffff78,on and blue or 0xffffffc8,on and 8 or 0)
  focusRing('who:'..k,108,y,440,tall,18)
  local d=math.min(54,tall-8)
  face(D.ROMANCE[k][1],nil,147-d/2,y+(tall-d)/2,d)
  txt(lang(D.FRIENDS[k]),190,y+tall/2-30,170,34,22,navy,'boldLeft')
  local stage,word=stageOf(k)
  txt(word,190,y+tall/2+1,210,26,17,soft,'textLeft')
  for n=1,5 do icon('heart',402+(n-1)*27,y+tall/2-12,23,n<=stage and (index(D.LOVES,k) and 0xe0567eff or blue) or 0x434b7440) end
  hot('who:'..k,108,y,440,tall)
 end
 local who=bookWho
 local spec=D.ROMANCE[who]
 local love=index(D.LOVES,who)
 plate(572,124,600,536,22,0xffffff90,0xffffffd0)
 local path=portrait(spec[1],love and (S.trust[who]>=46 and 'love' or 'joy') or 'joy')
 if path then actor(spec[1],love and S.trust[who]>=46 and 'love' or 'joy',1040,658,510,300) end
 txt(lang(D.FRIENDS[who]),600,138,340,46,32,navy,'boldLeft')
 local _,word=stageOf(who)
 txt(word,600,182,340,30,20,love and 0xc23b66ff or blue,'boldLeft')
 bar(600,222,300,20,S.trust[who]/100,love and 0xe0567eff or blue)
 txt(S.trust[who]..' / 100',600,246,300,26,17,soft,'textLeft')
 local y=286
 txt(tr('Любить','Любит','Likes'),600,y,300,26,18,blue,'boldLeft')
 y=y+28+para(lang(spec[2]),600,y+28,310,20,navy)+10
 if #spec[3]>0 then
  txt(tr('Спогади','Воспоминания','Memories'),600,y,300,26,18,blue,'boldLeft');y=y+32
  for _,m in ipairs(spec[3]) do
   local have=memory(who,m[1])
   icon(have and 'heart' or 'lock',600,y+3,20,have and 0xe0567eff or 0x434b7480)
   y=y+math.max(28,para(have and lang(m[2]) or tr('ще попереду','ещё впереди','still ahead'),630,y,290,19,have and navy or soft)+4)
  end
 end
 plate(590,586,350,64,16,0xffffffc0,0xffffffe0)
 txt(advice(who),604,588,322,60,17,navy,'textLeft')
end
end
local function popup()
 if overlay=='episode' and episodeBg then episodeView();return end
 if overlay=='bag' then bag();return end
 melt()
 if overlay=='people' then peopleWindow();return end
 if overlay=='accounts' then players()
 elseif overlay=='cloud_conflict' then conflictWindow()
 elseif overlay=='rename' then nameWindow(tr('Ім’я гравця','Имя игрока','Player name'),'apply',tr('Зберегти','Сохранить','Save'))
 elseif overlay=='history' then logWindow()
 elseif overlay=='save' or overlay=='load' or overlay=='cloud' then saves()
 elseif overlay=='mods' then addons()
 elseif overlay=='settings' then settings()
 elseif overlay=='awards' then awards()
 elseif overlay=='pause' then pause()
 elseif overlay=='credits' then
  -- CC BY asks for the title, the author, the licence and what was changed.
  local list=D.CREDITS[math.min(page,#D.CREDITS)]
  window(150,50,980,620,lang(list[1]),true)
  local y=122
  for i=2,#list do y=y+para(lang(list[i]),190,y,890,20,navy)+12 end
  pageButtons(#D.CREDITS,640,596)
 elseif overlay=='updates' then
  local entry=D.updates[page]
  window(150,50,980,620,lang(entry[2]),true)
  txt(tr('Версія ','Версия ','Version ')..entry[1],190,112,700,36,22,blue,'boldLeft')
  local y=170
  for _,t in ipairs(entry[3]) do icon('star',192,y+3,22,blue);y=y+para(lang(t),232,y,850,24,navy)+20 end
  pageButtons(#D.updates,640,596)
 else
  window(150,70,980,580,tr('Як грати','Как играть','How to play'),true)
  for i,r in ipairs{{'text',tr('Торкнися екрана, щоб читати далі. Ще раз — щоб рядок з’явився весь.','Коснись экрана, чтобы читать дальше. Ещё раз — чтобы строка появилась целиком.','Tap the screen to read on. Tap again to see the whole line at once.')},
   {'auto',tr('«Авто» гортає сам, «Пропуск» минає вже прочитане.','«Авто» листает сам, «Пропуск» минует уже прочитанное.','Auto turns the pages, Skip passes what you have already read.')},
   {'sword',tr('У бою дивись на верхній рядок: він підказує, що зробить ворог.','В бою смотри на верхнюю строку: она подсказывает, что сделает враг.','In battle watch the top line: it tells what the enemy is about to do.')},
   {'pad',tr('На ПК: пробіл — далі, цифри — вибір, стрілки — меню, Esc — назад.','На ПК: пробел — дальше, цифры — выбор, стрелки — меню, Esc — назад.','On a PC: Space continues, numbers choose, arrows move, Esc goes back.')}} do
   local y=150+(i-1)*112
   plate(190,y,900,98,20,0xffffff88,0xffffffc8);icon(r[1],216,y+29,40,blue);txt(r[2],280,y,790,98,24,navy,'textLeft')
  end
 end
end
-- ---- windows of the System: as large as their contents --------------------
local function systemWindow(o,k)
 local tone=k=='quest_close' and 'guild' or k=='conflict' and 'toru' or 'own'
 local tag=k=='quest_close' and tr('ЗАВДАННЯ ВИКОНАНО','ЗАДАНИЕ ВЫПОЛНЕНО','QUEST COMPLETE') or k=='awaken' and tr('ПРОБУДЖЕННЯ','ПРОБУЖДЕНИЕ','AWAKENING')
  or k=='inspect' and tr('СИСТЕМНИЙ ОГЛЯД','СИСТЕМНЫЙ ОСМОТР','SYSTEM SCAN') or k=='conflict' and tr('СТОРОННЯ СИСТЕМА','ЧУЖАЯ СИСТЕМА','FOREIGN SYSTEM')
 local last=#o
 if k=='alien_note' then
  tone='toru'
  if tones[o[last]] then tone=o[last];last=last-1 end
  tag=tone=='eye' and tr('ДЕМОНІЧНЕ ОКО','ДЕМОНИЧЕСКИЙ ГЛАЗ','DEMONIC EYE') or tone=='toru' and tr('СИСТЕМА ТОРУ','СИСТЕМА ТОРУ','TORU’S SYSTEM') or tr('СИСТЕМА','СИСТЕМА','SYSTEM')
 end
 melt(tones[tone][6])
 local head,rows,pic,mark='',{},nil,nil
 local w,size=820,25
 if k=='awaken' then
  -- S.got is what stayed; S.roll is what flashed and its chance.
  local key=S.got or o[2]
  local sk=D.SKILLS[key]
  head=lang(sk[2]);rows={lang(sk[3])};pic={'images/skill/'..key..'.webp'};mark=sk[1]
  if S.roll and S.got and S.roll[1]~=S.got then
   local lost=D.SKILLS[S.roll[1]]
   rows[2]={'quick',tr('«%s» (%s) спалахнула й згасла: шанс був %d%%. Наступне диво матиме +%d%%.','«%s» (%s) вспыхнул и погас: шанс был %d%%. У следующего чуда будет +%d%%.','“%s” (%s) flashed and faded: the chance was %d%%. The next wonder gets +%d%%.'):format(lang(lost[2]),ranks[lost[1]][2],S.roll[2],S.spark)}
  elseif S.roll and S.got and S.roll[2]<100 then rows[2]={'star',tr('Удача! Шанс був %d%%.','Удача! Шанс был %d%%.','Lucky! The chance was %d%%.'):format(S.roll[2])} end
 elseif k=='quest_close' then
  local q=D.QUESTS[o[2]+1]
  head=lang(q[1]);pic={}
  if S.reward[1]>0 then rows[1]={'star','+'..S.reward[1]..' XP'} end
  if S.reward[2]>0 then rows[#rows+1]={'coin','+'..format(S.reward[2])} end
  for _,p in ipairs(q[3]) do pic[#pic+1]=itemPicture(p[1]) end
 elseif k=='alien_note' then head=text(o[2]);for i=3,last do rows[#rows+1]={tone=='eye' and 'close' or 'mark',text(o[i])} end
 elseif k=='inspect' then
  head=tr('Загін «Ікла»','Отряд «Клыки»','The Fangs party');w=980
  for _,r in ipairs(D.FANGS) do rows[#rows+1]={r[1],lang(r[2]),r[3],lang(r[4]),lang(r[5])} end
 elseif k=='conflict' then
  head=tr('Помилка: ціль має власну Систему','Ошибка: у цели своя Система','Error: the target has its own System');w=900;size=22
  for _,r in ipairs(D.TORU_ROWS) do rows[#rows+1]={'pair',lang(r[1]),lang(r[2])} end
  rows[#rows+1]=lang(D.TORU_TALENTS)
 end
 if #(pic or {})==0 then pic=nil end
 local heights,sum={},0
 for i,r in ipairs(rows) do
  local h
  if k=='inspect' then h=92 elseif k=='quest_close' then h=0
  elseif type(r)=='table' and r[1]=='pair' then h=44
  else local _,_,n=A.measure(type(r)=='table' and r[2] or r,size,w-(type(r)=='table' and 170 or 120));h=n*size*1.2+(type(r)=='table' and 30 or 20) end
  heights[i]=h;sum=sum+h+(h>0 and 10 or 0)
 end
 if k=='quest_close' then sum=#rows>0 and 76 or 0 end
 local hh=math.min(690,84+(pic and 116 or 0)+sum+96)
 local x,y=640-w/2,360-hh/2
 local tint=mark and ranks[mark][1]
 if k=='awaken' then
  -- The circle of summoning turns behind the window in the colour of the rank.
  local turn=options.motion and ticks*.25 or 0
  A.draw{'image','gui/icon/circle.png',640-400,360-400,800,800,fade(tint,.55),22,angle=turn}
 elseif k=='conflict' or k=='alien_note' and tone~='own' then
  -- A foreign window does not sit still: its shadow slips aside.
  local slip=options.motion and ticks%150<9 and (ticks%4<2 and 10 or -8) or 5
  plate(x+slip,y+7,w,hh,14,fade(tones[tone][3],.22),fade(tones[tone][3],.5))
 end
 local ink,quiet,dark=systemFrame(tone,x,y,w,hh,tag,tint)
 local low=dark and 0xffffff14 or 0xffffff90
 local rim=dark and fade(tones[tone][3],.35) or fade(tones[tone][3],.45)
 txt(head,x+40,y+28,w-80,54,33,ink,k=='quest_close' and 'title' or 'bold')
 local at=y+90
 if mark then local pulse=options.motion and 8*math.sin(ticks*.07) or 0;draw('image','gui/icon/glow.svg',640-95-pulse/2,at-45-pulse/2,190+pulse,190+pulse,tint) end
 if pic then for i,p in ipairs(pic) do img(p,640-#pic*58+(i-1)*116+8,at,100,100) end;at=at+116 end
 if mark then badge(mark,x+w/2+62,y+92,34) end
 if k=='quest_close' then
  local total=0
  for _,r in ipairs(rows) do total=total+wide(r[2],28,'bold')+90 end
  local cx=640-(total-14)/2
  for _,r in ipairs(rows) do
   local rw=wide(r[2],28,'bold')+76
   plate(cx,at,rw,58,8,low,rim);icon(r[1],cx+18,at+15,28,quiet);txt(r[2],cx+54,at,rw-60,58,28,ink,'boldLeft')
   cx=cx+rw+14
  end
 else
  for i,r in ipairs(rows) do
   local h=heights[i]
   if k=='inspect' then
    plate(x+36,at,w-72,h,12,low,rim)
    face(r[1],({sein='smug',lisa='proud',nei='joy',soara='proud'})[r[1]],x+50,at+12,68)
    txt(r[2]..'  ·  '..r[4],x+138,at+10,500,36,24,ink,'boldLeft')
    txt(r[5],x+138,at+46,w-200,34,20,quiet,'textLeft')
    txt(tr('рівень ','уровень ','level ')..r[3],x+w-226,at+10,170,36,21,quiet,'bold')
   elseif type(r)=='table' and r[1]=='pair' then
    txt(r[2],x+60,at,200,h,size,quiet,'textLeft');txt(r[3],x+250,at,w-310,h,size,ink,'boldLeft');box(x+60,at+h+4,w-120,1,rim)
   elseif type(r)=='table' then
    plate(x+40,at,w-80,h,10,low,rim);icon(r[1],x+58,at+h/2-13,26,quiet);txt(r[2],x+98,at,w-160,h,size,ink,'textLeft')
   else txt(r,x+56,at,w-112,h,size,ink) end
   at=at+h+10
  end
 end
 button('next',tr('Далі','Далее','Next'),520,y+hh-84,240,62,not dark,nil,25,dark and 'night' or nil)
 if k=='quest_close' then
  -- The wax seal of the guild falls on the paper.
  local age=options.motion and ticks-(S.start or 0) or 100
  local d=age<12 and 88+(12-age)*8 or 88
  local cx,cy=x+w-104,y+hh-70
  veil=math.min(1,age/10)
  plate(cx-d/2,cy-d/2,d,d,d/2,0xa3222cff,0x7c141eff,10);plate(cx-d*.36,cy-d*.36,d*.72,d*.72,d*.36,0xc2343cff,0xe8808060)
  icon('check',cx-d*.2,cy-d*.2,d*.4,0xffe4d4ff)
  veil=1
 end
end
-- The clock of a small game: a round dial that empties and turns red at the end.
local function countdown(x,y)
 local all=patience()
 local left=math.max(0,all-(ticks-(S.start or 0))/60)
 local part=left/all
 local c=left<=3 and 0xff5566ff or left<=all/2 and 0xffc24aff or 0x6fe0b0ff
 local beat=left<=3 and options.motion and 4*math.abs(math.sin(ticks*.1047)) or 0
 plate(x-44-beat,y-44-beat,88+beat*2,88+beat*2,44+beat,0x0a1240f0,c,14)
 for i=0,23 do
  local a=(i/24)*2*math.pi-math.pi/2
  local on=i/24<part
  plate(x+36*math.cos(a)-3,y+36*math.sin(a)-3,6,6,3,on and c or 0xffffff28)
 end
 txt(tostring(math.ceil(left)),x-40,y-34,80,68,34,white,'bold')
end
local function catching(words,pic,word)
 melt(tones.own[6])
 local ink=systemFrame('own',150,120,980,440,tr('МИТЬ','МИГ','MOMENT'),0xffc24aff)
 txt(words,260,150,760,112,28,ink)
 plate(290,322,700,24,12,0xffffff30,0xffffff50)
 plate(640-S.width*700,296,S.width*1400,76,18,0xffc24ac0,0xfff0c0ff)
 img(pic,250+700*S.marker-10,284,100,100)
 button('catch',word,440,430,400,86,true,nil,32)
 countdown(1078,178)
end
function render()
 controls={}
 local k=S.screen
 local o=P[S.current]
 local elapsed=ticks-(S.start or 0)
 local nextText=tr('Далі','Далее','Next')
 if overlay then
  -- Only the scene stays under a window.
  if k=='title' then lobby() elseif k=='battle' then battleView() elseif k=='chapter' then backdrop(S.bg) else stage() end
  controls={};popup()
  if expiry>ticks then
   local w=wide(message,22,'bold')+60
   plate(640-w/2,8,w,46,23,navy,0xffffff90,10);txt(message,640-w/2+10,8,w-20,46,22,white,'bold')
  end
  return
 end
 if k=='title' then lobby()
 elseif k=='battle' then battleView()
 elseif k=='chapter' then chapterView(o,elapsed)
 else
  stage()
  if k=='say' or k=='menu' then
   dialogue()
   if k=='menu' then choices() end
  elseif k=='name' then
   melt();nameWindow(text(o[3]),'next',nextText)
  elseif k=='skill_select' then skills()
  elseif k=='search' then
   local pulse=options.motion and math.sin(ticks*.07)*10 or 0
   for _,p in ipairs({{'bag',373,533},{'sword',167,413},{'ring',753,593}}) do
    if not index(S.found,p[1]) then
     draw('image','gui/icon/glow.svg',p[2]-90-pulse/2,p[3]-90-pulse/2,180+pulse,180+pulse,0xfff0b8ff)
     img('images/item/'..p[1]..'.webp',p[2]-40,p[3]-40,80,80)
     hot('find:'..p[1],p[2]-75,p[3]-75,150,150)
    end
   end
   glass(390,26,500,66,24,'strong')
   txt(tr('Знайди три речі','Найди три вещи','Find three items')..'   '..#S.found..' / 3',400,26,480,66,28,navy,'bold')
   countdown(960,60)
  elseif k=='sys_menu' then bag()
  elseif k=='chapter_card' then summary(o)
  elseif k=='grab' then
   local tries=o[5]:find('tries') and (S.tries or 0) or 0
   local slow=tonumber(o[5]:match('[%d.]+'))+tries*.3+(o[5]:find('dash') and own('dash') and .3 or 0)
   S.marker=.5-.5*math.cos(elapsed*math.pi/(slow*60))
   S.width=tonumber(o[5]:match(', ([%d.]+)'))+.05*tries+bonus('catch')*.01
   catching(text(o[3]),(o[2]:gsub('%.png$','.webp')),text(o[4]))
  elseif k=='chase_goblin' then
   if S.track<=3 then
    melt()
    window(150,140,980,400)
    txt(S.track..' / 3',960,160,90,40,22,soft)
    countdown(1092,172)
    txt(text(D.TRACKS[S.track][1]),210,176,800,180,29,navy)
    local hint=own('detector')
    button('left',tr('Ліворуч','Налево','Left'),240,404,380,86,hint and D.TRACKS[S.track][2]==0,'prev',28)
    button('right',tr('Праворуч','Направо','Right'),660,404,380,86,hint and D.TRACKS[S.track][2]==1,'next',28)
   else
    local tries=S.tries or 0
    local slow=1.1+tries*.3+((S.misses or 0)==0 and .2 or 0)
    S.marker=.5-.5*math.cos(elapsed*math.pi/(slow*60))
    S.width=.09+.05*tries+bonus('catch')*.01
    catching(tr('Перехопи, коли мішок буде в золотому полі!','Перехвати, когда мешок будет в золотом поле!','Catch it when the sack is in the golden zone!'),'images/item/bag.webp',tr('Хапай!','Хватай!','Grab!'))
   end
  elseif k~='pause' then systemWindow(o,k) end
 end
 if expiry>ticks and k~='chapter' and k~='chapter_card' then
  local w=wide(message,22,'bold')+(messageIcon and 90 or 60)
  local left=expiry-ticks
  veil=options.motion and math.min(1,left/14,(120-left)/10) or 1
  local y=k=='battle' and 100 or 92
  glass(640-w/2,y,w,52,24,'strong')
  if messageIcon then icon(messageIcon,640-w/2+20,y+12,28,blue) end
  txt(message,640-w/2+(messageIcon and 52 or 10),y,w-(messageIcon and 66 or 20),52,22,navy,'bold')
  veil=1
 end
end
end
screens()
