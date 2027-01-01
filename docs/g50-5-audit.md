# G50.5 · Аудит сюжету, розгалужень і балансу (Ren’Py vs Valkyrie)

Порівняння еталонної реалізації (`novel/game/system.rpy`, `novel/game/story_*.rpy`, `novel/story/0[1-7]*.txt`, `novel/game/testcases.rpy`) із нативним рантаймом Valkyrie (`Valkyrie/failoria/{compile.py,state.lua,battle.lua,play.lua,screens.lua,saves.lua}`).

Перевірено також 100% структурну тотожність логічних інструкцій між `novel/story/0[134567]*.txt` та `novel/game/story_*.rpy` (97 / 145 / 101 / 93 / 87 / 117 керівних рядків відповідно — розходжень немає).

---

## 1. Таблиця розгалужень і контрольних станів (Пролог + Розділи 1–5)

| Етап | Ключові мітки (`label`) | Завдання (`QUESTS`) | Розгалуження, перевірки й міні-ігри | Пробудження навичок (`awaken`) | Контрольний стан на `chapter_card` |
|---|---|---|---|---|---|
| **Пролог** (`01-prologue.txt`) | `start`, `ask_name`, `meadow`, `fangs`, `battle_rewind`, `road`, `livio`, `tame_dragon`, `prologue_end` | `0` → `1` → `2` → `3` (бічне ×2) → `4` | Ім’я героя (`hero`), 12→1..6 навичок (`skill_select`), пошук 3 речей (`search`), урок спорядження меча (`sys_menu` з `lesson=True`), огляд (`inspect`), вибір `straw`, бій `Fight`, погоня `chase_goblin` (3 розвилки + перехоплення `grab` без `dash`), `goblin_way` (`talk`/`knock`/`bucket`), перевірки `storage`/`detector`/`language`/`charm`/`chef`/`tea`/`hidden`/`loadout()`, конфлікт Систем (`conflict`), перша спроба приручити дракона (`chance = taming()`, `dragon_spark` або `oath`). | `flurry`, `language`, `dash`, `tea`, `hidden`, `dragon`, `oath` | `hero != ""`, `level >= 4`, `sword` у `worn`, `ring` віддано (`drop`), `pass` і `map` у сумці, `oath` або `dragon_spark` за результатом `tame_dragon`. |
| **Розділ 1** (`03-chapter1.txt`) | `chapter_one`, `mountain_rewind`, `lair`, `last_blow`, `second_hand`, `pharmacy`, `breakfast`, `market`, `evening`, `smithy`, `luntatta`, `errands`, `meanwhile`, `chapter_one_end` | `5` → `6` → `7` → `8` (бічне ×2) | Реакція на `goblin_way`, вибір `flank`, бій-бос `Duel` (`["toru angry"]`), друга спроба приручення (`min(95, taming() + 15)`), міні-гра стейка `grab(1.5, 0.12)` → `perfect`, витрати `pay(200/300/1200/5000/400)`, `amulet` (`wear("amulet")`), `alien_note` (скарбнички), `straw`, підпрограма `errands` (`goblin_way`, `language`). | `dragon`, `sync`, `storage`, `oath`, `chef`, `charm`, `detector`, `luck`, `double` | `quest == 8`, `scale`, `fan`, `card` у сумці, `meat` використано (`drop`), `coins > 25 000 000` (30 млн фіксовано без ×1.3 `charm`), перші записи `trust` (`toru`, `flamira`, `kaede`, `mia`). |
| **Розділ 2** (`04-chapter2.txt`) | `chapter_two`, `again_dungeon`, `big_tail`, `deeper`, `night_talk`, `darkness`, `again_elite`, `core_hall`, `who_ate_it` | `9` (×2) → `10` → `11` (×2) → `12` (×2) | Бій `rats` (`["toru angry", "kaede angry"]`), `modest`, `alien_note` ×2 (прихована навичка + хвіст), кравчиня (`pay(9000/18000)`, `travel = True`), варіння супу (`soup = "me"/"toru"`, `grab` солі з `tries < 2`), вечір `night_talk` (пункт Фламіри за `owns("oath")`), темрява без `spirit`, соло-бій `elite`, фінальний `grab` трьох долонь (`tries < 2`), `wear("mask_ring")`. | `hidden`, `charm`, `chef`, `spirit`, `flurry` | `quest == 12`, `mask_ring` у `worn` і сумці, `elixir` у сумці, `travel == True`. |
| **Розділ 3** (`05-chapter3.txt`) | `chapter_three`, `mattress`, `collapse`, `bomber_hall`, `again_kraken`, `feast`, `evening_guests` | `13` → `14` → `15` (×2) → `16` | Назва загону (`party`, до 16 символів), перехоплення розбійника `grab` з `tries < 2` і бонусом `owns("dash")`, `pay(20000/300)`, бій-бос `kraken` (`["toru angry", "urara angry"]`), міні-гра гірлянди `grab(1.5, 0.14)` → `garland`, вечір `evening_guests` (особисті сцени при `near(..., 46)` для Маріанни, Урари, Фламіри; також Тору й Елія). | `dash`, `magnet`, `charm`, `sync`, `blade`, `language`, `shield` | `quest == 16`, `candy` у сумці, `+500 000` монет (з `charm` — `650 000`), оновлено довіру `marianna` / `urara`. |
| **Розділ 4** (`06-chapter4.txt`) | `chapter_four`, `mushrooms`, `lessons`, `again_golems`, `sale`, `quiet_night` | `17` → `18` (×2) → `19` (×2) → `20` | `trousers = True/False`, `alien_note` (скарбничка досвіду), `take("elixir")`, бій `golems` (`["marianna angry", "toru calm"]`), ім’я фамільяра `panta_name`, вечір `quiet_night` (`near("toru")`, `near("elia")`, сцени Маріанни/Урари/Фламіри), `grab` утікача в піні (`tries < 2`). | `detector`, `tea`, `dragon`, `double`, `language`, `luck` | `quest == 20`, `letter`, `antidote`, `shampoo`, `cloak`, `egg`, `whitegold` у сумці, `+500 000 000` монет (фіксовано без ×1.3 `charm`). |
| **Розділ 5** (`07-chapter5.txt`) | `chapter_five`, `eye_fails`, `purple_soup`, `capital`, `capital_evening`, `ants`, `again_queen`, `throne_room` | `21` → `22` → `23` → `24` (×2) | `promise`, вилуплення Розуке (`rozuke = True`, `drop("egg")`, `wear("seal")`), `alien_note` (Око Зваблення), суп і `grab` зарядного бика (`tries < 2`), вечір `capital_evening` (освідчення при `near(..., 71)` для Маріанни, Урари, Мії, Фламіри, Елії; дружба з Тору; `promise`), фінальний бій-бос `queen` (`["toru angry", "kaede angry"]`), нагородження (`wear("medal")`), репліка `[__(FRIENDS[beloved()[0]])]` при `beloved()`, міні-Елія та епілог Долі, підсумок `Кінець першої дії`. | `tea`, `chef`, `truck`, `detector`, `charm`, `flurry`, `sync` | `quest == 24`, `rozuke == True`, `egg` прибрано, `seal` і `medal` у `worn`, `contract` і `medal` у сумці, `+700 000 000` монет, `beloved()` коректно підставляє ім’я найближчої супутниці. |

---

## 2. Звірка семи боїв, поразок і повторних спроб

| # | Ключ бою | Тип | Вороги та HP | Соратники (`team`) | Мітка перемотки (`rewind`) | Стан після аудиту |
|---|---|---|---|---|---|---|
| 1 | `Fight` | Зграя (`Fight`) | `dog` 40 / 40 / 40 | `[]` | `battle_rewind` | Поразка, відновлення сумки, перезапуск і пасиви перевірені тестом |
| 2 | `Duel` | Бос (`Duel`) | `dragon` 170 | `["toru angry"]` | `mountain_rewind` | Збиття вдиху, `rest`, чергування `leap`/`bite`, `sync` +30/+10, перезапуск перевірені |
| 3 | `rats` | Зграя (`Brawl`) | `rat` 40 / 45 / 40 | `["toru angry", "kaede angry"]` | `again_dungeon` | Перезапуск, парний удар, `rozuke` перевірені |
| 4 | `elite` | Зграя (`Brawl`) | `skeleton` 60 / `minotaur` 95 / `skeleton` 60 | `[]` | `again_elite` | Соло-бій, перезапуск і відновлення зілля перевірені |
| 5 | `kraken` | Бос (`Boss`) | `kraken` 240 | `["toru angry", "urara angry"]` | `again_kraken` | Бос-цикл `rest`/`bite`/`leap` і перезапуск перевірені |
| 6 | `golems` | Зграя (`Brawl`) | `golem` 80 / `mushroom` 40 / `golem` 80 | `["marianna angry", "toru calm"]` | `again_golems` | Зграя з різними HP і перезапуск перевірені |
| 7 | `queen` | Бос (`Boss`) | `ant_queen` 330 | `["toru angry", "kaede angry"]` | `again_queen` | Бос-цикл, `TEAM_KEYS` парний прийом і перезапуск перевірені |

### Звірені формули бою та балансу
- **Шкода гравця:** `strike` = `14..18`; `blade` = `34` (КД 3); `dash` = відкриває `open` + `14` → `28` крит (КД 2); `flurry` = `18` по всіх живих (КД 4); `tea` = `+45 HP` (КД 4); `potion` = `+40 HP` (`+60 HP` із `chef`). `amulet` у `worn` зменшує КД наводжу на `1`.
- **Додаткові удари:** парний прийом (`turn % 3 == 2`, `slash`, жива ціль, найвища довіра `>= 46` у `team` через `TEAM_KEYS`) = `-15` прямої шкоди; `oath` (`turn % 2 == 0`) = `-10` прямої шкоди по всіх живих без зняття `open`; у босі `Duel`/`Boss` при `slash` = `-30` за `stunned` + `-10` за `sync` прямої шкоди.
- **Відповідь ворога (пріоритет):**
  1. Для боса при `interrupt` (`blade`/`dash`/`flurry` у `leap`) або `intent == 'rest'` — ворог не б’є, `open` стає `interrupt` (знімається після `rest` навіть при неатакуючому ході!).
  2. `magnet` (раз за бій) — скасовує удар до `dodge`/`luck`.
  3. `dodge` у `leap` — оглушає ворога (`open = true`).
  4. `luck` (раз за бій) — скасовує удар і б’є атакувальника на `15` (з урахуванням `open`).
  5. Шкода: `30` (`leap`) або `14` (`bite`) → `// 2` (`dodge`) → `* 6 // 10` (`dragon`) → `// 2` (`oath`) → `* 9 // 10` (`beloved(90)`).
  6. При смертельній шкоді: спершу `rozuke` (раз за бій), інакше `truck` (раз за бій, `harm(attacker, 40)`).
- **Нагороди та довіра:** `double` подвоює XP для бічних/підземних завдань (`QUESTS[n][5:]`); `charm` дає `coins * 13 // 10` лише для сум `< 1 000 000`; `magnet` потроює приріст `bond()` лише для `LOVES` (Каеде й Тору виключені); межа довіри — `100`; пороги рангів — `21 / 46 / 71 / 90`.

---

## 3. Знайдені та виправлені розходження (покрито тестом `Valkyrie/failoria/balance_check.py`)

1. **Критично · Поразка в бою пропускала бій замість повтору** (`battle.lua`): після перемотки `return` брав `S.pc` (інструкцію після `battle`) замість повторного запуску `battle`. Виправлено в `return` (`P[target-1][1]=='battle'`), зі збереженням повної сумісності форматів `saves-v1`/`saves-v2` при збереженні під час сцени перемотки.
2. **Критично · Нескінченне оглушення боса в стані `rest`** (`battle.lua`): використання `tea`, `potion` або `dodge` під час ходу `rest` не знімало `open[1]`, тож бос більше ніколи не прокидався. Виправлено за `Duel.answer`.
3. **Високо · Збій чергування `leap`/`bite` боса після `rest`** (`battle.lua`): замість стабільного чергування `b.last` використовувалося `b.turn % 2 == 0`, через що бос повторював `leap` після оглушення на непарному ході. Виправлено за `Duel.prepare`.
4. **Високо · Сирий рядок `[__(FRIENDS[beloved()[0]])]` у фіналі першої дії** (`state.lua`): у `throne_room` (`07-chapter5.txt:417`) текст не підставляв ім’я найближчої коханої. Додано `belovedName()` зі стабільним вибором за порядком `LOVES` та підстановкою в `text()`.
5. **Середньо · Парний прийом ігнорував `TEAM_KEYS` і вибір найближчого друга** (`battle.lua`): додано `findMate(team)` з мапінгом `D.TEAM_KEYS` (`mirel -> mia`) та вибором максимальної довіри `>= 46`, пряма шкода `-15` лише по живій цілі.
6. **Середньо · Пряма шкода `Duel`/`Boss`, захист від мертвої цілі та збереження ручного прицілу** (`battle.lua`): `stunned`/`sync` віднімають HP напряму, `flurry`/`oath` пропускають мертвих, ручний вибір `b.target` зберігається між ходами, доки ціль жива.
7. **Середньо · Неіснуючий предмет `"bag"` потрапляв у сумку** (`state.lua`): `give()` тепер перевіряє `D.ITEMS[key]`, як `take()` у `system.rpy`, тож значок без опису не з’являється у сумці.
8. **Середньо · Залишковий `S.tries` впливав на одноразові `grab`** (`screens.lua`): бонус спроб додається лише тоді, коли вираз виклику справді містить `tries` (стейк у розділі 1 та гірлянда у розділі 3 мають фіксовані параметри).
9. **Середньо · Погоня за гобліном пропускала міні-гру `grab` без навички `dash`** (`battle.lua`, `play.lua`, `screens.lua`, `saves.lua`): додано фінальний етап перехоплення (`track == 4`, до 3 спроб, штраф/бонус за `misses == 0`) без зміни індексів інструкцій `P` і без порушення `positions-v1.tsv`.
10. **Низько · Уточнення правил вибору й уроку** (`state.lua`, `play.lua`, `screens.lua`): `skill_select` дозволяє підтвердити 1–6 навичок (як `sensitive bool(skills)`), урок `sys_menu` вимагає взяти меч у руки перед виходом, `loadout()` повертає `'none'` за порожнього списку, `chance` обмежується `math.min(95, ...)`.
