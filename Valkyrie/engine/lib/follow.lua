-- A camera that follows softly, looks ahead, stays inside the level and shakes from blows.
-- local cam = Valkyrie.use('follow').new({soft = .1, dead = {80, 40}, bounds = {0, 0, 4000, 1200}}); cam:step(x, y)
local Follow = {}
Follow.__index = Follow
function Follow:shake(power) self.power = math.max(self.power, power) end
function Follow:jump(x, y) self.x, self.y = x - 640, y - 360 end
function Follow:step(x, y, zoom)
  local o = self.options
  local dead = o.dead or { 0, 0 }
  local function pull(now, goal, room)
    local d = goal - now
    if math.abs(d) <= room then return now end
    return now + (d - (d > 0 and room or -room)) * (o.soft or .12)
  end
  local vx, vy = x - (self.lastX or x), y - (self.lastY or y)
  self.lastX, self.lastY = x, y
  local ahead = o.ahead or 0
  self.x = pull(self.x, x + vx * ahead - 640, dead[1])
  self.y = pull(self.y, y + vy * ahead - 360, dead[2])
  self.zoom = self.zoom + ((zoom or 1) - self.zoom) * (o.soft or .12)
  if o.bounds then
    local b = o.bounds
    local w, h = 640 - 640 / self.zoom, 360 - 360 / self.zoom -- What the zoom leaves outside.
    self.x = math.max(b[1] - w, math.min(b[1] + b[3] - 1280 + w, self.x))
    self.y = math.max(b[2] - h, math.min(b[2] + b[4] - 720 + h, self.y))
  end
  self.age = self.age + 1
  self.power = self.power * (o.calm or .9)
  if self.power < .05 then self.power = 0 end
  local sx = math.sin(self.age * 1.9) * self.power
  local sy = math.sin(self.age * 2.3 + 1) * self.power
  Valkyrie.camera(self.x + sx, self.y + sy, self.zoom, math.sin(self.age * 1.3) * self.power * .06)
end
return { new = function(options)
  return setmetatable({ options = options or {}, x = 0, y = 0, zoom = 1, power = 0, age = 0 }, Follow)
end }
