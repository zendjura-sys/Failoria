local V = Valkyrie
local function near(a, b, room) assert(math.abs(a - b) <= (room or .01), a .. ' is not ' .. b) end
local function same(a, b, what) assert(a == b, (what or '') .. ': ' .. tostring(a) .. ' is not ' .. tostring(b)) end
local ease, tasks, rollback = V.use('ease'), V.use('tasks'), V.use('rollback')
same(V.use('ease'), ease, 'a library is made once')

local function camera()
  V.camera(100, 50, 2, 30)
  local x, y = V.project(300, 400, 200)
  local bx, by = V.unproject(x, y, 200)
  near(bx, 300, .1) near(by, 400, .1)
  V.camera(0, 0, 1, 0)
  local cx, cy, s = V.project(640, 360, 800)
  near(cx, 640) near(cy, 360) near(s, .5)
  local _, _, closer = V.project(0, 0, -400)
  near(closer, 2)
end
local function maps()
  local cells = {}
  for i = 1, 25 do cells[i] = 1 end
  for _, i in ipairs({ 8, 13, 18 }) do cells[i] = 2 end -- A wall in the third column, rows 2 to 4.
  for _, shape in ipairs({ 'square', 'isometric', 'hexagon' }) do
    V.tilemap('m', { image = 'pictures/tiles.png', shape = shape, columns = 5, rows = 5, tileW = 64, tileH = 64, cellH = 32, perRow = 5, cells = cells })
    for c = 1, 5 do for r = 1, 5 do
      local x, y = V.cell('m', c, r)
      local pc, pr = V.pick('m', x, y)
      same(pc, c, shape) same(pr, r, shape)
    end end
    local out = V.pick('m', -500, -500)
    same(out, 0, 'outside')
    local way = V.path('m', 1, 3, 5, 3, { [2] = true })
    assert(#way >= 7, shape .. ' goes around')
    same(way[1][1], 1) same(way[#way][1], 5)
    for _, p in ipairs(way) do assert(V.tile('m', p[1], p[2]) ~= 2, 'through the wall') end
    same(#V.path('m', 1, 3, 3, 3, { [2] = true }), 0, 'into the wall')
  end
  V.tilemap('m', { image = 'pictures/tiles.png', columns = 5, rows = 5, tileW = 64, perRow = 5, cells = cells })
  same(#V.path('m', 1, 3, 5, 3, { [2] = true }), 9, 'straight')
  assert(#V.path('m', 1, 3, 5, 3, { [2] = true }, true) < 9, 'diagonal is shorter')
  V.tile('m', 3, 3, 1)
  same(#V.path('m', 1, 3, 5, 3, { [2] = true }), 5, 'a door')
  V.tilemap('m')
  local level = V.use('tiled').load('pictures/town.json', 'pictures/')
  same(level.properties.title, 'Двір') assert(level.solid[3] and not level.solid[1]) assert(level:find('start'))
  level:draw()
end
local function easing()
  for name, f in pairs(ease) do
    if name:match('^in') or name:match('^out') or name == 'smooth' or name == 'linear' then near(f(0), 0, .002) near(f(1), 1, .002) end
  end
  local o, said = { x = 0, y = 0 }, 0
  local line = ease.timeline():to(o, 10, { x = 100 }, 'outQuad'):wait(5):call(function() said = said + 1 end)
    :all(ease.timeline():to(o, 4, { y = 8 }), ease.timeline():to(o, 8, { x = 0 }))
  local n = 0
  repeat n = n + 1 assert(n < 100) until line:step()
  near(o.x, 0) near(o.y, 8) same(said, 1) assert(n >= 22 and n <= 26, n)
  local loop = ease.timeline():to(o, 3, { x = 5 }):loop(2)
  n = 0
  repeat n = n + 1 assert(n < 100) until loop:step()
  assert(n >= 6, 'twice')
end
local function coroutines()
  local t, log = tasks.new(), {}
  t:run(function(me, name)
    log[#log + 1] = name
    me:wait(3)
    log[#log + 1] = me:event('tap')
    me:all(function(a) a:wait(2) log[#log + 1] = 'a' end, function(a) a:wait(5) log[#log + 1] = 'b' end)
    log[#log + 1] = 'end'
  end, 'start')
  for i = 1, 6 do t:step() end
  same(table.concat(log, ' '), 'start')
  t:send('tap', 'tapped')
  for i = 1, 12 do t:step() end
  same(table.concat(log, ' '), 'start tapped a b end')
  same(t:step(), 0, 'nothing is left')
end
local function characters()
  local m = V.use('states').new({ idle = { to = { walk = function(c) return c.speed > 0 end } },
    walk = { enter = function(c) c.steps = 0 end, step = function(c) c.steps = c.steps + 1 end, to = { idle = function(c) return c.speed == 0 end } } },
    'idle', { speed = 0 })
  same(m:step(), 'idle') m.context.speed = 2 same(m:step(), 'walk') m:step() same(m.context.steps, 2)
  m.context.speed = 0 same(m:step(), 'idle')

  local a = V.use('animator').new({ image = 'i', w = 10, h = 10, columns = 4, clips = { run = { frames = { 1, 2, 6 }, every = 2, events = { [2] = 'step' } },
    hit = { frames = { 3, 4 }, every = 2, once = true, next = 'run' } } }, 'run')
  a:step() same(a:step(), 'step') same(a:frame(), 2) a:step() a:step()
  local src = a:layer(0, 0, 1, 1).src
  same(src[1], 10) same(src[2], 10)
  a:play('hit') for _ = 1, 4 do a:step() end same(a.clip, 'run')

  local b = V.use('behaviour')
  local c, said = { enemy = false }, {}
  local tree = b.first { b.all { b.check(function(x) return x.enemy end), b.wait(2), b.act(function() said[#said + 1] = 'hit' end) },
    b.act(function() said[#said + 1] = 'rest' end) }
  tree(c) c.enemy = true same(tree(c), 'running') same(tree(c), true)
  same(table.concat(said, ' '), 'rest hit')
  local rare = b.rest(b.act(function() return true end), 50)
  same(rare(c), true) same(rare(c), false)

  local heroes = V.use('abilities')
  local hero, wolf = heroes.new({ health = 100, mana = 15, power = 10 }), heroes.new({ health = 30 })
  hero:learn('fire', { cost = { mana = 10 }, rest = 3, blocked = { 'silence' }, use = function(self, to) to:change('health', -self:get('power')) end })
  hero:affect { name = 'rage', steps = 5, add = { power = 5 }, times = { power = 2 }, stack = 2 }
  same(hero:get('power'), 30) same(hero:use('fire', wolf), true) same(wolf:get('health'), 0)
  local _, why = hero:use('fire', wolf) same(why, 'rest') near(hero:resting('fire'), 1)
  for _ = 1, 3 do hero:step() end
  _, why = hero:use('fire', wolf) same(why, 'cost')
  hero:change('mana', 100) same(hero:get('mana'), 15, 'the limit')
  hero:affect { name = 'silence', steps = 60 } _, why = hero:use('fire', wolf) same(why, 'blocked')
  hero:cure('silence') for _ = 1, 3 do hero:step() end same(hero:get('power'), 10, 'the rage is over')
  hero:affect { name = 'poison', steps = 60, every = 20, tick = function(self) self:change('health', -5) end }
  for _ = 1, 70 do hero:step() end same(hero:get('health'), 85)
end
local function words()
  local w = V.use('typewriter').new('Гей, {b}ти{/b}! {wait=3}{{так}', 1)
  same(w.letters, 14) same(w.text, 'Гей, {b}ти{/b}! {{так}')
  local n = 0
  repeat n = n + 1 assert(n < 99) until w:step()
  assert(n > 13 + 6, 'it pauses')
  V.draw(w:layer(0, 0, 500, 60))
  local t = V.use('i18n').new({ uk = { coins = { '{n} монета', '{n} монети', '{n} монет' }, hi = 'Привіт, {name}!' }, en = { coins = { '{n} coin', '{n} coins' } } }, 'uk')
  for n, text in pairs({ [1] = '1 монета', [3] = '3 монети', [5] = '5 монет', [11] = '11 монет', [22] = '22 монети', [112] = '112 монет' }) do same(t('coins', { n = n }), text) end
  same(t('hi', { name = 'Кай' }), 'Привіт, Кай!') t:use('en') same(t('coins', { n = 1 }), '1 coin') same(t('hi', { name = 'K' }), 'Привіт, K!') same(t('none'), 'none')
end
local function memory()
  local past = rollback.new(3)
  for i = 1, 5 do past:keep({ line = i, bag = { 'sword' } }) end
  same(past.list[2].bag, past.list[3].bag, 'unchanged parts are shared')
  same(past:back().line, 4) same(past:back().line, 3) same(past:back(), nil) same(past:forward().line, 4)
  past:keep({ line = 9, bag = {} }) same(past:forward(), nil) same(past:back().line, 4)
end
local function screens()
  local ui = V.use('layout')
  local p = ui.solve(ui.column { pad = 20, gap = 10, ui.item('title', { h = 60 }), ui.row { gap = 10, ui.item('yes'), ui.item('no', { grow = 3 }) } }, 100, 100, 600, 400)
  same(p.title.w, 560) same(p.title.h, 60) same(p.yes.y, 190) same(p.yes.h, 290) near(p.no.w, 412.5) same(ui.at(p, 125, 200), 'yes') same(ui.at(p, 0, 0), nil)
  local g = ui.solve(ui.grid { columns = 2, gap = 10, ui.item('a'), ui.item('b'), ui.item('c') }, 0, 0, 210, 110)
  same(g.c.y, 60) same(g.b.x, 110) same(ui.next({ 'a', 'b' }, 'b', 'down'), 'a') same(ui.next({ 'a', 'b' }, 'a', 'up'), 'b')

  local scene = V.use('scene').new({ nest = { image = 'pictures/coin.png', w = 20, h = 20 },
    tree = { image = 'pictures/tiles.png', w = 100, h = 200, children = { { of = 'nest', name = 'nest', y = -90 } } }, old = { of = 'tree', alpha = .5 } })
  local tree = scene:add('old', { x = 400, y = 300, scale = 2, angle = 90, z = 10 })
  local x, y, scale, angle, alpha, z = scene:find('nest'):world()
  near(x, 580) near(y, 300) near(scale, 2) near(angle, 90) near(alpha, .5) near(z, 10)
  scene:draw() tree:remove() same(scene:find('nest'), nil)

  local rig = V.use('rig').new({ image = 'art/hero.webp', w = 100, h = 200, columns = 2, rows = 4, bones = { body = { x = 50, y = 200 },
    head = { x = 50, y = 50, parent = 'body', area = { 0, 0, 100, 40 }, soft = 20 } } })
  local rest = rig:points() near(rest[1][1], 0) near(rest[1][2], 0)
  rig.pose.head.x = 10
  local moved = rig:points() near(moved[1][1], 10) near(moved[#moved][1], 100, .001)
  V.draw(rig:layer(100, 100, 1, { z = 5 }))

  local input = V.use('actions').new({ go = { keys = { 'up' }, zone = { 0, 0, 10, 10 } } }, { x = 100, y = 600, r = 80 })
  input:step() same(input:hit('go'), false) same((input:move()), 0)
  local cam = V.use('follow').new({ bounds = { 0, 0, 2000, 1000 } })
  for _ = 1, 200 do cam:step(3000, 3000) end near(cam.x, 720, .5) near(cam.y, 280, .5)
  cam:shake(20) cam:step(3000, 3000) assert(cam.power > 10)
  V.camera(0, 0, 1, 0)
end
local age, seen = 0, {}
local function physics()
  if age == 2 then
    V.gravity(0, 900)
    V.body('floor', { kind = 'static', x = 500, y = 600, w = 1000, h = 40 })
    V.body('zone', { kind = 'static', sensor = true, x = 500, y = 400, w = 200, h = 50 })
    V.body('ball', { shape = 'circle', x = 500, y = 200, w = 40 })
    V.body('far', { kind = 'kinematic', x = 900, y = 100, w = 40, h = 40 })
    V.velocity('far', 60, 0)
    local name, x, y, nx, ny = V.raycast(300, 100, 300, 900)
    same(name, 'floor') near(y, 580, 1) near(ny, -1)
    same(V.raycast(300, 100, 300, 200), '')
    same(table.concat(V.overlap(480, 180, 40, 40), ' '), 'ball')
  end
  for _, c in ipairs(V.contacts()) do seen[c.kind .. ':' .. c.a .. ':' .. c.b] = true end
  if age == 62 then near(V.position('far'), 960, 2) end
  if age == 120 then
    assert(seen['enter:zone:ball'] and seen['exit:zone:ball'], 'the sensor')
    assert(seen['touch:floor:ball'] or seen['touch:ball:floor'], 'the touch')
    local _, y = V.position('ball') near(y, 560, 2)
    V.push('ball', 0, -300) local _, vy = V.velocity('ball') near(vy, -300, 1)
    V.position('ball', 100, 100) near(V.position('ball'), 100)
    V.body('ball') V.body('floor') V.body('zone') V.body('far') same(V.stats().bodies, 0)
  end
end
local function effects()
  if age == 3 then
    V.emitter('dust', { x = 10, y = 20, life = 5, speed = 0, rate = 2, limit = 50 }) V.burst('dust', 10) same(V.stats().particles, 10)
    V.transition { kind = 'iris', frames = 4 } same(V.melting(), true)
    V.volume('music', .5) near(V.volume('music'), .5) V.effect { 'chime', pan = -1, pitch = 2, volume = .3 } V.voice('art/chime.ogg') V.voice()
  end
  if age == 9 then same(V.melting(), false) end
  if age == 20 then near(V.stats().particles, 9, 1) V.emitter('dust') same(V.stats().particles, 0) end
  if age >= 3 and age < 20 then V.draw { 'particles', 'dust', z = 10 } end
  V.ambient(0x404040ff) V.light { x = 5, y = 5, color = 0xff0000ff } V.draw { 'lights' } same(V.stats().lights, 1)
  V.draw { 'rich', '{b}a{/b}{wave}b{/wave}', 0, 0, 100, 30, 0xffffffff, 20, reveal = 1 }
  V.draw { 'image', 'pictures/coin.png', 0, 0, 48, 48, 0xffffffff, 24, src = { 48, 0, 48, 48 }, blend = 'add', order = 3 }
end
local function glass()
  local wide, high, lines = V.measure('Long words go to the next line', 30, 120)
  assert(wide <= 120 and lines > 1, 'the words fit') near(high, lines * 30 * 1.14, lines)
  local one, _, n = V.measure('Long words', 30) same(n, 1) assert(one > 60 and V.measure('Long words', 60) > one * 1.8)
  same(type(V.date()), 'string')
  V.draw { 'glass', '', 40, 40, 300, 120, 0xffffffa8, 20, to = 0xf0f2ff80, edge = 0xffffff9e, shadow = 27, fade = .5 }
  V.draw { 'round', '', 40, 40, 300, 120, 0xffffffa8, 20, to = 0x40408060, blend = 'multiply' }
  V.draw { 'mist', '', 0, 0, 1280, 720, 0xffffffff, 24 }
  V.draw { 'image', 'pictures/coin.png', 0, 0, 48, 48, 0xffffffff, 24, radius = 24 }
end
local parts = { glass, camera, maps, easing, coroutines, characters, words, memory, screens }
function update()
  age = age + 1
  if parts[age] then parts[age]() end
  physics() effects()
  if age == 150 then V.score(1) end
end
