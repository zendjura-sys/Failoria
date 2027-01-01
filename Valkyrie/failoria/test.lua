-- Exercise the same input dispatch as SDL. Output a replay for the unmodified player.
local tick=update
local frame,done=0,false
local count={}
local function click(id)
 for _,b in ipairs(controls) do
  if b[1]==id then return b[2]+b[4]/2,b[3]+b[5]/2 end
 end
 error('No '..id..' at '..S.screen..' '..(S.current or 0))
end
-- The last two routes never make it in time: every small game must lead on by its other branch.
local lazy,lates=route>=5,0
local checkpoints=0
function update(dt)
 if done then return end
 local clickId,press,typed=nil,false,''
 local k=S.screen
 if frame==0 then math.randomseed(seed)
 elseif frame==1 then clickId='settings'
 elseif frame==2 then clickId='lang'..language
 elseif frame==3 then clickId='close'
 elseif k=='title' then
  if frame>4 then
   assert(checkpoints==16,'Missing chapter ends: '..checkpoints)
   assert(not lazy or lates>=10,'Small games without an end by the clock: '..lates)
   done=true;A.mode('complete',false);return
  end
  clickId='new'
 elseif lazy and patience() then S.start=S.start-90;if ticks+1-S.start>=patience()*60 then lates=lates+1 end
 elseif k=='name' then typed='Марко';press=true
 elseif k=='menu' then clickId='choice'..(1+((route-1)%#S.options))
 elseif k=='skill_select' then
  local order={'blade','flurry','dash','tea','dragon','truck','magnet','double','sync','charm','luck'}
  if #S.skills==6 then clickId='confirm'
  else
   for _,a in ipairs(order) do if index(S.offer,a) and not own(a) then clickId='pick'..index(S.offer,a);break end end
   if not clickId then for i,a in ipairs(S.offer) do if not own(a) then clickId='pick'..i;break end end end
  end
 elseif k=='search' then clickId='find:'..({'bag','sword','ring'})[#S.found+1]
 elseif k=='sys_menu' then clickId=S.worn.sword and 'leave' or 'item:sword'
 elseif k=='battle' then
  local b=S.fight
  local function ready(key)return own(key) and (b.wait[key] or 0)==0 end
  if S.health<45 and ready('tea') then clickId='tea'
  elseif S.health<42 and (S.bag.potion or 0)>0 then clickId='potion'
  elseif #b.pack>1 and ready('flurry') then clickId='flurry'
  elseif ready('blade') then clickId='blade'
  elseif b.intent=='leap' then clickId='dodge'
  elseif ready('dash') then clickId='dash'
  else clickId='strike' end
 elseif k=='chase_goblin' then
  if S.track<=3 then clickId=D.TRACKS[S.track][2]==0 and 'left' or 'right'
  elseif math.abs(S.marker-.5)<=S.width then clickId='catch' end
 elseif k=='grab' then if math.abs(S.marker-.5)<=S.width then clickId='catch' end
 else
  if k=='chapter_card' then checkpoints=checkpoints+1 end
  press=true
 end
 local x,y=0,0
 if clickId then x,y=click(clickId) end
 A.event=function()return clickId~=nil,press or clickId~=nil,0,x,y,typed,'' end
 tick(dt)
 if S.current then
  assert(A.store(8,snapshot()))
  local copy=readSave(8)
  assert(copy and copy.current==S.current and copy.pc==S.pc and #copy.stack==#S.stack,"Bad snapshot at "..S.current.." "..S.screen)
 end
 if S.current then count[S.current]=(count[S.current] or 0)+1;assert(count[S.current]<230,'stuck '..S.current) end
 A.log(table.concat({frame,clickId and math.floor(x) or -1,clickId and math.floor(y) or -1,press and 1 or 0,typed,S.current or 0,S.screen,S.bg,S.fight and S.fight.key or '-'},'|'))
 frame=frame+1
end
