# Створення гри в Valkyrie 1

1. Скопіюй один приклад разом з art після конфігурації. Назви файлів і
   ключі чутливі до регістру. JSON у UTF-8, шляхи від теки проєкту.
2. У [game.veg](FORMATS.md) визнач format "Valkyrie Engine Game", name, version 1, scene та font (TTF).
   Поле packages підключає VEP, dlc приймає тільки VEA для DLC.
   Після пакування перевір --validate та --headless. Дивись [формати](FORMATS.md).
   Додай story та/або script. Дивись schemas, приклади та CLI.
3. scene.json задає images (PNG/JPEG), backgrounds (ім’я → ключ зображення),
   background, clear (RRGGBB), необов’язкову підказку hint, entities у порядку
   малювання. Сутність має унікальний id, x/y верхнього лівого кута у
   просторі 1280×720. sprite має w/h, необов’язкові color або asset, visible.
   camera:true на одній сутності зміщує шар спрайтів. До 512 сутностей
   включно зі службовим $script, до 64 зображень, сумарно 32 мегапікселі.
4. story.json задає start та словник nodes. Кожна команда, крім if і choice,
   переходить на next. say без next завершує історію. say(speaker,text)
   чекає пробілу, Enter або торкання. choice(options з text,to) чекає
   кнопок 1–3 або торкання. set(flag,value) записує bool, if(flag,yes,no)
   читає його (типово false). scene(name) вибирає фон поточної сцени.
   show(id,x?,y?,emotion?) вмикає спрайт, emotion — ключ зображення.
   hide(id) ховає його. lua(call) викликає глобальну функцію. Ліміт
   256 миттєвих переходів за крок. Стан зберігається лише в пам’яті.

## Lua 5.4

Пиши у глобальній функції update(dt) для аркади. Вона отримує 1/60 секунди.
Для новели достатньо іменованих функцій, які викликає lua. Доступна math.
На верхньому рівні скрипта оголошуй функції та локальні змінні. Зміни світу
дозволено в обробниках. На F5 оновлюється VM без зміни сутностей і прапорців.
Локальні змінні Lua скидаються. Якщо перевірка кандидата не пройшла,
попередня VM залишається. Після помилки кадру гра чекає виправлення та F5.

- Valkyrie.ecs.exists(id), get(id) → копія {tag,x,y,w,h,visible}.
- Valkyrie.ecs.create(id,x,y,w,h,rgb), move(id,x,y), visible(id,bool).
- Valkyrie.input.pressed() — однократний стрибок/продовження. left(), right()
  читають стрілки. pointer() повертає x,y миші або основного дотику через SDL.
- Valkyrie.scene(name) перемикає фон. Valkyrie.score(n) задає очки для HUD
  з підказкою. Valkyrie.log(text) пише у stderr.

Довірені ігри лише локально. Ліміт інструкцій Lua не є ізоляцією пам’яті.
Не запускай неперевірені моди. --validate виконує верхній рівень скрипта.
Жодного завантаження коду з мережі у клієнті.

## Перевірка

    build/valkyrie --validate examples/demo_vn
    build/valkyrie --headless examples/demo_vn --frames 5 --replay go.json
    build/valkyrie --headless examples/demo_arcade --frames 180 --replay jump.json
    build/valkyrie --capture examples/demo_vn --frames 2 --replay tap.json

Ввід replay — масив об’єктів з унікальним frame від 0, необов’язковими
press, choice, x, y, left, right. Стан на один крок. Прогін без replay не
автоматизує вибір. --capture перезаписує valkyrie.bmp у поточній теці.
stdout — JSON зі станом, помилки в stderr, код виходу 1. Валідатор C++
перевіряє структуру та посилання, JSON Schema окремо запускають тести Python.
Після зміни маршруту додай replay з очікуваним вузлом у tests/check.py.

## Модулі, рух та звук

- modules в game.veg містить до 32 шляхів від кореня проєкту. Модуль —
  JSON api: 1 з entities та необов’язковим images. Завантаження в порядку
  масиву після сутностей сцени. Усі імена унікальні в проєкті. Див. schemas/module.json.
  Для окремих SDK потрібні власні адаптери, не додавай автозавантаження бібліотек.
- Unity: скопіюй integrations/unity/ValkyrieExport.cs у Assets/Editor, виділи
  об’єкти зі SpriteRenderer, обери Tools → Valkyrie → Export selected sprite bounds.
  Unreal 5: увімкни Python Editor Script Plugin, виділи акторів і виконай
  integrations/unreal/export_valkyrie.py через редактор. Забери Saved/valkyrie-module.json.
  Наявний файл не перезаписується. Поклади результат у теку гри і додай до modules.
  Проєкція XY Unity (100 px/м) або YZ Unreal (1 px/см) з центром (640,360).
  Експорт тільки габаритів, імен та відтінку Unity. Текстури, поведінку,
  матеріали, анімації та ієрархію треба переносити окремо.
- body: static або dynamic на сутності зі sprite створює нерухомий або динамічний
  прямокутник Box2D, 100 px/м, вісь Y вниз. Valkyrie.ecs.velocity(id,vx,vy) у px/s.
  В аркаді контакт із землею розраховує Box2D, умова зіткнення з перешкодою у Lua.
- show з frames від 1 до 3600 анімує x,y за плавною кривою у кроках по 1/60 с.
  Для статичного розташування пропусти frames. Не застосовуй до тіл фізики.
- sounds в game.veg — словник імен та файлів Ogg Vorbis, до 10 с на кліп,
  до 64 кліпів і 24 МіБ разом після розпакування (48 кГц, стерео: 1 с ≈ 188 КіБ).
  Valkyrie.sound("chime") додає ефект у чергу. Без аудіовиходу гра продовжується.
- Для новели задай saveId (a-z, 0-9, _ або -, до 48 знаків) та додатну revision.
  F6 і F9 або верхні кнопки зберігають і відновлюють діалог, прапорці, вибір,
  фон і кінцеві пози спрайтів. Не зберігаються замикання Lua, стан фізики та
  створені під час гри сутності. Для replay поле slot може бути save або load,
  воно працює лише в пам’яті одного тесту.

## Полотно Lua

У game.veg поле canvas задає ідентифікатор локального сховища,
titleFont задає другий TTF. У кожному update(dt) створи до 512 шарів
для 1280×720 через Valkyrie.draw{тип,дані,x,y,w,h,rgba,розмір}.
Колір 0xRRGGBBAA, розмір 8–96. image приймає відносний шлях PNG/JPG/WebP,
actor прив’язаний серединою нижнього краю зі збереженням пропорцій.
frame і plate масштабують дев’ять частин. box та line малюють прямокутники.
text, textLeft, dialogueLeft, title, titleLeft виводять рядки.

Valkyrie.event() повертає touch, press, choice, x, y, text, key.
Valkyrie.mode(status, typing) керує станом і введенням тексту.
Valkyrie.tracks(music, ambience) приймає імена без audio/ і .ogg або порожні рядки.
Valkyrie.store(slot, data) та Valkyrie.restore(slot) зберігають дерево даних
у слотах 0–29, у CLI поза --project тільки в пам’яті. У Failoria слот 0
відповідає за продовження, 1–6 за ручні записи, 9 за параметри. Для профілів 2 і 3 додай 10 або 20 до номера слота гри.
Для дерева даних restore повертає nil за відсутності слота і false при
помилці читання або декодування. Не записуй поверх помилки.
У Failoria використовуй readSave та writeSave. Ідентифікатори v2 створює
failoria/anchors.py. Не перегенеровуй failoria/positions-v1.tsv.
Після зміни сценарію запусти python3 tests/saves.py build/valkyrie на Linux.
Зразок і тести в failoria/. Не редагуй згенерований build-failoria/game.lua.

Необов’язковий menuFont вмикає шар inscription. Передавай один рядок,
ширину напису та висоту від верхньої межі до базової лінії. Шрифт
масштабується по горизонталі, золотий градієнт формується в кеші гліфів.

## Сцена 2D і 2.5D

Працює в грі з полем `canvas`. Живий приклад усього — `examples/demo_stage`.
Час рахуємо кроками (60 за секунду), кути — градусами, клітинки мапи — від 1.

Шар `Valkyrie.draw{вид, дані, x, y, w, h, колір, кегль, ...}` має додаткові поля:

| Поле | Значення |
|---|---|
| `z` | Глибина. Шар стоїть у світі перед камерою: далі — більше, 0 — у фокусі. Без `z` шар належить інтерфейсу й лежить зверху |
| `order` | Власний порядок замість порядку за глибиною |
| `src={x,y,w,h}` | Частина картинки, у її пікселях |
| `blend` | `'add'` або `'multiply'` |
| `angle`, `flipX` | Поворот і віддзеркалення |
| `reveal` | Скільки літер уже видно (вид `rich`) |
| `to`, `edge`, `shadow`, `fade` | Для `round` і `glass`: нижній колір переливу, колір світлої лінії по краю, розмір тіні, видимість 0–1 |
| `radius` | Для `image`: круглі кути. Половина сторони — коло |

Види шарів: `image`, `actor` (x, y — точка між стопами), `box`, `round` (круглі кути, розмір — радіус), `glass` (те саме, але крізь нього видно розмиту сцену), `mist` (розмита сцена у своїх межах), `line`, `text`,
`rich` і `richLeft` (позначки `{b}` `{i}` `{u}` `{wave}` `{shake}` `{color=ffdc95}`
`{size=40}`, дужка — `{{`), `particles`, `tilemap`, `mesh`, `lights`.
Розмите під склом — усе, що намальовано до першого `glass` або `mist`. Тому спочатку малюй сцену, потім вікна.
Написи жирним шрифтом `boldFont` — види `bold` і `boldLeft`. Картинки `.svg` малюються в розмірі 1280×720 полотна;
білий значок фарбує колір шару.
До шляху картинки можна додати фільтр: `hero.webp|gray`, також `sepia`, `shade`,
`light`, `negative`, `blur`. Фільтр рахується один раз під час відкриття.

| Функція | Що робить |
|---|---|
| `measure(текст, кегль, ширина, шрифт)` | Найширший рядок, висота й число рядків. Шрифт: `text`, `title`, `bold`, `menuText`. Вікно роби за розміром тексту |
| `date()` | День і година для списку збережень. Під час перевірок порожньо |
| `camera(x, y, zoom, angle, focus)` | Ставить камеру й повертає її стан. Пропущене не змінює |
| `project(x, y, z)`, `unproject(x, y, z)` | Зі світу на екран і назад |
| `ambient(колір)`, `light{x=,y=,z=,radius=,color=,power=}` | Світло цього кроку. Його видно там, де намальовано шар `{'lights'}` |
| `emitter(ім’я, {...})`, `burst(ім’я, скільки)` | Частинки: `image, x, y, w, h, life, speed, angle, size, spin, gravity, wind, drag, shrink, sway, rate, limit, from, to, add, warm`. Проміжок — `{від, до}`. Без таблиці — прибрати |
| `tilemap(ім’я, {...})` | `image, shape ('square', 'isometric', 'hexagon'), columns, rows, tileW, tileH, cellW, cellH, perRow, margin, spacing, cells` |
| `tile(мапа, c, r, число)`, `cell(мапа, c, r)`, `pick(мапа, x, y)` | Прочитати чи змінити клітинку, її середина, клітинка під точкою |
| `path(мапа, c1, r1, c2, r2, {[тайл]=true}, навскіс)` | Найкоротший шлях повз стіни |
| `transition('iris')` або `transition{kind=, frames=, angle=, soft=, color=, reverse=}` | Стара картинка поступається новій. Виклич у кроці, де сцена змінилася. Види: dissolve, wipe, iris, blinds, clock, noise, push, zoom, fade, pixels |
| `body(ім’я, {kind=, shape=, x=, y=, w=, h=, sensor=, bounce=, friction=, density=, upright=})` | Тіло: `dynamic`, `static`, `kinematic`; `box`, `circle`, `capsule`. x, y — середина |
| `position`, `velocity`, `push`, `gravity`, `raycast`, `overlap`, `contacts` | Рух тіл, промінь, область, події `touch`, `leave`, `enter`, `exit` |
| `effect{'chime', volume=, pan=, pitch=}` | Звук із гучністю, боком і висотою. Одночасно — до десяти |
| `voice(файл)`, `speaking()`, `volume(канал, число)` | Голос; музика тим часом тихішає. Канали: music, ambience, voice, sound |
| `touches()`, `stick()`, `json(файл)`, `stats()`, `quality()` | Усі пальці, стік геймпада, дані, лічильники, сила пристрою 0–2 |

Готові частини підключає `local ease = Valkyrie.use('ease')`: `ease` (рух),
`tasks` (сценарії з очікуванням), `states`, `animator`, `follow` (камера), `scene`
(шаблони й вкладення), `behaviour`, `abilities`, `actions` (ввід), `layout`,
`typewriter`, `i18n`, `rollback`, `rig` (кістки), `tiled`. Приклад — на початку
кожного файла в `engine/lib/`. Нова частина: файл у цій папці та перевірка в
`tests/stage.lua`. Бюджет інструкцій спільний для кроку та всіх його корутин.

## Оновлення гри

Див. [UPDATES.md](UPDATES.md). Файли читаються через Files::read: зверху лежить підписане
оновлення, під ним застосунок. Не відкривай шлях із списку напряму. Почав викликати з Lua нову
функцію рушія — підніми `engineApi` в `engine/core.hpp`. Після змін запусти
`tests/updates.py build/valkyrie build-failoria` (збірка з VALKYRIE_UPDATES).

### Заставка

Необов’язкове поле `splash` у game.veg містить відносний шлях до
квадратного логотипа PNG. Рекомендовано прозорий фон і темний знак.
У режимі --project заставка триває 2,4 с до перевірки ресурсів, у Failoria — 3 с
(три логотипи по черзі). `A.intro()` повертає true тільки для справжнього вікна:
з нього скрипт починає власне відкриття, --headless і --capture одразу показують меню.
Вона не займає кроків симуляції. --validate перевіряє зображення,
--headless і --capture пропускають анімацію. --capture-splash DIR
записує окремий кадр у valkyrie.bmp. Коли наявні два маніфести, пріоритет
має game.veg, помилка в ньому не активує попередню версію.

Для actor ширина 0 задає масштаб за висотою. Додатна ширина обмежує
розмах спрайта зі збереженням пропорцій та прив’язки до землі.
Для actor та image доступні іменовані поля flipX (дзеркальне відображення)
і angle (градуси за годинниковою стрілкою навколо центру). Приклад виклику
`Valkyrie.draw{'actor','images/hero.webp',640,480,600,350,0xffffffff,22,flipX=true}`.
