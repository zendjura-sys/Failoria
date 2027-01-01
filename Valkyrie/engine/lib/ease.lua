-- Smooth movement of numbers and chains of such movements.
-- local ease = Valkyrie.use('ease')
-- local t = ease.timeline():to(hero, 30, {x = 400}, 'outBack'):wait(20):call(shout); t:step() once a step.
local ease = {}
local pi = math.pi
local function out(f) return function(t) return 1 - f(1 - t) end end
local function both(f) return function(t) return t < .5 and f(2 * t) / 2 or 1 - f(2 - 2 * t) / 2 end end
local shapes = {
  Sine = function(t) return 1 - math.cos(t * pi / 2) end,
  Quad = function(t) return t * t end,
  Cubic = function(t) return t ^ 3 end,
  Quart = function(t) return t ^ 4 end,
  Expo = function(t) return t == 0 and 0 or 2 ^ (10 * t - 10) end,
  Back = function(t) return t * t * (2.70158 * t - 1.70158) end,
  Elastic = function(t)
    if t <= 0 or t >= 1 then return t <= 0 and 0 or 1 end
    return -2 ^ (10 * t - 10) * math.sin((t * 10 - 10.75) * 2 * pi / 3)
  end,
  Bounce = function(t)
    t = 1 - t
    local n, d = 7.5625, 2.75
    if t < 1 / d then return 1 - n * t * t end
    if t < 2 / d then t = t - 1.5 / d return 1 - (n * t * t + .75) end
    if t < 2.5 / d then t = t - 2.25 / d return 1 - (n * t * t + .9375) end
    t = t - 2.625 / d
    return 1 - (n * t * t + .984375)
  end,
}
ease.linear = function(t) return t end
ease.smooth = function(t) return t * t * (3 - 2 * t) end
for name, f in pairs(shapes) do
  ease['in' .. name], ease['out' .. name], ease['inOut' .. name] = f, out(f), both(f)
end
function ease.at(name, t)
  return assert(ease[name or 'smooth'], 'Unknown easing')(math.max(0, math.min(1, t)))
end
function ease.mix(a, b, t) return a + (b - a) * t end

local Timeline = {}
Timeline.__index = Timeline
function ease.timeline() return setmetatable({ items = {}, now = 1, age = 0 }, Timeline) end
local function add(line, item) line.items[#line.items + 1] = item return line end
function Timeline:to(target, steps, goals, shape)
  assert(ease[shape or 'smooth'], 'Unknown easing')
  return add(self, { kind = 'to', target = target, steps = steps, goals = goals, shape = shape or 'smooth' })
end
function Timeline:wait(steps) return add(self, { kind = 'wait', steps = steps }) end
function Timeline:call(f) return add(self, { kind = 'call', steps = 0, f = f }) end
-- Several chains at once; the next item starts when the longest one is over.
function Timeline:all(...) return add(self, { kind = 'all', steps = 0, lines = { ... } }) end
function Timeline:loop(times) self.times = times or math.huge return self end
function Timeline:restart()
  self.now, self.age, self.done = 1, 0, false
  for _, item in ipairs(self.items) do
    item.from = nil
    if item.lines then for _, line in ipairs(item.lines) do line:restart() end end
  end
end
function Timeline:step()
  if self.done then return true end
  while true do
    local item = self.items[self.now]
    if not item then
      self.times = (self.times or 1) - 1
      if self.times > 0 and #self.items > 0 then
        self:restart()
        return false
      end
      self.done = true
      return true
    end
    if item.kind == 'call' then
      item.f()
    elseif item.kind == 'all' then
      local over = true
      for _, line in ipairs(item.lines) do over = line:step() and over end
      if not over then return false end
    else
      if item.kind == 'to' and not item.from then
        item.from = {}
        for key in pairs(item.goals) do item.from[key] = item.target[key] end
      end
      self.age = self.age + 1
      if item.kind == 'to' then
        local t = ease.at(item.shape, self.age / math.max(1, item.steps))
        for key, goal in pairs(item.goals) do item.target[key] = ease.mix(item.from[key], goal, t) end
      end
      if self.age < item.steps then return false end
    end
    self.now, self.age = self.now + 1, 0
    if item.kind == 'to' or item.kind == 'wait' then return self.items[self.now] == nil and self:step() end
  end
end
return ease
