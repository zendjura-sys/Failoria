"""G50.5 story, battle, skill, equipment, reward, trust and defeat-retry parity checks."""
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

here = Path(__file__).resolve().parent
src = here.parent / "build-failoria"
binary = Path(sys.argv[1]).resolve()

PARITY_LUA = r"""
local tick = update
local rest = coroutine.yield -- Every frame has its own budget of instructions.
local check = coroutine.wrap(function()
 -- 1. Defeat & retry + bag restore for ALL 12 battles (including save/load during rewind)
 local battles = {
  {'Fight', {}, 'battle_rewind'},
  {'Duel', {'toru angry'}, 'mountain_rewind'},
  {'rats', {'toru angry', 'kaede angry'}, 'again_dungeon'},
  {'elite', {}, 'again_elite'},
  {'kraken', {'toru angry', 'urara angry'}, 'again_kraken'},
  {'golems', {'marianna angry', 'toru calm'}, 'again_golems'},
  {'queen', {'toru angry', 'kaede angry'}, 'again_queen'},
  {'riders', {'toru angry', 'kaede angry'}, 'again_riders'},
  {'bio_golem', {'toru angry', 'kaede angry'}, 'again_bio'},
  {'general', {'toru rage', 'kaede angry'}, 'again_general'},
  {'alligator', {'toru calm', 'kaede angry'}, 'again_jaws'},
  {'gargoyle', {'toru angry', 'kaede angry'}, 'again_gargoyle'},
  {'rois', {'toru angry', 'kaede angry'}, 'again_rois'},
 }
 for idx, spec in ipairs(battles) do
  local battlePc
  for pc, op in ipairs(P) do
   if op[1] == 'battle' and op[2] == spec[1] then battlePc = pc; break end
  end
  assert(battlePc, 'Missing battle op ' .. spec[1])
  start()
  S.skills = {'chef'}; S.awakened = {}; S.worn = {}; S.trust = {}; S.rozuke = false
  S.bag = {potion = 2, sword = 1}
  S.pc = battlePc
  step()
  assert(S.screen == 'battle' and S.fight.key == spec[1], 'Did not enter ' .. spec[1])
  local origHp = S.fight.pack[1][2]
  -- Drink one potion (+60 with chef -> 70, minus 30 enemy leap -> 40), then force lethal hit
  S.health = 10
  move('potion')
  assert(S.bag.potion == 1 and S.health == 40, 'Chef potion heal mismatch: ' .. S.health)
  S.health = 5
  S.fight.intent = 'leap'
  S.fight.open = {}
  local ended = move('strike')
  assert(ended and S.fight == nil and S.health == 100, 'Expected defeat transition on ' .. spec[1])
  assert(S.bag.potion == 2, 'Bag not restored after defeat on ' .. spec[1])
  step()
  assert(S.screen == 'say', 'Expected rewind scene dialogue for ' .. spec[1])
  -- Verify saving during rewind scene preserves battle retry across reload
  if idx == 1 then
   local snap = snapshot()
   assert(A.store(7, snap))
   local loaded = readSave(7)
   assert(loaded and #loaded.stack == 1, 'Failed to reload save during battle rewind')
   S = loaded
  end
  local guard = 0
  while S.screen ~= 'battle' do
   guard = guard + 1
   assert(guard < 40, 'Defeat rewind did not restart battle ' .. spec[1])
   proceed()
  end
  assert(S.fight.key == spec[1] and S.fight.turn == 0 and S.fight.pack[1][2] == origHp,
   'Rewind did not cleanly restart ' .. spec[1])
  assert(S.bag.potion == 2, 'Bag lost after rewind restart on ' .. spec[1])
 end

 -- 2. Passive skills order: magnet -> luck -> truck, rozuke before truck, dragon, oath, beloved(90)
 start()
 S.skills = {'truck', 'luck', 'magnet'}; S.awakened = {}; S.trust = {}; S.rozuke = false
 beginFight({'battle', 'Fight', {}, 'battle_rewind'})
 S.health = 10
 move('dodge') -- leap + magnet triggers BEFORE dodge/crash
 assert(S.health == 10 and S.fight.used.magnet and not S.fight.open[2], 'magnet priority mismatch')
 S.fight.intent = 'bite'
 move('dodge') -- bite + luck triggers (-15 to attacker)
 local att = S.fight.attacker
 assert(S.health == 10 and S.fight.used.luck, 'luck trigger mismatch')
 S.fight.intent = 'leap'; S.fight.attacker = 2; S.fight.target = 2; S.fight.pack[2][2] = 40; S.fight.open = {}
 S.health = 10
 move('strike') -- lethal hit -> truck cancels and deals 40
 assert(S.health == 10 and S.fight.used.truck and S.fight.pack[2][2] == 0, 'truck lethal counter mismatch')

 -- rozuke triggers before truck
 start()
 S.skills = {'truck'}; S.rozuke = true
 beginFight({'battle', 'rats', {}, 'again_dungeon'})
 S.health = 5
 move('dodge')
 S.fight.intent = 'bite'; S.fight.open = {}
 S.health = 5
 move('strike')
 assert(S.health == 5 and S.fight.used.rozuke and not S.fight.used.truck, 'rozuke should trigger before truck')

 -- dragon damage reduction (30 * 6 // 10 = 18 -> 82 HP)
 start()
 S.skills = {'dragon'}; S.awakened = {}; S.trust = {}
 beginFight({'battle', 'Fight', {}, 'battle_rewind'})
 S.fight.pack[2][2] = 100
 move('strike')
 assert(S.health == 82, 'dragon dmg reduction mismatch: ' .. S.health)

 -- oath: halves damage (30 // 2 = 15 -> 85 HP) and burns all alive foes for 10 on even turn without consuming open
 start()
 S.skills = {}; S.awakened = {'oath'}; S.trust = {}
 beginFight({'battle', 'Fight', {}, 'battle_rewind'})
 move('tea') -- turn 0 even -> oath burns all 3 for 10, leap 30 // 2 = 15 -> health 85
 assert(S.health == 85 and S.fight.pack[1][2] == 30 and S.fight.pack[2][2] == 30 and S.fight.pack[3][2] == 30,
  'oath turn 0 mismatch')

 -- beloved(90) reduces damage by 10% (30 * 9 // 10 = 27 -> 73 HP)
 start()
 S.skills = {}; S.awakened = {}; S.trust = {marianna = 90}
 beginFight({'battle', 'Fight', {}, 'battle_rewind'})
 S.fight.pack[2][2] = 100
 move('strike')
 assert(S.health == 73, 'beloved(90) dmg reduction mismatch: ' .. S.health)

 -- Manual target preservation in multi-enemy fight
 start()
 S.skills = {}
 beginFight({'battle', 'Fight', {}, 'battle_rewind'})
 S.fight.target = 1; S.fight.pack[1][2] = 40; S.fight.open = {}
 move('strike')
 assert(S.fight.target == 1, 'Manual target was overwritten')

 -- 3. Boss Duel mechanics (interrupt, rest, joint strike, alternation, no infinite stun-lock, amulet, sync)
 start()
 S.skills = {'blade'}; S.awakened = {}; S.worn = {}; S.trust = {}
 beginFight({'battle', 'Duel', {'toru calm'}, 'mountain_rewind'})
 move('blade')
 assert(S.fight.open[1] and S.fight.pack[1][2] == 136 and S.fight.wait.blade == 3 and S.health == 100 and S.fight.intent == 'rest',
  'Duel blade interrupt mismatch')
 move('strike')
 assert(S.fight.pack[1][2] <= 78 and S.health == 100 and S.fight.intent == 'bite',
  'Duel stunned joint strike / bite alternation mismatch: intent=' .. S.fight.intent .. ' hp=' .. S.fight.pack[1][2])
 move('strike')
 assert(S.health == 86 and S.fight.intent == 'leap', 'Duel bite dmg / leap alternation mismatch')
 move('strike')
 assert(S.health == 56, 'Duel leap dmg mismatch')

 -- Boss rest turn with non-slash (tea/dodge) must clear open[1] (no infinite stun-lock!)
 start()
 S.skills = {'blade', 'tea'}; S.worn = {}
 beginFight({'battle', 'Duel', {'toru calm'}, 'mountain_rewind'})
 move('blade')
 assert(S.fight.intent == 'rest' and S.fight.open[1])
 move('tea')
 assert(not S.fight.open[1] and S.fight.intent == 'bite', 'Boss rest stun-lock regression!')

 -- Amulet cooldown reduction & sync flat +10 on boss
 start()
 S.skills = {'blade', 'sync'}; S.worn = {amulet = true}
 beginFight({'battle', 'Duel', {'toru calm'}, 'mountain_rewind'})
 move('blade')
 assert(S.fight.wait.blade == 2 and S.fight.pack[1][2] == 126, 'Amulet/sync mismatch')

 -- 4. Paired attack (mate) uses TEAM_KEYS (mirel -> mia) and highest trust >= 46
 start()
 S.skills = {}; S.trust = {mia = 50}
 beginFight({'battle', 'queen', {'mirel angry'}, 'again_queen'})
 S.fight.turn = 2; S.fight.intent = 'bite'
 move('strike')
 assert(S.fight.pack[1][2] <= 330 - 14 - 15, 'TEAM_KEYS mate paired strike failed: ' .. S.fight.pack[1][2])

 -- 5. Trust, magnet age rule (Kaede excluded), beloved() interpolation in UA/RU/EN
 start()
 S.skills = {'magnet'}; S.trust = {}
 bond('kaede', 5); bond('mia', 5)
 assert(S.trust.kaede == 5 and S.trust.mia == 15, 'magnet age rule mismatch')
 S.skills = {}; S.trust = {marianna = 88, kaede = 100, urara = 80}
 bond('marianna', 20)
 assert(S.trust.marianna == 100, 'trust cap 100 failed')
 options.lang = 1
 local lineUk = text('Думає про тебе: [__(FRIENDS[beloved()[0]])].¦Думает о тебе: [__(FRIENDS[beloved()[0]])].¦Thinking of you: [__(FRIENDS[beloved()[0]])].')
 assert(lineUk == 'Думає про тебе: Маріанна.', 'beloved UA interp failed: ' .. lineUk)
 options.lang = 3
 local lineEn = text('Думає про тебе: [__(FRIENDS[beloved()[0]])].¦Думает о тебе: [__(FRIENDS[beloved()[0]])].¦Thinking of you: [__(FRIENDS[beloved()[0]])].')
 assert(lineEn == 'Thinking of you: Marianna.', 'beloved EN interp failed: ' .. lineEn)

 -- 6. Quests, rewards, bag ITEMS guard, skill_select 1..6, loadout(), dragon taming cap
 start()
 S.skills = {'double', 'charm'}; S.awakened = {}; S.xp = 0; S.coins = 0; S.bag = {}
 finish(3)
 assert(S.xp == 110 and S.coins == 104 and S.bag.pass == 1, 'finish(3) double+charm mismatch')
 S.coins = 0
 finish(5) -- 30,000,000 fixed plot reward must NOT get charm +30%
 assert(S.coins == 30000000, 'Fixed million reward modified by charm: ' .. S.coins)
 give('bag', 1)
 assert(S.bag.bag == nil, 'Non-item bag leaked into S.bag')
 S.skills = {}
 assert(test('loadout() == "none"'), 'Empty loadout mismatch')
 for i = 1, 30 do rest()
  deal()
  assert(#S.offer == 12 and not index(S.offer, 'oath'), 'deal() invalid hand')
 end

 -- 7. Skill select allows confirming with 1 skill; sys_menu requires sword equipped; chase_goblin runs grab without dash
 start()
 S.pc = labels.start
 while S.screen ~= 'skill_select' do
  if S.screen == 'menu' then action('choice1')
  elseif S.screen == 'name' then S.edit = 'Олена'; action('next')
  else action('next') end
 end
 action('pick1')
 assert(#S.skills == 1)
 action('confirm')
 assert(S.screen ~= 'skill_select', 'skill_select blocked confirming 1 skill')

 while S.screen ~= 'sys_menu' do
  if S.screen == 'search' then action('find:' .. ({'bag', 'sword', 'ring'})[#S.found + 1])
  else action('next') end
 end
 assert(S.bag.bag == nil and S.bag.sword == 1 and S.bag.ring == 1, 'search bag contents mismatch')
 action('leave')
 assert(S.screen == 'sys_menu' and not S.worn.sword, 'sys_menu lesson allowed leaving without sword')
 action('item:sword'); action('item:sword')
 assert(S.worn.sword == true, 'double-tap sword did not equip')
 action('leave')
 assert(S.screen ~= 'sys_menu', 'sys_menu did not leave after equipping sword')

 -- chase_goblin without dash enters track 4 grab stage
 start()
 S.skills = {'blade'}; S.pc = labels.road
 while S.screen ~= 'chase_goblin' do
  if S.screen == 'menu' then action('choice1') else action('next') end
 end
 for stepIdx = 1, 3 do action(D.TRACKS[stepIdx][2] == 0 and 'left' or 'right') end
 assert(S.screen == 'chase_goblin' and S.track == 4, 'chase_goblin skipped grab phase without dash')
 render()
 S.marker = 0.5
 action('catch')
 assert(S.screen ~= 'chase_goblin', 'chase_goblin did not proceed after catch')

 -- grab without tries in formula ignores stale S.tries
 start()
 S.tries = 2
 for pc, op in ipairs(P) do
  if op[1] == 'grab' and not op[5]:find('tries') then S.current = pc; S.screen = 'grab'; break end
 end
 render()
 assert(math.abs(S.width - 0.12) < 0.001, 'Stale S.tries leaked into literal grab width: ' .. tostring(S.width))

 -- 8. Ranks: what the goddess deals, wonders of the story, effects of the ordinary skills
 local dealt,hands={},2000
 for i = 1, hands do
  if i % 2 == 0 then rest() end
  start();deal()
  local best,seenKey=0,{}
  for _, key in ipairs(S.offer) do
   assert(key ~= 'oath' and not seenKey[key], 'repeated card');seenKey[key]=true
   dealt[D.SKILLS[key][1]] = (dealt[D.SKILLS[key][1]] or 0) + 1;best=math.max(best, rankOf(key))
  end
  assert(best >= 7, 'no S or better in the hand')
 end
 assert(dealt.ex/hands < .5 and dealt.ex/hands > .12 and dealt.sss/hands < .9, 'rare ranks come too often: '..dealt.ex/hands..' '..dealt.sss/hands)
 assert(dealt.c > dealt.s and dealt.s > dealt.ss and dealt.ss > dealt.sss and dealt.sss > dealt.ex, 'order of ranks')
 local kept = 0
 for i = 1, 4000 do if i % 10 == 0 then rest() end;start();awaken('blade');if S.got == 'blade' then kept = kept + 1 else assert(rankOf(S.got) <= 8 and S.spark == 15) end end
 assert(math.abs(kept/4000 - .25) < .04, 'EX wonder chance '..kept/4000)
 start();awaken('spirit');assert(S.got == 'spirit')
 start();S.spark = 75;awaken('truck');assert(S.got == 'truck' and S.spark == 0, 'a miss must raise the next chance')
 start();S.skills = {'muse','grin'};bond('toru',5);bond('mia',5);assert(S.trust.toru == 8 and S.trust.mia == 7)
 start();S.skills = {'sacks','ledger','tutor'};S.coins = 0;S.xp = 0;S.bag = {};finish(3)
 assert(S.xp == 66 and S.coins == 100, 'coins and xp bonus: '..S.xp..' '..S.coins)
 start();S.skills = {'herbs','sniff'};S.bag = {potion=1};S.health = 10;drink();assert(S.health == 75)
 start();S.skills = {'mirror','phoenix'};S.health = 100
 beginFight({'battle', 'Fight', {}, 'battle_rewind'});S.health = 50;S.fight.intent = 'bite';move('dodge');assert(S.health == 55, 'mirror and phoenix')
 start();S.skills = {'stance'};beginFight({'battle', 'Fight', {}, 'battle_rewind'});move('strike');assert(S.health == 74, 'stance')

 -- Every battle can be won with nothing but the simplest skills.
 local odds = {}
 for _, spec in ipairs(battles) do
  local won, tries = 0, 400
  for i = 1, tries do
   if i % 4 == 0 then rest() end
   start();S.skills = {'campfire','sacks','whistle','socks','knot','grin'};S.bag = {potion=1};S.worn={sword=true}
   beginFight({'battle', spec[1], spec[2], spec[3]})
   for turn = 1, 200 do
    local b = S.fight
    local act = S.health < 40 and (S.bag.potion or 0) > 0 and 'potion' or not b.open[b.attacker] and b.intent == 'leap' and 'dodge' or 'strike'
    local pc = S.pc
    if move(act) then if S.pc == pc and #S.stack == 0 then won = won + 1 end;break end
   end
  end
  odds[#odds+1] = spec[1]..'='..math.floor(won/tries*100)
  assert(won/tries > .5, 'too hard without rare skills: '..spec[1]..' '..won/tries)
 end

 -- 9. Romance: nobody is shut out without the magnet, and nobody under age is in it.
 assert(not index(D.LOVES, 'kaede') and not index(D.LOVES, 'toru') and #D.ROMANCE.kaede[3] == 0 and #D.ROMANCE.toru[3] == 0)
 start();assert(test('date_mia == ""') and not test('near("mia", 46) and date_mia and not heart_mia'))
 S.trust.mia = 46;S.date_mia = 'one';assert(test('near("mia", 46) and date_mia and not heart_mia'))
 for _, who in ipairs(D.LOVES) do if not ({alusha=true, linn=true})[who] then -- These two come after the ball: chapters 11 and 14.
  start();S.hero = 'Марко';S.trust[who] = 46;S['date_'..who] = 'two';S.hud_on = true
  S.stack = {1};S.pc = labels.last_dance;step()
  local guard = 0
  while not S['heart_'..who] do
   guard = guard + 1;assert(guard < 60, 'no confession: '..who)
   if S.screen == 'menu' then assert(#S.options == 2, who..' '..#S.options);action('choice1') else S.start = -100000;action('next') end
  end
  assert(S.trust[who] >= 71 and beloved() and S.sweetheart == who, who)
  rest();action('people');render();action('bookTab:skills');render();action('close')
 end end
 start();S.hero = 'Марко';S.trust.alusha = 46;S.hud_on = true;S.stack = {1};S.pc = labels.alusha_evening;step()
 for i = 1, 60 do if S.heart_alusha then break end;if S.screen == 'menu' then action('choice1') else S.start = -100000;action('next') end end
 assert(S.heart_alusha and beloved(), 'no dance with alusha')
 start();S.hero = 'Марко';S.trust.linn = 46;S.hud_on = true;S.stack = {1};S.pc = labels.lake_sunset;step()
 for i = 1, 60 do if S.heart_linn then break end;if S.screen == 'menu' then action('choice1') else S.start = -100000;action('next') end end
 assert(S.heart_linn and beloved(), 'no sunset with linn')
 A.mode('balance-ok '..table.concat(odds,' '), false)
 while true do rest() end
end)
function update(dt) check() end
"""

with tempfile.TemporaryDirectory(dir=src.parent / "build") as temp:
    project = Path(temp) / "game"
    shutil.copytree(src, project)
    game = (src / "game.lua").read_text(encoding="utf8")
    (project / "game.lua").write_text(game + "\n" + PARITY_LUA, encoding="utf8")
    out = subprocess.run(
        [binary, "--headless", project, "--frames", "6000"],
        capture_output=True,
        text=True,
        encoding="utf8",
    )
    if out.returncode:
        raise RuntimeError(out.stderr[-1000:] or out.stdout[-1000:])
    status = json.loads(out.stdout)["status"]
    assert status.startswith("balance-ok"), status
    print("Battles won in a hundred with six F-E skills:", status[11:])
    print("OK: G50.5 parity (12 battles defeat/retry, boss rest/alternation, passives, TEAM_KEYS, beloved, rewards, bag, skill_select, lesson, goblin grab, ranks, wonders, ordinary skills win, confessions)")
