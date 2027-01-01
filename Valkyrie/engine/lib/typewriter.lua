-- Text that appears letter by letter: pauses at commas, {wait=30} and {speed=2} inside the line, marks {b}, {color=...} kept whole.
-- local line = Valkyrie.use('typewriter').new('Привіт... {wait=20}{b}Це я!{/b}', 1.5); line:step(); Valkyrie.draw(line:layer(x, y, w, h, color, size))
local Writer = {}
Writer.__index = Writer
local stops = { [','] = 6, [';'] = 8, ['.'] = 12, ['!'] = 12, ['?'] = 12, ['…'] = 16 }
local function new(text, speed)
  local w = setmetatable({ seen = 0, due = 0, speed = speed or 1, pauses = {}, speeds = {} }, Writer)
  local clean, letters, i = {}, 0, 1
  while i <= #text do
    local key, value, last = text:match('^{(%a+)=([%d%.]+)}()', i)
    if key == 'wait' then w.pauses[letters] = tonumber(value) i = last
    elseif key == 'speed' then w.speeds[letters] = tonumber(value) i = last
    elseif text:sub(i, i + 1) == '{{' then clean[#clean + 1] = '{{' letters = letters + 1 i = i + 2
    elseif text:sub(i, i) == '{' then
      local tag = text:match('^{[^{}]*}', i)
      if not tag then error('Unfinished mark in the line: ' .. text) end
      clean[#clean + 1] = tag
      i = i + #tag
    else
      local letter = text:match('^[%z\1-\127\194-\244][\128-\191]*', i) or text:sub(i, i)
      clean[#clean + 1] = letter
      letters = letters + 1
      local next = text:sub(i + #letter, i + #letter)
      if stops[letter] and (next == ' ' or next == '{') then w.pauses[letters] = w.pauses[letters] or stops[letter] end
      i = i + #letter
    end
  end
  w.text, w.letters = table.concat(clean), letters
  return w
end
function Writer:step()
  if self.seen >= self.letters then return true end
  if self.speeds[self.seen] then self.speed = self.speeds[self.seen] self.speeds[self.seen] = nil end
  local pause = self.pauses[self.seen]
  if pause and pause > 0 then self.pauses[self.seen] = pause - 1 return false end
  self.due = self.due + self.speed
  while self.due >= 1 and self.seen < self.letters do
    self.seen, self.due = self.seen + 1, self.due - 1
    if self.pauses[self.seen] then self.due = 0 end
  end
  return self.seen >= self.letters
end
function Writer:finish() self.seen = self.letters end
function Writer:done() return self.seen >= self.letters end
function Writer:layer(x, y, w, h, color, size, centred)
  return { centred and 'rich' or 'richLeft', self.text, x, y, w, h, color or 0xffffffff, size or 30, reveal = self.seen }
end
return { new = new }
