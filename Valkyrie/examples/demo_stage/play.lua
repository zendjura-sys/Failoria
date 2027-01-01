-- Один показ: що вміє сцена Valkyrie. Дотик або пробіл — далі, пальцем можна рухати.
local ease = Valkyrie.use('ease')
local tasks = Valkyrie.use('tasks').new()
local follow = Valkyrie.use('follow')
local typewriter = Valkyrie.use('typewriter')
local layout = Valkyrie.use('layout')
local draw = Valkyrie.draw
local white, gold = 0xffffffff, 0xffdc95ff
local page, age, pages = 1, 0, {}
local data = {}

-- 1. Глибина, світло, сніг: камера пливе повз шари, що стоять на різній відстані.
pages[1] = {
  title = 'Глибина, світло й частинки',
  enter = function()
    Valkyrie.emitter('snow', { image = 'pictures/spark.png', x = -400, y = -260, w = 2200, h = 200, rate = 2.2, life = { 260, 420 },
      speed = { 1, 2.4 }, angle = { 80, 100 }, size = { 10, 30 }, sway = .7, from = 0xffffffee, to = 0xffffff00, warm = 300, limit = 900 })
    Valkyrie.emitter('fire', { image = 'pictures/spark.png', x = 905, y = 520, w = 30, h = 6, rate = 1.6, life = { 30, 60 }, speed = { .8, 2 },
      angle = { 255, 285 }, size = { 18, 40 }, shrink = .8, from = 0xffb050cc, to = 0xff300000, add = true })
  end,
  step = function()
    Valkyrie.camera(math.sin(age / 90) * 130, -10 + math.sin(age / 130) * 16, 1.06 + math.sin(age / 200) * .04, math.sin(age / 170) * 1.2)
    Valkyrie.ambient(0x4a5688ff)
    Valkyrie.light { x = 920, y = 470, z = 0, radius = 560 + math.sin(age / 5) * 14, color = 0xffb468ff, power = 1.2 }
    draw { 'image', 'art/hall.jpg', -500, -290, 2280, 1282, white, 24, z = 420 }
    draw { 'actor', 'art/marianna.webp', 470, 760, 0, 720, white, 24, z = 120 }
    draw { 'actor', 'art/hero.webp', 760, 790, 0, 760, white, 24, z = 0 }
    draw { 'particles', 'fire', z = -10 }
    draw { 'particles', 'snow', z = -120, order = -1 }
    draw { 'lights', order = -2 }
  end,
}

-- 2. Мапа з редактора Tiled, пошук шляху, монета з кадрів.
pages[2] = {
  title = 'Мапа, пошук шляху, покадрова анімація',
  enter = function()
    data.level = Valkyrie.use('tiled').load('pictures/town.json', 'pictures/')
    data.at, data.way = { 2, 2 }, {}
    data.coin = Valkyrie.use('animator').new({ image = 'pictures/coin.png', w = 48, h = 48, columns = 8,
      clips = { turn = { frames = { 1, 2, 3, 4, 5, 6, 7, 8 }, every = 5 } } }, 'turn')
    data.follow = follow.new({ soft = .08 })
    data.follow:jump(290, 220)
    data.goals, data.goal = { { 5, 4 }, { 8, 8 }, { 2, 8 }, { 5, 6 }, { 2, 2 } }, 0
  end,
  step = function()
    local ground = data.level.ground
    if #data.way == 0 then
      data.goal = data.goal % #data.goals + 1
      data.way = Valkyrie.path(ground, data.at[1], data.at[2], data.goals[data.goal][1], data.goals[data.goal][2], data.level.solid)
      data.step = 0
    end
    if #data.way > 0 then
      data.step = data.step + 1
      if data.step % 14 == 0 then data.at = table.remove(data.way, 1) end
    end
    local x, y = Valkyrie.cell(ground, data.at[1], data.at[2])
    data.x, data.y = data.x and data.x + (x - data.x) * .16 or x, data.y and data.y + (y - data.y) * .16 or y
    data.follow:step(data.x, data.y, 1.9)
    draw { 'image', 'art/sky.jpg|blur', 0, 0, 1280, 720, 0x8090b0ff, 24, order = -2000000 }
    data.level:draw(0, 0, 0)
    for _, p in ipairs(data.way) do
      local px, py = Valkyrie.cell(ground, p[1], p[2])
      draw { 'image', 'pictures/spark.png', px - 8, py - 8, 16, 16, 0xffe9a8ff, 24, z = 0 }
    end
    data.coin:step()
    local layer = data.coin:layer(data.x - 14, data.y - 30 + math.sin(age / 12) * 3, 28, 28)
    layer.z = 0
    draw(layer)
  end,
}

-- 3. Фізика: стос, кулі, промінь і датчик.
pages[3] = {
  title = 'Фізика: тіла, датчик, промінь',
  enter = function()
    Valkyrie.camera(0, 0, 1, 0)
    Valkyrie.gravity(0, 900)
    Valkyrie.body('floor', { kind = 'static', x = 640, y = 640, w = 1100, h = 40 })
    Valkyrie.body('goal', { kind = 'static', sensor = true, x = 1000, y = 560, w = 180, h = 120 })
    data.boxes = {}
    for i = 1, 12 do
      local name = 'box' .. i
      data.boxes[i] = name
      Valkyrie.body(name, { x = 560 + (i - 1) % 4 * 58, y = 590 - (i - 1) // 4 * 56, w = 54, h = 54 })
    end
    Valkyrie.body('ball', { shape = 'circle', x = 180, y = 300, w = 70, bounce = .5, density = 4 })
    Valkyrie.push('ball', 900, -160)
    data.inside = 0
  end,
  leave = function() for _, n in ipairs({ 'floor', 'goal', 'ball', table.unpack(data.boxes) }) do Valkyrie.body(n) end end,
  step = function()
    for _, c in ipairs(Valkyrie.contacts()) do
      if c.kind == 'enter' and c.a == 'goal' then data.inside = data.inside + 1 Valkyrie.effect { 'chime', volume = .5, pitch = 1.4, pan = .5 } end
    end
    draw { 'image', 'art/sky.jpg|blur', 0, 0, 1280, 720, 0xa0a8c0ff, 24 }
    draw { 'box', '', 90, 620, 1100, 40, 0x33415eff, 24 }
    draw { 'box', '', 910, 500, 180, 120, 0x58c08a40, 24 }
    draw { 'line', '', 910, 500, 180, 120, 0x58c08aff, 24 }
    for i, n in ipairs(data.boxes) do
      local x, y, a = Valkyrie.position(n)
      draw { 'image', 'pictures/tiles.png', x - 27, y - 27, 54, 54, i % 2 == 0 and white or 0xffd9a0ff, 24, angle = a, src = { 212, 20, 24, 24 } }
    end
    local x, y, a = Valkyrie.position('ball')
    draw { 'image', 'pictures/coin.png', x - 35, y - 35, 70, 70, white, 24, src = { 0, 0, 48, 48 }, angle = a }
    local _, hx, hy = Valkyrie.raycast(640, 150, 640, 700)
    draw { 'box', '', 639, 150, 2, hy - 150, 0xff6080ff, 24 }
    draw { 'image', 'pictures/spark.png', hx - 16, hy - 16, 32, 32, 0xff6080ff, 24, blend = 'add' }
    draw { 'text', 'У ворота влетіло: ' .. data.inside, 90, 90, 1100, 40, gold, 28 }
  end,
}

-- 4. Малюнок, що дихає, і живий текст.
pages[4] = {
  title = 'Жива картинка й розмова',
  enter = function()
    Valkyrie.camera(0, 0, 1, 0)
    data.rig = Valkyrie.use('rig').new({ image = 'art/marianna.webp', w = 460, h = 720, columns = 10, rows = 16, bones = {
      body = { x = 230, y = 720 }, chest = { x = 230, y = 430, parent = 'body', area = { 90, 180, 280, 220 }, soft = 130 },
      head = { x = 230, y = 190, parent = 'chest', area = { 140, 0, 180, 150 }, soft = 90 } } })
    data.line = typewriter.new('Привіт! {wait=20}Я {b}дихаю{/b}, {i}киваю{/i} і кажу {color=ffdc95}золоті{/color} слова… {wait=20}{wave}А ще вмію хвилею!{/wave}', .8)
  end,
  step = function()
    local pose = data.rig.pose
    pose.chest.scaleY = 1 + math.sin(age / 28) * .012
    pose.chest.scaleX = 1 + math.sin(age / 28) * .006
    pose.head.angle = math.sin(age / 47) * 2.6
    pose.body.angle = math.sin(age / 90) * .7
    draw { 'image', 'art/hall.jpg|blur', 0, 0, 1280, 720, 0xb8c0e0ff, 24 }
    draw(data.rig:layer(100, 20))
    data.line:step()
    draw { 'box', '', 560, 420, 640, 190, 0x10152ee6, 24 }
    draw { 'text', 'Маріанна', 590, 432, 580, 40, gold, 30 }
    draw(data.line:layer(590, 480, 580, 120, white, 28))
  end,
}

-- 5. Переходи між сценами: усі десять по черзі.
local kinds = { 'dissolve', 'wipe', 'iris', 'blinds', 'clock', 'noise', 'push', 'zoom', 'fade', 'pixels' }
pages[5] = {
  title = 'Переходи',
  enter = function() data.kind, data.day = 0, true Valkyrie.camera(0, 0, 1, 0) end,
  step = function()
    if age % 90 == 30 then
      data.kind = data.kind % #kinds + 1
      data.day = not data.day
      Valkyrie.transition { kind = kinds[data.kind], frames = 50, angle = 20 }
    end
    draw { 'image', data.day and 'art/hall.jpg' or 'art/sky.jpg', 0, 0, 1280, 720, white, 24 }
    draw { 'box', '', 440, 560, 400, 60, 0x10152ecc, 24 }
    draw { 'text', kinds[data.kind] or '—', 440, 560, 400, 60, gold, 32 }
  end,
}

local function open(next)
  if pages[page].leave and age > 0 then pages[page].leave() end
  Valkyrie.emitter('snow') Valkyrie.emitter('fire')
  page, age = next, 0
  Valkyrie.ambient(0xffffffff)
  pages[page].enter()
  tasks:clear()
  data.label = { x = -700 }
  tasks:run(function(t)
    local move = ease.timeline():to(data.label, 40, { x = 40 }, 'outBack')
    t:till(function() return move:step() end)
  end)
end
open(1)

local menu = layout.row { gap = 8, pad = 6 }
for i = 1, #pages do menu[i] = layout.item('p' .. i, { w = 44 }) end
local places = layout.solve(menu, 980, 650, 290, 60)

function update()
  local touch, pressed, choice, x, y, _, key = Valkyrie.event()
  local name = touch and layout.at(places, x, y)
  local wanted = name and tonumber(name:sub(2)) or pages[choice] and choice or (pressed or touch) and page % #pages + 1
  if wanted then
    if Valkyrie.transition then Valkyrie.transition { kind = 'wipe', frames = 24, soft = .4 } end
    open(wanted)
  end
  if key == 'back' then Valkyrie.mode('quit', false) end
  age = age + 1
  pages[page].step()
  tasks:step()
  draw { 'box', '', data.label.x - 20, 30, 620, 52, 0x10152ecc, 24 }
  draw { 'textLeft', pages[page].title, data.label.x, 30, 580, 52, gold, 28 }
  for i = 1, #pages do
    local p = places['p' .. i]
    draw { 'box', '', p.x, p.y, p.w, p.h, i == page and 0xffdc95ff or 0x202846d0, 24 }
    draw { 'text', tostring(i), p.x, p.y, p.w, p.h, i == page and 0x10152eff or white, 24 }
  end
end
