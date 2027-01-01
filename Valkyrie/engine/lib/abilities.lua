-- Numbers of a hero, temporary effects and skills with a price and a rest.
-- local hero = Valkyrie.use('abilities').new({health = 100, mana = 50, power = 10})
-- hero:learn('fire', {cost = {mana = 10}, rest = 120, use = function(self, target) target:change('health', -self:get('power')) end})
local Actor = {}
Actor.__index = Actor
function Actor:get(name)
  local v = assert(self.base[name], 'Unknown number ' .. tostring(name))
  local add, times = 0, 1
  for _, e in ipairs(self.effects) do
    if e.add and e.add[name] then add = add + e.add[name] * e.stacks end
    if e.times and e.times[name] then times = times * e.times[name] ^ e.stacks end
  end
  return (v + add) * times
end
function Actor:change(name, by)
  local limit = self.limits[name] or math.huge
  self.base[name] = math.max(0, math.min(limit, assert(self.base[name], 'Unknown number ' .. tostring(name)) + by))
  return self.base[name]
end
-- {name, steps, add = {power = 5}, times = {speed = .5}, every = 60, tick = function(self) end, stack = 3, tag = 'poison'}
function Actor:affect(effect)
  for _, e in ipairs(self.effects) do
    if e.name == effect.name then
      e.left = effect.steps
      e.stacks = math.min(effect.stack or 1, e.stacks + 1)
      return e
    end
  end
  local e = { left = effect.steps, age = 0, stacks = 1 }
  for key, v in pairs(effect) do e[key] = v end
  self.effects[#self.effects + 1] = e
  return e
end
function Actor:has(tag)
  for _, e in ipairs(self.effects) do if e.tag == tag or e.name == tag then return true end end
  return false
end
function Actor:cure(tag)
  for i = #self.effects, 1, -1 do
    local e = self.effects[i]
    if e.tag == tag or e.name == tag then table.remove(self.effects, i) end
  end
end
function Actor:learn(name, skill) self.skills[name] = { skill = skill, ready = 0 } end
-- true, or nil and the reason: 'rest', 'cost', 'blocked'.
function Actor:can(name)
  local s = assert(self.skills[name], 'Unknown skill ' .. tostring(name))
  if s.ready > 0 then return nil, 'rest' end
  for key, price in pairs(s.skill.cost or {}) do if self.base[key] < price then return nil, 'cost' end end
  for _, tag in ipairs(s.skill.blocked or {}) do if self:has(tag) then return nil, 'blocked' end end
  return true
end
function Actor:use(name, ...)
  local ok, why = self:can(name)
  if not ok then return nil, why end
  local s = self.skills[name]
  for key, price in pairs(s.skill.cost or {}) do self:change(key, -price) end
  s.ready = s.skill.rest or 0
  s.skill.use(self, ...)
  return true
end
-- How much of the rest is left, 0..1, for a button.
function Actor:resting(name)
  local s = self.skills[name]
  return (s.skill.rest or 0) > 0 and s.ready / s.skill.rest or 0
end
function Actor:step()
  for _, s in pairs(self.skills) do s.ready = math.max(0, s.ready - 1) end
  for i = #self.effects, 1, -1 do
    local e = self.effects[i]
    e.age = e.age + 1
    if e.tick and e.age % (e.every or 60) == 0 then for _ = 1, e.stacks do e.tick(self) end end
    if e.left then
      e.left = e.left - 1
      if e.left <= 0 then
        table.remove(self.effects, i)
        if e.over then e.over(self) end
      end
    end
  end
end
return { new = function(numbers, limits)
  local a = setmetatable({ base = {}, limits = limits or {}, effects = {}, skills = {} }, Actor)
  for key, v in pairs(numbers) do
    a.base[key] = v
    if not limits and (key == 'health' or key == 'mana') then a.limits[key] = v end
  end
  return a
end }
