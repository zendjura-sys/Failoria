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
- Цільова гра тепер у Asgard/failoria. compile.py збирає пролог і п’ять глав
  з novel/story та приклад lantern.zip. Старий tools/prologue.py залишено
  для регресійних тестів уривка. Не продовжуй гру з вузла 123.
- Головне меню за новим макетом власника. Сторонні кнопки сюди не додавати.
  Мова, довідка, журнал змін і відомості про гру доступні в налаштуваннях.
  Еталон поточної збірки — Asgard/docs/screens/title.jpg.

## Перевірка гілки game-g50

    cd Asgard
    cmake -S . -B build
    cmake --build build --parallel 3
    ctest --test-dir build --output-on-failure
    python3 failoria/compile.py
    build/asgard --validate build-failoria
    python3 failoria/check.py build/asgard
    build/asgard --project build-failoria

Linux, CTest 5/5. Шість маршрутів з різними рішеннями на трьох мовах,
дві кінцівки ліхтаря, перехід через меню та відновлення у пам’яті.
Програмні кадри через --capture. Перевірено підготовку Gradle, без APK.
Зміни коду завершено для рев’ю. Секрети й підписи не змінювати.

## Що може перевірити Claude

1. Порівняти бої, ефекти навичок, нагороди, інвентар і розгалуження з
   novel/game та novel/story. Автопроходження не доводить тотожності балансу.
2. Звірити пози й фони. Для частини локацій у репозиторії є тільки заміни.
   Для двох вечірніх виборів постановку задано за макетом у screens.lua.
3. Окремо перевірити Windows, Android, GPU, аудіопристрій та слоти на диску.
   До зміни порядку команд потрібна міграція номерів pc у збереженнях.
   Збереження Ren’Py, хмара та встановлення ZIP під час гри ще не підтримані.
4. Не робити force push або злиття без погодження. Оновити цей документ після рев’ю.
