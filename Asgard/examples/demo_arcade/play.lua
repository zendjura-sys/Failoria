local ecs = Asgard.ecs
local vy, points = 0, 0
function update(dt)
    local hero, gate = ecs.get("runner"), ecs.get("gate")
    local floor = ecs.get("floor").y - hero.h
    if hero.y >= floor and Asgard.input.pressed() then vy = -750 end
    vy = vy + 1750 * dt
    local y = math.min(floor, hero.y + vy * dt)
    if y == floor then vy = 0 end
    local x = gate.x - (390 + math.min(points * 18, 210)) * dt
    if x < hero.x + hero.w and x + gate.w > hero.x and y + hero.h > gate.y then
        x, points, y, vy = 1230, 0, floor, 0
    elseif x + gate.w < 0 then
        x, points = 1230, points + 1
    end
    ecs.move("runner", hero.x, y)
    ecs.move("gate", x, gate.y)
    ecs.move("eye", hero.x + 34, y + 12)
    ecs.move("scarf", hero.x - 17, y + 33)
    ecs.move("cap", x - 5, gate.y)
    ecs.move("band", x, gate.y + 17)
    Asgard.score(points)
end
