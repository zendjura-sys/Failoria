-- The VM uses numeric PCs only in memory. Saves identify the instruction
-- that suspended execution, and the call sites that pushed return addresses.
local address={}
for pc,key in pairs(anchors) do address[key]=pc end
for old,new in pairs(renamed) do address[old]=address[old] or address[new] end

local function array(t)
 if type(t)~='table' then return false end
 local count=0
 for i in pairs(t) do
  if math.type(i)~='integer' or i<1 or i>#t then return false end
  count=count+1
 end
 return count==#t
end

local function validState(p)
 if type(p.hero)~='string' or type(p.bg)~='string' or type(p.party)~='string'
  or type(p.panta_name)~='string' then return false end
 if p.bg~='black' and p.bg~='white' and not images['bg '..p.bg..'.jpg'] and not D.PLACES[p.bg] then return false end
 for _,k in ipairs({'health','coins','xp'}) do
  if type(p[k])~='number' or p[k]<0 then return false end
 end
 for _,k in ipairs({'actors','bag','trust','worn'}) do
  if type(p[k])~='table' then return false end
 end
 for k,n in pairs(p.bag) do if type(k)~='string' or not (D.ITEMS[k] or images['item/'..k..'.webp'] or D.STAND_IN[k]) or type(n)~='number' or n<0 then return false end end
 for _,value in pairs(p.trust) do if type(value)~='number' then return false end end
 if not array(p.order) then return false end
 for _,id in ipairs(p.order) do
  local a=p.actors[id]
  if type(a)~='table' or type(a.key)~='string' or type(a.x)~='number'
    or type(a.y)~='number' or type(a.h)~='number' or (a.mood~=nil and type(a.mood)~='string')
    or (a.flip~=nil and type(a.flip)~='boolean') then return false end
 end
 for _,key in ipairs({'skills','awakened','offer'}) do
  if key~='offer' or p.offer~=nil then
   if not array(p[key]) then return false end
   for _,id in ipairs(p[key]) do if not D.SKILLS[id] then return false end end
  end
 end
 if p.got~=nil and not D.SKILLS[p.got] then return false end
 if p.spark~=nil and math.type(p.spark)~='integer' then return false end
 if p.roll~=nil and (not array(p.roll) or not D.SKILLS[p.roll[1]] or math.type(p.roll[2])~='integer') then return false end
 local k=p.screen
 if k=='battle' then
  local b=p.fight
  if type(b)~='table' or b.key~=P[p.current][2] or not array(b.pack) or not array(b.max)
    or not b.pack[b.target] or not b.pack[b.attacker] or not labels[b.rewind]
    or type(b.turn)~='number' or type(b.intent)~='string' then return false end
  for _,key in ipairs({'bag','open','wait','used','team'}) do if type(b[key])~='table' then return false end end
  for i,foe in ipairs(b.pack) do
   if type(foe)~='table' or type(b.max[i])~='table' or type(foe[1])~='string'
    or type(foe[2])~='number' or type(b.max[i][2])~='number' or b.max[i][2]<=0 then return false end
  end
 elseif k=='name' then return type(p.edit)=='string'
 elseif k=='skill_select' then return p.offer and #p.offer==12
 elseif k=='search' then return array(p.found)
 elseif k=='chase_goblin' then return D.TRACKS[p.track]~=nil or p.track==4
 elseif k=='quest_close' then return array(p.reward) and type(p.reward[1])=='number' and type(p.reward[2])=='number'
 end
 return true
end

local function caption(t) return t:match('^(.-)¦') or t end

local function snapshot()
 local p=clone(S)
 p.version=2
 p.anchor=assert(anchors[S.current])
 p.current=nil;p.pc=nil;p.last=nil;p.start=nil;p.options=nil
 for i,pc in ipairs(S.stack) do p.stack[i]=assert(anchors[pc-1]) end
 if S.screen=='menu' then
  p.prompt=anchors[S.last]
  p.choices={}
  for i,row in ipairs(S.options) do p.choices[i]=caption(row[1]) end
 end
 return p
end

-- nil = empty, false = incompatible or damaged. Never rewrite during migration.
local function readSave(n)
 if settingsProtected then return false end
 local p=A.restore(slot(n))
 if p==nil then return nil end
 if type(p)~='table' or (p.version~=1 and p.version~=2) or not array(p.stack) then return false end
 local old=p.version==1
 if old and (math.type(p.current)~='integer' or p.pc~=p.current+1) then return false end
 local key=p.anchor
 if old then key=legacy[p.current] end
 local pc=address[key]
 if not pc or P[pc][1]~=p.screen or p.screen=='call' then return false end
 p.current=pc;p.pc=pc+1
 if not validState(p) then return false end
 for i,site in ipairs(p.stack) do
  if old then
   if math.type(site)~='integer' then return false end
   site=legacy[site-1]
  end
  local call=address[site]
  if not call or (P[call][1]~='call' and P[call][1]~='battle') then return false end
  p.stack[i]=call+1
 end
 local previous=p.last
 p.last=nil
 if p.screen=='say' then p.last=pc end
 if p.screen=='menu' then
  local prompt=p.prompt
  if old then
   prompt=legacy[previous]
  end
  p.last=address[prompt]
  if not p.last or P[p.last][1]~='say' then return false end
  local selected=p.choices
  if old then
   if not array(p.options) then return false end
   selected={}
   for i,row in ipairs(p.options) do
    if type(row)~='table' or type(row[1])~='string' then return false end
    selected[i]=caption(row[1])
   end
  end
  if not array(selected) or #selected==0 then return false end
  local available={}
  for _,row in ipairs(P[pc][2]) do available[caption(row[1])]=row end
  p.options={}
  for i,title in ipairs(selected) do
   if not available[title] then return false end
   p.options[i]=available[title];available[title]=nil
  end
 else p.options=nil end
 p.version=2;p.anchor=nil;p.prompt=nil;p.choices=nil
 return p
end

local function writeSave(n,p)
 if readSave(n)==false then return false end
 return A.store(slot(n),p)
end
local function protectedLabel()
 return tr('Несумісне або пошкоджене','Несовместимо или повреждено','Incompatible or damaged')
end
