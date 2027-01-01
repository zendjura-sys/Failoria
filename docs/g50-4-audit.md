# G50.4 · Аудит екранів, поз, шарів та інтерфейсу (Ren'Py ↔ Valkyrie)

Звірка виконана між `novel/game/{look,screens,system,title}.rpy`, `novel/story/*.txt` та реалізацією `Valkyrie/failoria/{compile.py,state.lua,screens.lua,play.lua}` плюс кадрами `Valkyrie/docs/screens/{failoria-comparison,failoria-scenes,title}.jpg`.

## 1. Парне зіставлення екранів оригіналу та Valkyrie

| Екран | Стан перевірки | Виявлені розходження та виправлення |
|---|---|---|
| Заставки глав (`chapter`) | OK | Перевірено 4 тони (`flame`, `clock`, `portal`, `page`), поворот `magic_circle.png`, приховування спливаючих сповіщень (`expiry=0`, `k~='chapter'`), режим без анімацій (`options.motion=false`). |
| Діалоги з 1 та кількома героями (`say`) | Виправлено | 1) У `compile.py` виправлено парсинг `behind toru, kaede` (зрізається кома, тож дракон малюється позаду героїв). 2) У `state.lua` + `screens.lua` додано `actor.flip` для `beast(x, size, -1)` (зокрема `show ant calm at beast(0.2, 0.55, -1)`). 3) Для `short` піднято `actor.y=0.72` (відповідно до `yoffset -400` у `look.rpy`), щоб гоблін не ховався за діалоговою рамкою. |
| Вибори (`menu`) | OK | Підсвітка фокусу золотою лінією (`gui/turn/line.png`), цифрові клавіші `1..N`, навігація `Up/Down` + `Enter`, рівномірне вертикальне розміщення 1–5 варіантів над діалоговим вікном. |
| Бій із Королевою Мурах (`battle`) | OK | Орієнтація боса `flipX=team>0` (обличчям до героїв), іконка наміру (`skill/dragon`, `item/stun`, `item/leap`, `item/bite`) над шкалою здоров’я без перекриття тостом (`k~='battle'`), навігація навичками з клавіатури (`Up/Down`). |
| Підсумки акту (`chapter_card`) | OK | Рядок «`рівень` · `монет:`» локалізовано трьома мовами, іконки навичок центрування в 1–2 ряди, ранг довіри всіх 6 супутників, тости приховані (`k~='chapter_card'`). |
| Налаштування, Моди/DLC, Профілі, Слоти | Виправлено | Перевірено `ShoreTitle.ttf` + `ShoreText.ttf` + `ElMessiri-Bold.ttf`, автозменшення кеглю в `Font::print` до 15 px для довгих написів UK/RU/EN, порожнє ім’я героя у слотах збережень замінено локалізованим «Герой / Hero», додано навігацію клавіатурою по `battle`, `skill_select`, `sys_menu`, `chase_goblin`. |

## 2. Пози, емоції та заміна ресурсів

- **Тіла, пози та обличчя:** перевірено `53` базових тіла, `440` поз у `images/pose/`, `17` накладних облич у `images/face/` — кожне накладне обличчя має відповідну позу; 19 базових емоцій (`CALM`) коректно падають на базове тіло `images/<hero>.webp`.
- **17 спільних фонів (`PLACES` з відтінками):** `ant_forest`, `ant_nest`, `camp_forest`, `capital_gate`, `demon_hall`, `dining`, `einark`, `einark_pit`, `guest_room`, `mushroom_hall`, `roan_house`, `roan_office`, `rockbell_office`, `ruins`, `ruins_bridge`, `throne`, `treasury`. Пріоритет власних ілюстрацій (за `CLAUDE.md`): `ant_nest`, `throne`, `ruins_bridge`, `demon_hall`, `einark_pit`.
