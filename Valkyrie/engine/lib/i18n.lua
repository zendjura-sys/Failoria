-- Translations with numbers and gaps.
-- local t = Valkyrie.use('i18n').new({uk = {coins = {'{n} монета', '{n} монети', '{n} монет'}}, en = {coins = {'{n} coin', '{n} coins'}}}, 'uk')
-- t('coins', {n = 5}) -> '5 монет'
local I18n = {}
I18n.__index = I18n
local function slavic(n)
  local a, b = n % 10, n % 100
  if a == 1 and b ~= 11 then return 1 end
  if a >= 2 and a <= 4 and (b < 12 or b > 14) then return 2 end
  return 3
end
local forms = { uk = slavic, ru = slavic, be = slavic,
  pl = function(n) return n == 1 and 1 or slavic(n) == 2 and 2 or 3 end,
  fr = function(n) return n < 2 and 1 or 2 end, ja = function() return 1 end, zh = function() return 1 end }
function I18n:get(key, values)
  local v = (self.words[self.language] or {})[key]
  if v == nil then
    self.missing[key] = true
    v = (self.words[self.fallback] or {})[key]
  end
  if v == nil then return key end
  if type(v) == 'table' then
    local n = values and values.n or 1
    local form = forms[self.language] or function(x) return x == 1 and 1 or 2 end
    v = v[form(n)] or v[#v]
  end
  return (v:gsub('{(%a+)}', function(name) if values and values[name] ~= nil then return tostring(values[name]) end end))
end
I18n.__call = I18n.get
function I18n:use(language) assert(self.words[language], 'No language ' .. tostring(language)) self.language = language end
return { new = function(words, language, fallback)
  return setmetatable({ words = words, language = language, fallback = fallback or language, missing = {} }, I18n)
end }
