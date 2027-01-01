-- A state machine: idle, walk, jump. Each state may have enter, step, leave and a list of exits.
-- local hero = Valkyrie.use('states').new({idle = {to = {walk = function(c) return c.speed > 0 end}}, walk = {}}, 'idle', context)
local Machine = {}
Machine.__index = Machine
function Machine:go(name, ...)
  assert(self.states[name], 'Unknown state ' .. tostring(name))
  local old = self.states[self.name]
  if old and old.leave then old.leave(self.context, name) end
  self.last, self.name, self.age = self.name, name, 0
  local now = self.states[name]
  if now.enter then now.enter(self.context, self.last, ...) end
end
function Machine:step()
  local state = self.states[self.name]
  -- Exits are tried in a fixed order, so a replay goes the same way.
  for _, name in ipairs(state.order) do
    if state.to[name](self.context, self.age) then self:go(name) break end
  end
  state = self.states[self.name]
  self.age = self.age + 1
  if state.step then state.step(self.context, self.age) end
  return self.name
end
return {
  new = function(states, first, context)
    for _, state in pairs(states) do
      state.to, state.order = state.to or {}, {}
      for name in pairs(state.to) do state.order[#state.order + 1] = name end
      table.sort(state.order)
    end
    local m = setmetatable({ states = states, context = context or {}, age = 0 }, Machine)
    m:go(first)
    return m
  end,
}
