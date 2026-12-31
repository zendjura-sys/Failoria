local ecs = Valkyrie.ecs
local points = 0
function update(dt)
    local hero, gate = ecs.get("runner"), ecs.get("gate")
    local floor = ecs.get("floor").y - hero.h
    if hero.y >= floor - 1 and Valkyrie.input.pressed() then
        ecs.velocity("runner", 0, -750)
        Valkyrie.sound("chime")
    end
    local y = hero.y
    local x = gate.x - (390 + math.min(points * 18, 210)) * dt
    if x < hero.x + hero.w and x + gate.w > hero.x and y + hero.h > gate.y then
        x, points = 1230, 0
    elseif x + gate.w < 0 then
        x, points = 1230, points + 1
    end
    ecs.move("gate", x, gate.y)
    ecs.move("eye", hero.x + 34, y + 12)
    ecs.move("scarf", hero.x - 17, y + 33)
    ecs.move("cap", x - 5, gate.y)
    ecs.move("band", x, gate.y + 17)
    Valkyrie.score(points)
end
