-- Steps back in the story: remembers the state before every line, keeps only what changed.
-- local past = Valkyrie.use('rollback').new(200); past:keep(state); state = past:back() or state
local Past = {}
Past.__index = Past
local function copy(v, depth)
  if type(v) ~= 'table' then
    assert(type(v) ~= 'function' and type(v) ~= 'userdata' and type(v) ~= 'thread', 'Only data can be remembered')
    return v
  end
  assert(depth < 36, 'The state is nested too deep')
  local result = {}
  for key, x in pairs(v) do result[key] = copy(x, depth + 1) end
  return result
end
local function same(a, b)
  if type(a) ~= 'table' or type(b) ~= 'table' then return a == b end
  for key, v in pairs(a) do if not same(v, b[key]) then return false end end
  for key in pairs(b) do if a[key] == nil then return false end end
  return true
end
function Past:keep(state)
  for i = #self.list, self.at + 1, -1 do self.list[i] = nil end -- A new choice: the old future is gone.
  local last, now = self.list[self.at], {}
  for key, v in pairs(state) do
    -- Unchanged branches are shared with the previous moment.
    now[key] = last and same(last[key], v) and last[key] or copy(v, 1)
  end
  self.list[#self.list + 1] = now
  if #self.list > self.limit then table.remove(self.list, 1) end
  self.at = #self.list
end
function Past:back(count)
  if self.at <= 1 then return nil end
  self.at = math.max(1, self.at - (count or 1))
  return copy(self.list[self.at], 0)
end
function Past:forward()
  if self.at >= #self.list then return nil end
  self.at = self.at + 1
  return copy(self.list[self.at], 0)
end
function Past:clear() self.list, self.at = {}, 0 end
return { new = function(limit) return setmetatable({ list = {}, at = 0, limit = limit or 100 }, Past) end }
