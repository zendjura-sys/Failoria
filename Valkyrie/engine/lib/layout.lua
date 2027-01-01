-- Places for buttons and panels: rows, columns and grids that divide the room by themselves.
-- local ui = Valkyrie.use('layout')
-- local places = ui.solve(ui.column {pad = 20, gap = 10, ui.item('title', {h = 60}), ui.row {gap = 10, ui.item('yes'), ui.item('no')}}, 100, 100, 600, 400)
-- places.yes.x, .y, .w, .h; ui.at(places, x, y) gives the name under a finger.
local ui = {}
local function box(kind, t) t.kind = kind return t end
function ui.row(t) return box('row', t) end
function ui.column(t) return box('column', t) end
function ui.grid(t) return box('grid', t) end
function ui.item(name, t) t = t or {} t.name = name return box('item', t) end
local function place(node, x, y, w, h, out)
  if node.name then out[node.name] = { x = x, y = y, w = w, h = h } out[#out + 1] = node.name end
  local pad, gap, n = node.pad or 0, node.gap or 0, #node
  x, y, w, h = x + pad, y + pad, w - 2 * pad, h - 2 * pad
  if node.kind == 'grid' then
    local columns = node.columns or 2
    local rows = math.ceil(n / columns)
    local cw, ch = (w - gap * (columns - 1)) / columns, node.rowH or (h - gap * (rows - 1)) / math.max(1, rows)
    for i, child in ipairs(node) do
      place(child, x + (i - 1) % columns * (cw + gap), y + (i - 1) // columns * (ch + gap), cw, ch, out)
    end
    return
  end
  if node.kind == 'item' then return end
  local across = node.kind == 'row'
  local own = across and 'w' or 'h'
  local room, parts = (across and w or h) - gap * math.max(0, n - 1), 0
  for _, child in ipairs(node) do
    if child[own] then room = room - child[own] else parts = parts + (child.grow or 1) end
  end
  local at = 0
  if parts == 0 then at = node.align == 'center' and room / 2 or node.align == 'end' and room or 0 end
  for _, child in ipairs(node) do
    local size = child[own] or math.max(0, room) * (child.grow or 1) / parts
    if across then
      local ch = math.min(h, child.h or h)
      place(child, x + at, y + (h - ch) / 2, size, ch, out)
    else
      local cw = math.min(w, child.w or w)
      place(child, x + (w - cw) / 2, y + at, cw, size, out)
    end
    at = at + size + gap
  end
end
function ui.solve(node, x, y, w, h)
  local out = {}
  place(node, x or 0, y or 0, w or 1280, h or 720, out)
  return out
end
function ui.at(places, x, y)
  for i = #places, 1, -1 do -- What is inside is found before what is around.
    local p = places[places[i]]
    if x >= p.x and y >= p.y and x < p.x + p.w and y < p.y + p.h then return places[i] end
  end
end
-- The next item for the arrow keys and the gamepad.
function ui.next(list, now, key)
  local at = 0
  for i, name in ipairs(list) do if name == now then at = i end end
  if key == 'down' then return list[at % #list + 1] end
  if key == 'up' then return list[(at - 2) % #list + 1] end
  return now
end
return ui
