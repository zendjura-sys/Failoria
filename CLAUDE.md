# Asgard · передача роботи між Codex і Claude

**Почни з гілки game-g50 у zendjura-sys/Failoria.** База game — ae34f56.
Перевір git status та git log, прочитай AGENTS.md, docs/plan.md, docs/backlog.md,
Asgard/AGENTS.md і Asgard/docs/AI_GUIDE.md. Сайт живе окремо у main.
Оригінал у novel/ лишається джерелом текстів та ресурсів. native/ — попередній
прототип, у ньому є можливості, яких ще немає в Asgard. Не видаляй його.

## Стан G50

- Asgard/ — ціль C++20 asgard з SDL3, EnTT, Lua 5.4, sol2, Box2D.
  Є CLI, JSON-схеми, реплеї, рендер спрайтів і тексту, дві тестові гри.
  Перезавантаження F5 замінює Lua VM, локальний стан скрипта починається заново.
- Підключено модулі даних API 1, clip Ogg Vorbis, show.frames, один локальний
  слот для новели. Слот не серіалізує Lua, динамічні сутності чи Box2D.
  Перед зміною формату перевір старі записи, піднімай revision свідомо.
- Експорт Unity SpriteRenderer та Unreal Actor Bounds у прямокутники 2D —
  Asgard/integrations. Це не запуск .unitypackage, DLL, .uplugin або Blueprint.
  Потрібні редактори та реальні проєкти для перевірки експорту.
- Імпорт Failoria дає по 42 вузли для uk, ru, en до першого введення імені.
  Вузол 123 тимчасово завершує уривок. П’ять глав повністю НЕ перенесені.
  Імпортер native/tools/prepare.py залежить від номерів рядків першоджерела.
  Не змінюй оригінал до фіксації стабільної карти переходів.

## Як повторити перевірку

У корені гілки, CMake 3.24+, C++20, Python 3.12, jsonschema, ImageMagick з WebP.
Для першого запуску потрібен доступ до джерел залежностей. Системні залежності
SDL3 див. у документації SDL. Використовуй окремий каталог збірки.

    cmake -S Asgard -B Asgard/build-review
    cmake --build Asgard/build-review --parallel 3
    ctest --test-dir Asgard/build-review --output-on-failure
    python3 native/tools/prepare.py
    cd Asgard
    for lang in uk ru en; do
      python3 tools/prologue.py --lang "$lang"
      build-review/asgard --validate "build-prologue/$lang"
      python3 tests/prologue.py build-review/asgard "build-prologue/$lang"
    done
    build-review/asgard --project build-prologue/uk

Перевірено на Linux: 5/5 CTest, чотири маршрути × три мови та програмні
кадри. Перевірити окремо на Windows і Android, на GPU, зі звуком через
пристрій, з мишею, клавіатурою і дотиком. Android stage.py готує тестовий
Gradle-проєкт для однієї демогри. Наявний workflow native.yml збирає
попередню ціль native, не Asgard. Підписи та секрети не потрібні для рев’ю.

## Розподіл на п’ятницю

Це пропозиція, а не вже взяті завдання. Залиш у docs/backlog.md запис із
виконавцем, гілкою та файлами перед змінами. Відгалужуйся від оновленої
game-g50. Не роби force push.

1. Claude — незалежно перевірити переходи на всіх мовах. Підготувати в
   docs/port-map.md карту наступних сцен з 123, умов та дій, окремі тести
   у Asgard/tests/port/. Звірити емоції Елії та черговість реплік з novel.
   Не перезаписувати engine/ або tools/prologue.py паралельно з Codex.
2. Codex — ввід імені, підстановка [hero], роздача та вибір навичок, подальша
   міграція стану. Основна зона Asgard/engine, schemas, tools/prologue.py.
3. Після звірки — спільний перегляд тестів, порівняння з native та novel,
   окремий дозвіл власника на злиття. Перевірити збереження на різних версіях,
   заборону виходу за межі проєкту, хибні модулі та відсутність аудіопристрою.

Після кожної сесії допиши тут гілку, останню перевірку, невирішені питання,
що редагуєш і що вже можна брати іншому агенту.
