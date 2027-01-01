local A=Valkyrie
local S,history,logbook,overlay,page,ticks,timeout,mode={}, {}, {},nil,1,0,0,nil
local settings=A.restore(9)
local function validToggleMap(t)
 if t==nil then return true end
 if type(t)~='table' then return false end
 local n=0
 for k,v in pairs(t) do
  n=n+1
  if n>64 or type(k)~='string' or #k==0 or #k>64 or type(v)~='boolean' then return false end
 end
 return true
end
local function validSettings(o)
 if type(o)~='table' or not ({true,true,true})[o.lang] or type(o.speed)~='number' or o.speed<=0
    or type(o.sound)~='boolean' or type(o.motion)~='boolean' then return false end
 if not validToggleMap(o.disabledMods) or not validToggleMap(o.disabledDlc) then return false end
 if o.profiles==nil and o.active==nil then return true end
 if type(o.profiles)~='table' or #o.profiles>3 then return false end
 for i in pairs(o.profiles) do
  if math.type(i)~='integer' or i<1 or i>#o.profiles then return false end
 end
 for i=1,#o.profiles do
  local p=o.profiles[i]
  if type(p)~='table' or type(p.id)~='number' or type(p.name)~='string' then return false end
 end
 return math.type(o.active)=='integer' and o.active>=1 and o.active<=#o.profiles
end
local settingsProtected=settings~=nil and not validSettings(settings)
local function storeSettings(o) return not settingsProtected and A.store(9,o) end
local options=not settingsProtected and settings or {lang=1,sound=true,motion=true,speed=1}
-- Settings that came later: what is missing or damaged takes its usual value.
local usual={textSpeed=60,autoSpeed=50,glass=70,textSize=2}
local function percent(v,d) return type(v)=='number' and v>=0 and v<=100 and math.floor(v) or d end
local function complete()
 for k,d in pairs(usual) do options[k]=percent(options[k],d) end
 if options.textSize<1 or options.textSize>3 then options.textSize=2 end
 if type(options.volume)~='table' then options.volume={} end
 for k,d in pairs({master=90,music=80,ambience=80,effects=85}) do options.volume[k]=percent(options.volume[k],d) end
 if type(options.evening)~='boolean' then options.evening=true end
 if type(options.motes)~='boolean' then options.motes=true end
end
complete()
if not options.disabledMods then options.disabledMods={} end
if not options.disabledDlc then options.disabledDlc={} end
-- Existing saves remain with the original local player.
local function profile()
 local id
 repeat
  id=math.random(10000000,99999999)
  for _,p in ipairs(options.profiles or {}) do if p.id==id then id=nil;break end end
 until id
 return {id=id,name=''}
end
if not options.profiles then
 options.profiles={profile()};options.active=1
 storeSettings(options)
end
local function slot(n) return (options.active-1)*10+n end
local function playerName(p)
 return p.name~='' and p.name or ({'ГРАВЕЦЬ','ИГРОК','PLAYER'})[options.lang]
end
local auto,skip,seen=false,false,{}
local message,messageIcon,expiry='',nil,0
local function tr(uk,ru,en) return ({uk,ru,en})[options.lang] end
local function lang(t)
 if not t then return '' end
 if not t:find('¦',1,true) then return t end
 local a,b,c=t:match('^(.-)¦(.-)¦(.*)$')
 return a and tr(a,b,c) or t
end
local function format(n)
 local s=tostring(math.floor(n))
 return s:reverse():gsub('(%d%d%d)','%1 '):reverse():gsub('^ ','')
end
local function belovedName()
 local best,top=nil,70
 for _,who in ipairs(D.LOVES) do
  local pts=S.trust[who] or 0
  if pts>top then top=pts;best=who end
 end
 return best and lang(D.FRIENDS[best]) or ''
end
local function text(t)
 local vars={oil=S.oil,hero=S.hero,chance=S.chance,['level()']=1+S.xp//60,['len(awakened)']=#S.awakened,
 ['thousands(coins)']=format(S.coins),['party!t']=lang(S.party),['panta_name!t']=lang(S.panta_name)}
 local s=lang(t):gsub('%[__%(FRIENDS%[beloved%(%)%[0%]%]%)%]',belovedName())
 return (s:gsub('%[(.-)%]',vars):gsub('{.-}',''))
end
local function alert(t,pic) message=t;messageIcon=pic;expiry=ticks+120 end
local function sound(key) if options.sound then A.sound(key) end end
local function clone(x)
 if type(x)~='table' then return x end
 local y={} for k,v in pairs(x) do y[k]=clone(v) end return y
end
local function index(t,v)
 for i,x in ipairs(t) do if v==x then return i end end
end
local function own(key) return index(S.skills,key) or index(S.awakened,key) end
-- What the ordinary skills add together: kinds are in SKILL_EFFECTS.
local function bonus(kind)
 local sum=0
 for key,e in pairs(D.SKILL_EFFECTS) do if e[1]==kind and own(key) then sum=sum+e[2] end end
 return sum
end
-- How long a small game waits, in seconds. The clock stands still while a window lies over it.
local function patience()
 local k=S.screen
 if k=='grab' then return 9 elseif k=='chase_goblin' then return S.track==4 and 9 or 14 elseif k=='search' then return 24 end
end
local function near(key,n) return (S.trust[key] or 0)>=(n or 46) end
local function beloved(n)
 for _,who in ipairs(D.LOVES) do if near(who,n or 71) then return true end end
 return false
end
local function bond(who,n)
 if own('magnet') and index(D.LOVES,who) then n=n*3 end
 n=n+bonus('trust')+(index(D.LOVES,who) and 0 or bonus('friends'))
 S.trust[who]=math.min(100,(S.trust[who] or 0)+n)
 alert(lang(D.FRIENDS[who])..'   +'..n,'heart')
end
local function give(key,n)
 if not D.ITEMS[key] then return end
 S.bag[key]=math.max(0,(S.bag[key] or 0)+n)
end
local function drink()
 if (S.bag.potion or 0)>0 then give('potion',-1);S.health=math.min(100,S.health+(own('chef') and 60 or 40)+bonus('potion'));sound('splash') end
end
local function test(c)
 if type(c)=='table' then
  local value=S[c[1]]
  if c[2]=='<' then return value<c[3] end
  if c[2]=='>=' then return value>=c[3] end
  error('Invalid operator '..c[2])
 end
 if not c or c=='' then return true end
 if c=='not _return and tries < 2' then return not S._return and S.tries<2 end
 local few,most=c:match('^([%w_]+) < (%d+)$')
 if few then return (S[few] or 0)<tonumber(most) end
 if c:find(' or ') then return test(c:match('^(.-) or ')) or test(c:match(' or (.*)$')) end
 if c:find(' and ') then return test(c:match('^(.-) and ')) and test(c:match(' and (.*)$')) end
 if c:sub(1,4)=='not ' then return not test(c:sub(5)) end
 if c:find('== ""$') then return (S[c:match('^[%w_]+')] or '')=='' end
 local k=c:match('"([^"]+)"')
 if c:find('^owns') then return own(k) end
 if c:find('^near') then return near(k,tonumber(c:match('%d+'))) end
 if c:find('^loadout') then
   local ranks={}
   for _,key in ipairs(S.skills) do ranks[D.SKILLS[key][1]]=true end
   -- «ex» and «sss» mean that there is nothing else in the hand.
   local only=next(ranks,next(ranks))==nil
   return (ranks.ex and ranks.sss and 'both' or only and (ranks.ex and 'ex' or ranks.sss and 'sss') or 'none')==k
 end
 if c:find('^goblin_way in') then return S.goblin_way=='talk' or S.goblin_way=='bucket' end
 if k then return S[c:match('^%w[%w_]*')]==k end
 if c=='beloved()' then return beloved() end
 if c=='bonds()' then return next(S.trust)~=nil end
 if c=='awakened' then return #S.awakened>0 end
 return S[c] and S[c]~=''
end
-- Ranks from the simplest to the rarest; D.CHANCES[rank] = {cards in a hundred, chance to keep it after a wonder}.
local rankOrder={'f','e','d','c','b','a','s','ss','sss','ex'}
local sure={oath=true,spirit=true} -- The story itself gives these two.
local function rankOf(key) return index(rankOrder,D.SKILLS[key][1]) end
-- One card: first the rank by its chance, then any skill of that rank. `free` tells which skills may come.
local function draw(free,top)
 local pool,sum={},0
 for i,rank in ipairs(rankOrder) do
  local list={}
  for _,key in ipairs(skillOrder) do if D.SKILLS[key][1]==rank and free(key) then list[#list+1]=key end end
  if #list>0 and i<=(top or 10) then pool[#pool+1]={list,D.CHANCES[rank][1]};sum=sum+D.CHANCES[rank][1] end
 end
 if sum==0 then return end
 local at=math.random(sum)
 for _,p in ipairs(pool) do
  at=at-p[2]
  if at<=0 then return p[1][math.random(#p[1])] end
 end
end
local function deal()
 local hand
 repeat
  hand={}
  local best=0
  for i=1,12 do
   hand[i]=draw(function(key) return key~='oath' and not index(hand,key) end)
   best=math.max(best,rankOf(hand[i]))
  end
 until best>=7 -- The goddess is sorry: one of the twelve is always S or better.
 table.sort(hand,function(a,b) local x,y=rankOf(a),rankOf(b);if x==y then return index(skillOrder,a)<index(skillOrder,b) end return x>y end)
 S.offer=hand
end
-- A wonder of the story may leave the skill or only flash. Every miss makes the next chance better.
local function awaken(key)
 local chance=sure[key] and 100 or math.min(100,D.CHANCES[D.SKILLS[key][1]][2]+(S.spark or 0))
 S.roll={key,chance}
 if math.random(100)<=chance then S.got=key;if not sure[key] then S.spark=0 end
 else
  S.spark=(S.spark or 0)+15
  S.got=draw(function(k) return not own(k) end,8)
 end
 if S.got then table.insert(S.awakened,S.got) end
end
local function set(line)
 local key,v=line:match('^(%w[%w_]*) = (.*)$')
 local add,n=line:match('^(%w+) %+%= (%d+)')
 local fn,item,count=line:match('^(%w+)%("([^"]+)"[,]?%s*(%d*)')
 if add then S[add]=(S[add] or 0)+tonumber(n)
 elseif fn=='bond' then bond(item,tonumber(count) or 5)
 elseif fn=='take' then give(item,tonumber(count) or 1)
 elseif fn=='drop' then give(item,-1)
 elseif fn=='wear' then S.worn[item]=true
 elseif line:find('^pay') then S.coins=math.max(0,S.coins-tonumber(line:match('%d+')))
 elseif key=='chance' then
  local pct=10+(own('dragon') and 10 or 0)+(own('language') and 5 or 0)+(own('charm') and 5 or 0)+bonus('tame')+(S.dragon_spark and 10 or 0)+(v:find('15') and 15 or 0)
  S.chance=v:find('95') and math.min(95,pct) or pct
 elseif key=='tamed' then S.tamed=math.random(100)<=S.chance
 elseif key=='offer' then deal()
 elseif key=='skills' then S.skills={}
 elseif v=='True' or v=='False' then S[key]=v=='True'
 elseif v=='_return' then S[key]=S._return
 elseif v=='MAX_HEALTH' then S.health=100
 elseif key then S[key]=tonumber(v) or v:match('"(.-)"')
 elseif line=='renpy.block_rollback()' then history={}
 else error(line) end
end
 local function show(op)
 local k=op[4]
 if k=='sparks' then S.sparks=true;return end
 local actor=S.actors[k] or {x=.5,y=1,h=1}
 local place=op[6]
 if not S.actors[k] then table.insert(S.order,index(S.order,op[5]) or #S.order+1,k) end
 actor.key=op[2]
 if op[3]~='' then actor.mood=op[3] end
 if place=='left' or place=='right' or place=='center' then actor.x=({left=.24,right=.76,center=.5})[place];actor.y=1;actor.h=1;actor.flip=nil
 elseif place=='beast' then actor.x=op[7][1] or .3;actor.y=.715;actor.h=op[7][2] or .6;actor.flip=(op[7][3] or 1)<0 or nil
 elseif place=='floating' then actor.x=op[7][1] or .5;actor.h=.45;actor.y=(op[7][2] or .34)+.22;actor.flip=nil
 elseif place=='short' then actor.x=.5;actor.y=.72;actor.h=.68;actor.flip=nil
 elseif place=='overhead' then actor.h=.35;actor.y=.38;actor.flip=nil end
 S.actors[k]=actor
end
local function finish(i)
 local q=D.QUESTS[i+1]
 local xp=q[4]*(q[6] and own('double') and 2 or 1)
 local coins=q[5]
 if own('charm') and coins<1000000 then coins=coins*13//10 end
 if coins<1000000 then coins=coins*(100+bonus('coins'))//100 end
 xp=xp*(100+bonus('xp'))//100
 S.xp=S.xp+xp;S.coins=S.coins+coins;S.reward={xp,coins}
 for _,drop in ipairs(q[3]) do if (S.bag[drop[1]] or 0)==0 then give(drop[1],1) end end
 S.quest=nil;sound('name_glow');history={}
end
local function start()
 S={version=2,pc=labels.start,hero='',stack={},actors={},order={},bg='black',health=100,xp=0,coins=0,bag={},worn={},trust={},skills={},awakened={},quick_menu=true,party='Блукаюча бригада¦Блуждающая бригада¦The Wandering Brigade',panta_name='Панта¦Панта¦Panta'}
 history={};logbook={};overlay=nil;mode=nil;auto=false;skip=false
end
start();S.screen='title'
