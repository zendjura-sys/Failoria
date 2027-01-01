-- A picture that bends: bones turn its points, so one drawing breathes, nods and waves.
-- local rig = Valkyrie.use('rig').new({image = 'hero.png', w = 400, h = 700, columns = 8, rows = 14,
--   bones = {body = {x = 200, y = 690}, head = {x = 200, y = 220, parent = 'body', area = {120, 0, 160, 230}, soft = 60}}})
-- rig.pose.head.angle = 4; Valkyrie.draw(rig:layer(x, y))
local Rig = {}
Rig.__index = Rig
local function weight(bone, x, y)
  local a = bone.area
  if not a then return 1 end
  local dx = math.max(a[1] - x, 0, x - a[1] - a[3])
  local dy = math.max(a[2] - y, 0, y - a[2] - a[4])
  local d, soft = math.sqrt(dx * dx + dy * dy), bone.soft or 40
  if d >= soft then return 0 end
  local t = 1 - d / soft
  return t * t * (3 - 2 * t)
end
-- Moves a point of the picture by one bone.
local function turn(bone, pose, x, y)
  local a, s = math.rad(pose.angle or 0), pose.scale or 1
  local dx, dy = (x - bone.x) * s * (pose.scaleX or 1), (y - bone.y) * s * (pose.scaleY or 1)
  return bone.x + dx * math.cos(a) - dy * math.sin(a) + (pose.x or 0), bone.y + dx * math.sin(a) + dy * math.cos(a) + (pose.y or 0)
end
function Rig:points()
  local out = {}
  for i, p in ipairs(self.net) do
    local x, y = p[1], p[2]
    -- From the smallest bone to the one that carries everything.
    for _, name in ipairs(self.order) do
      local k = p.weights[name]
      if k > 0 then
        local nx, ny = turn(self.bones[name], self.pose[name], x, y)
        x, y = x + (nx - x) * k, y + (ny - y) * k
      end
    end
    out[i] = { x, y, p[3], p[4] }
  end
  return out
end
function Rig:layer(x, y, scale, more)
  local points = self:points()
  scale = scale or 1
  for _, p in ipairs(points) do p[1], p[2] = p[1] * scale, p[2] * scale end
  local layer = { 'mesh', self.image, x, y, points = points, triangles = self.triangles }
  for key, v in pairs(more or {}) do layer[key] = v end
  return layer
end
return { new = function(t)
  local rig = setmetatable({ image = t.image, bones = t.bones, pose = {}, order = {}, net = {}, triangles = {} }, Rig)
  local function depth(name)
    local n = 0
    while t.bones[name].parent do
      name, n = t.bones[name].parent, n + 1
      assert(t.bones[name] and n < 32, 'Wrong parent of a bone')
    end
    return n
  end
  for name in pairs(t.bones) do rig.pose[name] = {} rig.order[#rig.order + 1] = name end
  table.sort(rig.order, function(a, b)
    local x, y = depth(a), depth(b)
    if x == y then return a < b end
    return x > y
  end)
  local columns, rows = t.columns or 8, t.rows or 12
  for r = 0, rows do
    for c = 0, columns do
      local u, v = c / columns, r / rows
      local p = { u * t.w, v * t.h, u, v, weights = {} }
      for name, bone in pairs(t.bones) do p.weights[name] = weight(bone, p[1], p[2]) end
      rig.net[#rig.net + 1] = p
    end
  end
  for r = 0, rows - 1 do
    for c = 1, columns do
      local i = r * (columns + 1) + c
      for _, n in ipairs({ i, i + 1, i + columns + 2, i, i + columns + 2, i + columns + 1 }) do
        rig.triangles[#rig.triangles + 1] = n
      end
    end
  end
  return rig
end }
