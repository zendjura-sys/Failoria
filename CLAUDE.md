## Актуальна інтеграція Failoria

Сайт і його MariaDB у гілці failoria-account-mods. Дивись WEBSITE.md там та
[Valkyrie/docs/PLAYER.md](Valkyrie/docs/PLAYER.md) тут. Вхід є прямо в грі (розділ G50.16
нижче), Google іде через Firebase сайту. Не запускай старий портал Node. Для сайту потрібні
тільки portal/compile_mod.py і novel/game/modkit.py з ігрової гілки. Не змішуй
гілки. Не додавай секрети, токени або параметри робочого сервера.
Наступне рев’ю охоплює живий callback Discord, пристрої, власні медіафайли та DLC.
Команди scene і sound підтримують вбудовані та власні ресурси. Перед публікацією
онови компілятор і перевір Pillow з WebP та ffmpeg у середовищі PHP. Не додавай
DLC до story.media. Для ZIP до 256 МіБ потрібні нові compile_mod.py і modkit.py,
міграція dlc_grants та ліміти проксі з WEBSITE.md. Перевірено на Linux і MariaDB
з ZIP рівно 256 МіБ та перевищенням на байт. Локально перевірено видачу DLC,
читання через Files і відкликання. Потрібна перевірка на пристроях.
Перевірка з кореня — `python3 -B -m unittest discover -s portal -p test_compile_mod.py`.

# Valkyrie · передача роботи між Codex і Claude

## Останній стан · гілка game-g50-launch

Зроблено поверх game-g50-antigravity, це найновіша гілка гри. Почни з неї, поки її не злито.

- Запуск іде за порядком власника, [опис](Valkyrie/docs/PLAYER.md#порядок-запуску). Логотип на екрані завжди один: він рухається,
  а не замінюється копією. Не повертай вікно входу поверх нерухомого логотипа.
- Додано 18 фонів, два вечірні, емоції кухаря й коваля (cry, laugh, love, shock / laugh, rage, sad, shock).
- novel/tools/check.py звіряє переклади та емоції в novel/story. Після зміни story запусти novel/tools/story.py із SDK Ren’Py.
- Вставка репліки зсуває номери команд. Онови ADDED у Valkyrie/tests/saves.py та номер chapter у failoria/check.py,
  але спершу переконайся, що зразки v1 відкриваються на тій самій репліці.
- GitHub Actions падали на actions/checkout: репозиторій використовує SHA-256. Тому код завантажує звичайний git.
  Debug APK збирається, на своїй гілці його запускають вручну (workflow_dispatch, channel debug). Збирай лише за словом власника.
  Ключі випуску власник робить сам скриптом Valkyrie/android/make_keys.sh.
- Усі картинки глав 1–5 є. Власний сильний удар ворога описано полем tricks у FOES (novel/story/02-skills.txt):
  спори гриба, кислота Королеви, бомба в бою з желе. Це лише значок і слова, шкода та сама.

**Почни з гілки game-g50 у zendjura-sys/Failoria.** База game — ae34f56.
Перевір git status та git log, прочитай AGENTS.md, docs/plan.md, docs/backlog.md,
Valkyrie/AGENTS.md і Valkyrie/docs/AI_GUIDE.md. Сайт живе окремо у main.
Оригінал у novel/ лишається джерелом текстів та ресурсів. native/ — попередній
прототип, у ньому є можливості, яких ще немає в Valkyrie. Не видаляй його.

## Архітектура Valkyrie

Перед змінами ядра прочитай [спільний план рушія](Valkyrie/docs/ENGINE.md).
Після кожної зміни можливостей онови таблицю, обмеження та перевірки.

## Стан G50

- Valkyrie/ — ціль C++20 valkyrie з SDL3, EnTT, Lua 5.4, sol2, Box2D.
  Є CLI, JSON-схеми, реплеї, рендер спрайтів і тексту, дві тестові гри.
  Перезавантаження F5 замінює Lua VM, локальний стан скрипта починається заново.
- Підключено модулі даних API 1, clip Ogg Vorbis, show.frames, один локальний
  слот для новели. Слот не серіалізує Lua, динамічні сутності чи Box2D.
  Перед зміною формату перевір старі записи, піднімай revision свідомо.
- Експорт Unity SpriteRenderer та Unreal Actor Bounds у прямокутники 2D —
  Valkyrie/integrations. Це не запуск .unitypackage, DLL, .uplugin або Blueprint.
  Потрібні редактори та реальні проєкти для перевірки експорту.
- Цільова гра тепер у Valkyrie/failoria. compile.py збирає пролог і п’ятнадцять глав
  з novel/story та приклад lantern.zip. Старий tools/prologue.py залишено
  для регресійних тестів уривка. Не продовжуй гру з вузла 123.
- Головне меню за новим макетом власника. Сторонні кнопки сюди не додавати.
  Мова, довідка, журнал змін і відомості про гру доступні в налаштуваннях.
  Еталон поточної збірки — Valkyrie/docs/screens/title.jpg.

## Перевірка гілки game-g50

    cd Valkyrie
    cmake -S . -B build
    cmake --build build --parallel 3
    ctest --test-dir build --output-on-failure
    python3 failoria/compile.py
    build/valkyrie --validate build-failoria
    python3 failoria/check.py build/valkyrie
    build/valkyrie --project build-failoria

Linux, CTest 5/5. Шість маршрутів з різними рішеннями на трьох мовах,
дві кінцівки ліхтаря, перехід через меню та відновлення у пам’яті.
Програмні кадри через --capture. Перевірено підготовку Gradle, без APK.
Зміни коду завершено для рев’ю. Секрети й підписи не змінювати.

## Що може перевірити Claude

1. Порівняти бої, ефекти навичок, нагороди, інвентар і розгалуження з
   novel/game та novel/story. Автопроходження не доводить тотожності балансу.
2. Звірити пози й фони.
   Для двох вечірніх виборів постановку задано за макетом у screens.lua.
3. Окремо перевірити Windows, Android, GPU, аудіопристрій та слоти на цих платформах.
   G50.1 перевірено на Linux. Для v1 збережи незмінними positions-v1.tsv
   і tests/saves-v1. Перед редагуванням українських реплік та позначок
   прочитай розділ «Збереження Failoria» в Valkyrie/README.md.
   Збереження Ren’Py, хмара та встановлення ZIP під час гри ще не підтримані.
4. Не робити force push або злиття без погодження. Оновити цей документ після рев’ю.
- Переписав українську репліку — додай у `Valkyrie/failoria/reworded.tsv` рядок «старий ключ, новий ключ» (`anchors` з game.lua
  до й після), інакше збереження на цій репліці не відкриється.
- На Android не вмикай CURLOPT_CAPATH: імена файлів там для OpenSSL 0.9. Сертифікати дає `trusted()` з `engine/roots.hpp`.

### Уточнення до меню game-g50

У нижньому правому куті є картка гравця. Підтримано до трьох локальних
профілів на одному пристрої, перейменування та окремі збереження. Перший
профіль використовує старі слоти. Перевірено перемикання та продовження
через CLI та після перезапуску на Linux. Восьмизначний ID локальний, не використовуй його як Firebase UID,
токен доступу або доказ власності. Вхід і синхронізація вже є в нативному клієнті, дивись G50.16.

### Меню за уточненим макетом

У game-g50 піктограми, парні лінії й відблиск книги лежать у failoria/title
в розмірах полотна 1280×720. Під час пакування вони замінюють однойменні
ресурси лише в build-failoria. Шрифт написів El Messiri Bold. Для звірки
дивись Valkyrie/docs/screens/title.jpg. Перевір на Android і Windows.

### Вхід у грі · G50.16

Сцена біля воріт: логін або пошта з паролем, новий акаунт, гість. Логіка й малюнок — failoria/gate.lua,
мережа — engine/portal.cpp, сайт — AccountController (auth/login, register, approve, begin, methods, forgot, reset).
Пароль не зберігається й не пишеться в журнал: гра тримає лише власний ключ device.token. Google і Discord
відкриваються в браузері, коди не звіряються. Незавершений вхід лежить у device.pending до 15 хвилин, тому гра
продовжить, навіть якщо телефон її закрив. Ключі Firebase вводяться в адмінці сайту, «Підключення».
Android: activity — android/java/…/GameActivity.java, вона ховає системні панелі; failoria://open повертає в гру.
### Вигляд гри · G50.17

Екрани малює Valkyrie/failoria/screens.lua: `glass`, `plate`, `button`, `window`, `melt`. Кольори — у
таблиці `looks`. Вікно поверх сцени починай з `melt()`, розмір бери з `A.measure`. Нові екрани живуть у
функції `screens()`: верхній рівень Lua вміщує лише 200 локальних імен. Значок — білий SVG 32×32 у failoria/icons.
Речі, навички й прийоми — аніме-малюнки в failoria/art: аркуші в `sheets`, `build.py` розрізає їх. Малюнок без кола й фону.
Хто говорить — у своїх кольорах, решта темніші (`light`); під слова оповідача темніші всі.

Ранги й шанси навичок — у `novel/story/02-skills.txt`, романтика — у `08-romance.txt` ([правила](docs/novel.md)).
Змінив слова репліки, на якій могло стояти збереження, — додай старі слова в `RENAMED` (failoria/compile.py).

Звуки складає `novel/tools/sound_pack.py`. Новий файл — рядок у `docs/licenses.md`; умова CC BY — ще й рядок у `CREDITS` (failoria/compile.py),
його показує «Про гру» → «Автори звуків і музики». Вставив `play` у розділ — номери в tests/saves.py і failoria/check.py зсуваються.

Стан: G50.14–G50.21 готові; G50.13 і вхід чекають перевірки на телефоні власника (Redmi Note 14).

### Оновлення гри · G50.15

Формат 3: підписаний список усіх файлів гри, приходить без нового APK. Читай
[Valkyrie/docs/UPDATES.md](Valkyrie/docs/UPDATES.md). Код: engine/update.cpp,
engine/launcher.hpp, tools/content.py, на сайті GameContent. Lua почав викликати
нову функцію рушія — підніми engineApi в engine/core.hpp. Ключ FAILORIA_UPDATE_KEY
створює й тримає лише власник. Формати 1 і 2 (VEP) прибрано.

## G50.2 · Android, проміжна перевірка

За рішенням власника APK поки не збираємо. Підготовлено дані через
`python3 android/stage.py failoria`. У Linux CTest mobile_input використовує
SDL dummy, вікно 1600×720 і синтетичне повернення на передній план.
Failoria/check.py перевіряє переходи з перейменування, налаштувань та
одночасний дотик із «Назад». Не вважай це перевіркою на телефоні.
На пристрої залишаються системний жест, клавіатура, вирізи, офлайн,
аудіо, згортання під час бою та оновлення поверх попередньої версії.
Повернення в живий процес не гарантує відновлення після його знищення ОС.

## Valkyrie Game Engine · G50.3

Робоча тека Valkyrie, ціль valkyrie, C++ namespace valkyrie, API Lua
Valkyrie, маніфест game.veg. Після переходу створи нову теку збірки
CMake. Стару назву зберігаємо тільки для читання попередніх проєктів,
слотів, параметрів CMake та для незмінного applicationId Failoria.
Не змінюй applicationId під час оновлення рушія.

Власник надав остаточний знак у Pictures.zip. Оригінал у
Valkyrie/branding/valkyrie.png. Для перевірки з каталогу Valkyrie виконай
`build/valkyrie --capture-splash build-failoria`. Перевірено на Linux
шляхи з кирилицею, сумісність Lua, запуск без доступного драйвера звуку,
повторне читання з диска. Перевірка F11 та Alt+Enter у реальних вікнах,
GPU й чисті Windows і Linux залишаються в черзі.

## G50.4 · Failoria на рушії Valkyrie

G50.3 відкладено до підготовки збірки Android за вказівкою власника.
Дивись [до і після](Valkyrie/docs/screens/failoria-comparison.jpg)
та [кадри гри](Valkyrie/docs/screens/failoria-scenes.jpg). Обидві колонки
порівняння отримано з Valkyrie. Оригінал звіряли з кадрами власника та
novel/game/chapters.rpy, system.rpy і screens.rpy. Дані проходження не
підганяли під приклад. Точне розчинення за маскою Ren’Py ще не перенесене.

Усі місця мають власні фони. Вечірні roan_house_night та capital_gate_night зроблено
з денних скриптом novel/tools/night.py. PLACES з look.rpy лишається запасним варіантом.

## Контракти файлів Valkyrie

Дивись [реєстр](Valkyrie/docs/FORMATS.md). Працює VEG v1. Приклад demo_vn
використовує game.veg, demo_arcade перевіряє сумісність з valkyrie.json.
Компілятор Failoria генерує game.veg. Зміни формату перевіряй також у
tools/manifest.py, android/stage.py та tests/check.py.

VEC зберігає налаштування Failoria, старий save-9.json залишається.
VEP містить лише медіа. VEA описує виключно DLC. Моди залишаються ZIP
для ModKit. Для перевірки з Valkyrie запусти CTest, tests/saves.py build/valkyrie,
failoria/check.py build/valkyrie --packed та
tests/updates.py build/valkyrie build-failoria (з VALKYRIE_UPDATES).
Android stage.py failoria --pack вмикає пакування за вибором.
Протокол DLC описано у Valkyrie/docs/PLAYER.md.
Компілятор перевіряє переходи, три мови реплік і варіантів, аудіо та іконки.
Спільних фонів більше немає: рядок Shared backgrounds після compile.py має бути порожнім.
