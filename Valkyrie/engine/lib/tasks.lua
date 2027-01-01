-- Scripts that read from top to bottom and wait in the middle.
-- local tasks = Valkyrie.use('tasks').new()
-- tasks:run(function(t) walk() t:wait(30) say('...') t:event('tap') end); tasks:step() once a step.
local Tasks, Task = {}, {}
Tasks.__index, Task.__index = Tasks, Task
function Task:wait(steps) for _ = 1, steps do coroutine.yield() end end
function Task:till(test) while not test() do coroutine.yield() end end
function Task:event(name)
  self.waits = name
  repeat coroutine.yield() until self.waits == nil
  return self.news
end
-- Runs several scripts together and goes on when all are finished.
function Task:all(...)
  local list = {}
  for i, f in ipairs({ ... }) do list[i] = self.owner:run(f) end
  self:till(function()
    for _, t in ipairs(list) do if not t.done then return false end end
    return true
  end)
end
function Task:stop() self.done = true end
function Tasks:run(f, ...)
  local task = setmetatable({ owner = self, args = table.pack(...) }, Task)
  task.thread = coroutine.create(f)
  self.list[#self.list + 1] = task
  return task
end
function Tasks:send(name, news)
  for _, t in ipairs(self.list) do
    if t.waits == name then t.waits, t.news = nil, news end
  end
end
function Tasks:step()
  local living = {}
  for i = 1, #self.list do
    local t = self.list[i]
    if not t.done then
      local ok, trouble
      if t.args then
        local args = t.args
        t.args = nil
        ok, trouble = coroutine.resume(t.thread, t, table.unpack(args, 1, args.n))
      else
        ok, trouble = coroutine.resume(t.thread)
      end
      if not ok then error(trouble, 0) end
      if coroutine.status(t.thread) == 'dead' then t.done = true end
    end
  end
  for _, t in ipairs(self.list) do if not t.done then living[#living + 1] = t end end
  self.list = living
  return #living
end
function Tasks:clear() for _, t in ipairs(self.list) do t.done = true end self.list = {} end
return { new = function() return setmetatable({ list = {} }, Tasks) end }
