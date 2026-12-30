# Asgard Game Engine · прототип C++20

Незалежна ціль у гілці game. Не замінює клієнт native та оригінальну новелу.
Потрібні CMake 3.24+, компілятор C++20, мережа для першої конфігурації та
системні пакети розробки SDL (наприклад, X11 або Wayland для Linux).
FetchContent завантажує вихідний код із фіксованими SHA-256.
У репозиторії CMake бере ілюстрації з ../novel/game. В автономному
архіві зменшені копії лежать безпосередньо в examples/*/art.

    cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
    cmake --build build --config Release --parallel 3
    ctest --test-dir build -C Release --output-on-failure
    ./build/asgard --project examples/demo_vn
    ./build/asgard --project examples/demo_arcade

На Windows із Visual Studio програма розміщується в build/Release/asgard.exe.
Для перевірки JSON Schema у тестах установити Python з пакетом jsonschema.
Додатковий варіант: -DASGARD_SYSTEM_SDL=ON для вже встановленого SDL3.
Використовувати перевірені локальні проєкти. Див. docs/AI_GUIDE.md.

## Android

Спершу конфігурація CMake на ПК, потім Python 3, JDK 17, Android SDK 35,
NDK з C++20 та CMake 3.24+ (вказати cmake.dir у local.properties за потреби).

    python android/stage.py demo_arcade
    cd build-android-demo_arcade
    bash gradlew -PBUILD_WITH_CMAKE assembleDebug

Або demo_vn. Власний тестовий пакет для кожного проєкту, arm64, API 26+.
У разі локальної SDL завдати --sdl /шлях/до/вихідного/коду/SDL3.
Список ресурсів формується під час підготовки, файли копіюються в приватну
теку програми на старті. Зміни даних вимагають повторного пакування APK.
Релізні підписи не використовуються.

Перед спільною роботою читай [CLAUDE.md](../CLAUDE.md).
