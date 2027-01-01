-- Objects made from templates and placed inside each other.
-- local scene = Valkyrie.use('scene').new({tree = {image = 'tree.png', w = 200, h = 300, children = {{of = 'nest', y = -90}}}})
-- local t = scene:add('tree', {x = 400, z = 50}); scene:draw()
local Scene, Node = {}, {}
Scene.__index, Node.__index = Scene, Node
local function copy(v)
  if type(v) ~= 'table' then return v end
  local result = {}
  for key, x in pairs(v) do result[key] = copy(x) end
  return result
end
function Scene:make(template, changes, depth)
  depth = depth or 0
  assert(depth < 16, 'A template contains itself')
  local node = {}
  if template then
    node = copy(assert(self.templates[template], 'Unknown template ' .. tostring(template)))
    if node.of then
      local base = self:make(node.of, nil, depth + 1)
      for key, v in pairs(node) do if key ~= 'children' and key ~= 'of' then base[key] = v end end
      for _, child in ipairs(node.children or {}) do base.children[#base.children + 1] = child end
      node = base
    end
  end
  for key, v in pairs(changes or {}) do if key ~= 'of' then node[key] = copy(v) end end
  node.x, node.y, node.scale, node.angle, node.alpha = node.x or 0, node.y or 0, node.scale or 1, node.angle or 0, node.alpha or 1
  local children = node.children or {}
  node.children = {}
  setmetatable(node, Node)
  for _, child in ipairs(children) do
    node:add(getmetatable(child) == Node and child or self:make(child.of, child, depth + 1))
  end
  return node
end
function Scene:add(template, changes) return self.root:add(self:make(template, changes)) end
function Node:add(child)
  if child.parent then child:remove() end
  child.parent = self
  self.children[#self.children + 1] = child
  return child
end
function Node:remove()
  local p = self.parent
  if not p then return end
  for i, child in ipairs(p.children) do if child == self then table.remove(p.children, i) break end end
  self.parent = nil
end
function Node:find(name)
  if self.name == name then return self end
  for _, child in ipairs(self.children) do
    local found = child:find(name)
    if found then return found end
  end
end
-- Where the object is on the stage, with all its parents.
function Node:world()
  local p = self.parent
  if not p then return self.x, self.y, self.scale, self.angle, self.alpha, self.z end
  local x, y, scale, angle, alpha, z = p:world()
  local a = math.rad(angle)
  local dx, dy = self.x * scale, self.y * scale
  if z or self.z then z = (z or 0) + (self.z or 0) end
  return x + dx * math.cos(a) - dy * math.sin(a), y + dx * math.sin(a) + dy * math.cos(a), scale * self.scale,
    angle + self.angle, alpha * self.alpha, z
end
function Node:draw()
  if self.hidden then return end
  if self.step then self:step() end
  if self.image or self.text then
    local x, y, scale, angle, alpha, z = self:world()
    local w, h = (self.w or 100) * scale, (self.h or 100) * scale
    local color = (self.color or 0xffffffff)
    color = (color & 0xffffff00) | math.floor((color & 255) * math.max(0, math.min(1, alpha)) + .5)
    Valkyrie.draw { self.text and (self.kind or 'text') or 'image', self.text or self.image, x - w / 2, y - h / 2, w, h, color,
      math.max(8, math.min(96, math.floor((self.size or 24) * scale))), angle = angle, flipX = self.flipX, z = z, order = self.order }
  end
  for _, child in ipairs(self.children) do child:draw() end
end
function Scene:draw() self.root:draw() end
function Scene:find(name) return self.root:find(name) end
return { new = function(templates)
  local s = setmetatable({ templates = templates or {} }, Scene)
  s.root = s:make()
  return s
end }
