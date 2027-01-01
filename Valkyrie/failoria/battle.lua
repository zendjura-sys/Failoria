local function beginFight(op)
 local key=op[2]
 local pack=key=='Duel' and {{'dragon',170}} or key=='Fight' and {{'dog',40},{'dog',40},{'dog',40}} or D.FOES[key].pack
 local target=#pack==1 and 1 or 2
 S.fight={key=key,pack=clone(pack),max=pack,team=op[3],rewind=op[4],attacker=target,target=target,intent='leap',last='leap',
 turn=0,used={},wait={},open={},bag=clone(S.bag)}
 S.health=100;history={}
end
local function findMate(team)
 local best,top=nil,45
 for _,s in ipairs(team) do
  local raw=s:match('[%w_]+')
  local who=(D.TEAM_KEYS and D.TEAM_KEYS[raw]) or raw
  local pts=S.trust[who] or 0
  if pts>top then top=pts;best=who end
 end
 return best
end
-- A foe's own strong move from FOES.tricks: {icon, words, once in how many turns}. Looks only, the rules stay.
local function trick(b)
 local spec=D.FOES[b.key]
 local foe=b.pack[b.attacker]
 local t=spec and spec.tricks and foe and spec.tricks[foe[1]]
 if t and b.intent=='leap' and b.turn%t[3]==t[3]//2 then return t end
end
local function fightText(b)
 local words=D.FOES[b.key] and D.FOES[b.key].words or b.key=='Duel' and D.DUEL or D.BATTLE
 local k=b.open[b.attacker] and 'open' or b.intent
 local own=k=='leap' and trick(b)
 if own and own[2]~='' then return lang(own[2]) end
 return lang(words[k] or D.BRAWL[k] or D.BATTLE[k])
end
local function move(action)
 local b=S.fight
 local t=b.target
 if b.pack[t][2]<=0 then
  for i,f in ipairs(b.pack) do if f[2]>0 then t=i;b.target=i;break end end
 end
 local a=b.attacker
 local boss=#b.pack==1
 local stunned=b.open[t]
 local slash=action~='dodge' and action~='tea' and action~='potion'
 local interrupt=boss and b.intent=='leap' and (action=='blade' or action=='dash' or action=='flurry')
 local function harm(i,dmg)
   local f=b.pack[i]
   f[2]=math.max(0,f[2]-dmg*(b.open[i] and 2 or 1));b.open[i]=nil
 end
 local function once(key)
   if own(key) and not b.used[key] then b.used[key]=true;return true end
 end
 for k,n in pairs(b.wait) do b.wait[k]=math.max(0,n-1) end
 local duration=({blade=3,dash=2,flurry=4,tea=4})[action]
 if duration then b.wait[action]=duration-(S.worn.amulet and 1 or 0) end
 if action=='strike' then harm(t,math.random(14,18)+bonus('strike'))
 elseif action=='blade' then harm(t,34)
 elseif action=='dash' then b.open[t]=true;harm(t,14)
 elseif action=='flurry' then for i,f in ipairs(b.pack) do if f[2]>0 then harm(i,18) end end
 elseif action=='tea' then S.health=math.min(100,S.health+45)
 elseif action=='potion' then drink() end
 sound(slash and 'blade' or action=='dodge' and 'swing' or 'chime')
 if slash and b.turn%3==2 and b.pack[t][2]>0 and findMate(b.team) then
   b.pack[t][2]=math.max(0,b.pack[t][2]-15-bonus('duet'))
 end
 if own('oath') and b.turn%2==0 then for _,f in ipairs(b.pack) do if f[2]>0 then f[2]=math.max(0,f[2]-10) end end end
 if slash and boss and (stunned or own('sync')) then
   local extra=(stunned and 30 or 0)+(own('sync') and 10 or 0)
   b.pack[t][2]=math.max(0,b.pack[t][2]-extra)
 end
 b.blow=nil
 if b.pack[a][2]>0 then
   -- The blow is only for the eyes: who strikes and how. The screen plays it, the rules below decide.
   if not (boss and (interrupt or b.intent=='rest')) then b.blow={foe=a,kind=b.intent,voice=D.FOES[b.key] and D.FOES[b.key].voice or b.key=='Duel' and 'fire' or 'growl'} end
   if boss and (interrupt or b.intent=='rest') then b.open[a]=interrupt and true or nil
   elseif once('magnet') then alert(lang(D.SKILLS.magnet[2]))
   elseif action=='dodge' and b.intent=='leap' then b.open[a]=true
   elseif once('luck') then harm(a,15)
   else
     local damage=b.intent=='leap' and 30 or 14
     if action=='dodge' then damage=bonus('ghost')>0 and 0 or damage//(2*math.max(1,bonus('dodge'))) end
     if own('dragon') then damage=damage*6//10 end
     if own('oath') then damage=damage//2 end
     if beloved(90) then damage=damage*9//10 end
     if damage>0 then damage=math.max(1,damage-bonus('guard')) end
     if damage>=S.health and S.rozuke and not b.used.rozuke then b.used.rozuke=true
     elseif damage>=S.health and once('truck') then harm(a,40)
     else S.health=math.max(0,S.health-damage)
      b.blow.hurt=true end
   end
 end
 if S.health==0 then
   sound('wood')
   S.bag=b.bag;S.fight=nil;table.insert(S.stack,S.pc);S.pc=labels[b.rewind];S.health=100;return true
 end
 S.health=math.min(100,S.health+bonus('regen'))
 local live,ready={},{}
 for i,f in ipairs(b.pack) do if f[2]>0 then
  table.insert(live,i); if not b.open[i] then table.insert(ready,i) end
 end end
 if #live==0 then S.health=100;S.fight=nil;history={};return true end
 if #ready==0 then ready=live end
 b.turn=b.turn+1
 b.attacker=ready[1+b.turn%#ready]
 if boss then
  if b.open[1] then b.intent='rest'
  else b.last=(b.last or 'leap')=='leap' and 'bite' or 'leap';b.intent=b.last end
 else
  b.intent=b.turn%2==0 and 'leap' or 'bite'
 end
 if b.pack[b.target][2]<=0 then b.target=b.attacker end
 for _,i in ipairs(live) do if b.open[i] then b.target=i;break end end
end
local function step()
 S.screen=nil;S.start=ticks
 local limit=0
 while not S.screen do
  limit=limit+1;assert(limit<400,'Cyclic script at '..S.pc)
  local op=assert(P[S.pc],'Missing instruction '..S.pc)
  local k,v=op[1],op[2]
  S.current=S.pc;S.pc=S.pc+1
  if k=='jump' or k=='call' then
   if k=='call' then table.insert(S.stack,S.pc) end
   S.pc=labels[v]
  elseif k=='return' then
   local target=table.remove(S.stack)
   if target then S.pc=(P[target-1] and P[target-1][1]=='battle') and (target-1) or target else start();S.screen='title' end
  elseif k=='goto' then S.pc=v
  elseif k=='when' then if not test(v) then S.pc=op[3] end
  elseif k=='set' then set(v)
  elseif k=='counter' then S[v]=(op[4] and S[v] or 0)+op[3]
  elseif k=='shake' then S.shake=ticks+16
  elseif k=='branch' then if test(v) then S.pc=labels[op[3]] end
  elseif k=='party' then S.party=v
  elseif k=='show' then show(op)
  elseif k=='hide' then S.actors[v]=nil;local i=index(S.order,v);if i then table.remove(S.order,i) end
  elseif k=='scene' then S.actors={};S.order={};S.bg=v;S.sparks=false
  elseif k=='sound' then sound(v)
  elseif k=='music' or k=='ambience' then S[k]=v
  elseif k=='say' then
    local who=tags[v]
    if S.actors[who] and op[3]~='' then S.actors[who].mood=op[3] end
    S.last=S.current; S.screen=k
    table.insert(logbook,{text(names[v]),text(op[4])});if #logbook>160 then table.remove(logbook,1) end
    timeout=ticks+math.floor((100+utf8.len(text(op[4]))*3.4)*2^((50-options.autoSpeed)/25))
  elseif k=='quest_open' then S.quest=v;alert(lang(D.QUESTS[v+1][1]));sound('chime')
  elseif k=='quest_close' then finish(v);S.screen=k
  elseif k=='awaken' then
    if not own(v) then awaken(v);sound('name_glow');S.screen=k;history={} end
  elseif k=='chapter' then
    expiry=0;S.bg=op[4]:gsub('^bg ','');S.actors={};S.order={};S.screen=k
  elseif k=='battle' then expiry=0;beginFight(op);S.screen=k
  elseif k=='menu' then
    S.options={}
    for _,o in ipairs(v) do if test(o[3]) then table.insert(S.options,o) end end
    S.screen=k
  elseif k=='name' then S.edit='';S.screen=k
  elseif k=='chase_goblin' then S.late=false;S.track=1;S.misses=0;S.tries=0;S.screen=k
  elseif k=='grab' then S.late=false;S.screen=k
  elseif k=='search' then S.late=false;S.found={};S.screen=k
  else S.screen=k end
 end
 if S.screen~='say' then skip=false;auto=false end
end
