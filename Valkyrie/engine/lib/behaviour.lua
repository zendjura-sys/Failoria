-- Decisions of characters as a tree. A node returns true (done), false (failed) or 'running'.
-- local b = Valkyrie.use('behaviour')
-- local wolf = b.first {b.all {b.check(seesHero), b.act(chase)}, b.act(wander)}; wolf(context) once a step.
local b = {}
-- One after another until a failure.
function b.all(list)
  local at = {}
  return function(c)
    for i = at[c] or 1, #list do
      local r = list[i](c)
      if r == 'running' then at[c] = i return r end
      if not r then at[c] = nil return false end
    end
    at[c] = nil
    return true
  end
end
-- The first that works. Starts from the top every time, so danger interrupts a walk.
function b.first(list)
  return function(c)
    for _, node in ipairs(list) do
      local r = node(c)
      if r then return r end
    end
    return false
  end
end
-- Everything at once; done when all are done.
function b.together(list)
  return function(c)
    local result = true
    for _, node in ipairs(list) do
      local r = node(c)
      if not r then return false end
      if r == 'running' then result = r end
    end
    return result
  end
end
function b.check(f) return function(c) return f(c) and true or false end end
function b.act(f) return function(c) local r = f(c) if r == nil then return true end return r end end
function b.invert(node) return function(c) local r = node(c) if r == 'running' then return r end return not r end end
function b.wait(steps)
  local left = {}
  return function(c)
    left[c] = (left[c] or steps) - 1
    if left[c] > 0 then return 'running' end
    left[c] = nil
    return true
  end
end
function b.again(node, times)
  local count = {}
  return function(c)
    local r = node(c)
    if r == 'running' then return r end
    if not r then count[c] = nil return false end
    count[c] = (count[c] or 0) + 1
    if times and count[c] >= times then count[c] = nil return true end
    return 'running'
  end
end
-- No more often than once in so many steps.
function b.rest(node, steps)
  local ready = {}
  return function(c)
    local now = Valkyrie.stats().ticks
    if ready[c] and now < ready[c] then return false end
    local r = node(c)
    if r == true then ready[c] = now + steps end
    return r
  end
end
return b
