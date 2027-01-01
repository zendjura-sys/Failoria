-- The game asks for "jump", not for a key: keyboard, touch and gamepad mean the same.
-- local input = Valkyrie.use('actions').new({jump = {press = true, pads = {'pad2'}, zone = {1000, 500, 280, 220}}, back = {keys = {'back'}}})
-- input:step(); if input:hit('jump') then ... end
local Actions = {}
Actions.__index = Actions
local function inside(zone, x, y)
  return zone and x >= zone[1] and y >= zone[2] and x < zone[1] + zone[3] and y < zone[2] + zone[4]
end
function Actions:step()
  local touch, pressed, choice, x, y, text, key = Valkyrie.event()
  local fingers = Valkyrie.touches()
  self.x, self.y, self.text = x, y, text
  for name, a in pairs(self.map) do
    local hit = (a.press and pressed) or (touch and inside(a.zone, x, y)) or (a.choice and a.choice == choice) or false
    for _, k in ipairs(a.keys or {}) do hit = hit or k == key end
    for _, k in ipairs(a.pads or {}) do hit = hit or k == key end
    local held = false
    for _, f in ipairs(fingers) do held = held or inside(a.zone, f.x, f.y) end
    self.now[name] = { hit = hit, held = held or hit or false }
  end
  local sx, sy = Valkyrie.stick()
  if Valkyrie.input.left() then sx = -1 elseif Valkyrie.input.right() then sx = 1 end
  self.moveX, self.moveY = sx, sy
  -- A stick drawn on the screen: the finger that began inside its circle.
  local pad = self.pad
  if pad then
    local found
    for _, f in ipairs(fingers) do
      if f.id == self.finger then found = f
      elseif not self.finger and (f.x - pad.x) ^ 2 + (f.y - pad.y) ^ 2 <= pad.r ^ 2 then found, self.finger = f, f.id end
    end
    if found then
      local dx, dy = (found.x - pad.x) / pad.r, (found.y - pad.y) / pad.r
      local d = math.max(1, math.sqrt(dx * dx + dy * dy))
      self.moveX, self.moveY = dx / d, dy / d
    else
      self.finger = nil
    end
  end
end
function Actions:hit(name) return self.now[name] ~= nil and self.now[name].hit end
function Actions:held(name) return self.now[name] ~= nil and self.now[name].held end
function Actions:move() return self.moveX, self.moveY end
return { new = function(map, pad)
  return setmetatable({ map = map, pad = pad, now = {}, x = 0, y = 0, text = '', moveX = 0, moveY = 0 }, Actions)
end }
