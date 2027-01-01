-- Pictures that follow each other: a sheet of frames or separate files, with events on frames.
-- local a = Valkyrie.use('animator').new({image = 'hero.png', w = 64, h = 64, columns = 8,
--   clips = {run = {frames = {1, 2, 3, 4}, every = 6}, hit = {frames = {9, 10}, every = 4, once = true, next = 'run'}}}, 'run')
local Animator = {}
Animator.__index = Animator
function Animator:play(name, again)
  assert(self.sheet.clips[name], 'Unknown clip ' .. tostring(name))
  if self.clip == name and not again then return end
  self.clip, self.age, self.over = name, 0, false
end
-- Returns the name of the event of a frame that has just come.
function Animator:step(speed)
  local clip = self.sheet.clips[self.clip]
  local before = self:index()
  self.age = self.age + (speed or 1)
  if clip.once and self.age >= #clip.frames * clip.every then
    if clip.next then self:play(clip.next) else self.age, self.over = #clip.frames * clip.every - 1, true end
  end
  local now = self:index()
  if now ~= before and clip == self.sheet.clips[self.clip] and clip.events then return clip.events[now] end
end
function Animator:index()
  local clip = self.sheet.clips[self.clip]
  return math.floor(self.age / clip.every) % #clip.frames + 1
end
function Animator:frame() return self.sheet.clips[self.clip].frames[self:index()] end
-- A layer for Valkyrie.draw; more fields (z, flipX, angle) may be added to it.
function Animator:layer(x, y, w, h, color)
  local s, frame = self.sheet, self:frame()
  if type(frame) == 'string' then return { 'image', frame, x, y, w, h, color or 0xffffffff, 24 } end
  local column, row = (frame - 1) % s.columns, (frame - 1) // s.columns
  return { 'image', s.image, x, y, w, h, color or 0xffffffff, 24, src = { column * s.w, row * s.h, s.w, s.h } }
end
return { new = function(sheet, first)
  local a = setmetatable({ sheet = sheet, age = 0 }, Animator)
  a:play(first)
  return a
end }
