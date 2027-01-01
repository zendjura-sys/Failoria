-- Maps made in the free Tiled editor and saved as JSON, with the tile set inside the map.
-- local level = Valkyrie.use('tiled').load('levels/town.json', 'levels/'); level:draw(); level.objects holds the points and areas.
local Level = {}
Level.__index = Level
function Level:draw(x, y, z)
  for _, name in ipairs(self.layers) do Valkyrie.draw { 'tilemap', name, x or 0, y or 0, self.scale, 0, z = z } end
end
function Level:find(name)
  for _, o in ipairs(self.objects) do if o.name == name then return o end end
end
local function flat(list)
  local out = {}
  for _, p in ipairs(list or {}) do out[p.name] = p.value end
  return out
end
return { load = function(path, folder, scale)
  local map = Valkyrie.json(path)
  assert(map.orientation == 'orthogonal' or map.orientation == 'isometric' or map.orientation == 'hexagonal', 'Unknown map')
  assert(not map.infinite, 'Turn off "Infinite" in the properties of the map')
  local set = assert(map.tilesets and map.tilesets[1], 'The map has no tile set')
  assert(set.image, 'Embed the tile set in the map')
  local level = setmetatable({ layers = {}, objects = {}, scale = scale or 1, properties = flat(map.properties),
    width = map.width * map.tilewidth, height = map.height * map.tileheight, solid = {} }, Level)
  for _, tile in ipairs(set.tiles or {}) do
    if flat(tile.properties).solid then level.solid[tile.id + 1] = true end
  end
  for _, layer in ipairs(map.layers) do
    if layer.type == 'tilelayer' and layer.visible ~= false then
      assert(type(layer.data) == 'table', 'Save the map with the format CSV')
      local cells = {}
      -- The upper bits hold turns of a tile; the engine draws them straight.
      for i, gid in ipairs(layer.data) do
        local id = gid & 0x1fffffff
        cells[i] = id == 0 and 0 or id - set.firstgid + 1
      end
      local name = path .. '/' .. layer.name
      Valkyrie.tilemap(name, { image = (folder or '') .. set.image, shape = ({ orthogonal = 'square', hexagonal = 'hexagon' })[map.orientation] or map.orientation,
        columns = layer.width, rows = layer.height, tileW = set.tilewidth, tileH = set.tileheight, perRow = set.columns,
        margin = set.margin, spacing = set.spacing, cellW = map.tilewidth, cellH = map.tileheight, cells = cells })
      level.layers[#level.layers + 1] = name
      level[layer.name] = name
    elseif layer.type == 'objectgroup' then
      for _, o in ipairs(layer.objects) do
        level.objects[#level.objects + 1] = { name = o.name, kind = o.type or o.class, x = o.x, y = o.y, w = o.width, h = o.height,
          properties = flat(o.properties) }
      end
    end
  end
  return level
end }
