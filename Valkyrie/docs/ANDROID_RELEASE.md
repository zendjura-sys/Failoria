# Перша публікація Failoria для Android

Ідентифікатор гри для публікації — `studio.gcdev.failoria`. Debug має суфікс
`.debug` та окремі дані. Старі прототипи з іншими ID не оновляться поверх.
Зміна назви рушія на ID гри не впливає.

## До створення першого запису в Play Console

1. Погодьте схему оновлень із власником. Для взаємозамінних інсталяцій з одним
   ID підписи APK мають збігатися. Власник створює на захищеній машині окремі
   ключі підпису гри та завантаження. У Play App Signing при першій реєстрації
   імпортуйте ключ підпису гри за інструкцією Play Console з PEPK. Цей самий
   ключ підписує прямий APK. Для AAB зареєструйте окремий сертифікат завантаження.
   Якщо Google створить ключ гри самостійно, приватний ключ не можна буде
   експортувати для самостійного підпису APK. Для незалежної інсталяції з сайту
   спершу потрібен окремий applicationId.
2. Зробіть зашифровану резервну копію ключів і перевірте відновлення. Не передавайте
   приватні ключі, паролі чи файли сховищ у Git, чат або артефакти CI. Ключі
   GameCon і ключ оновлень ресурсів Valkyrie мають інше призначення.
3. Звірте SHA-256 публічних сертифікатів із Play Console. Для оновлення використовуйте
   більший versionCode узгоджено для обох каналів.

## Підготовка

Працюйте з перевіреного коміту Valkyrie з усіма погодженими змінами G50.
Старий workflow native.yml збирає інший проєкт. Потрібні JDK 17+, Android SDK,
NDK з підтримкою 16 КіБ, CMake 3.24+, libcurl з HTTPS і OpenSSL для arm64-v8a.
Звірте targetSdk з вимогами Play Console на дату публікації. У шаблоні SDL зараз API 35.
З теки Valkyrie після отримання SDL через CMake:

```sh
python3 failoria/compile.py
python3 android/build_deps.py
python3 android/stage.py failoria --pack
cd build-android-failoria-packed
```

У захищеному середовищі задайте змінні з префіксом FAILORIA_UPLOAD_ для Play
або FAILORIA_APP_ для прямого APK. Суфікси — KEYSTORE (абсолютний шлях поза
репозиторієм), STORE_PASSWORD, KEY_ALIAS, KEY_PASSWORD. Відкривайте доступ
лише до потрібного ключа. Не зберігайте значення у Gradle properties.
Задайте VERSION_CODE і VERSION_NAME перед викликом. Виконуйте канали в окремих
чистих робочих теках. Скрипт release.gradle підключається генератором stage.py.

```sh
bash gradlew --no-daemon --no-configuration-cache -PBUILD_WITH_CMAKE -PfailoriaChannel=play \\
  -PfailoriaVersionCode="$VERSION_CODE" -PfailoriaVersionName="$VERSION_NAME" :app:bundleRelease
jarsigner -verify -verbose -certs app/build/outputs/bundle/release/app-release.aab

bash gradlew --no-daemon --no-configuration-cache -PBUILD_WITH_CMAKE -PfailoriaChannel=direct \\
  -PfailoriaVersionCode="$VERSION_CODE" -PfailoriaVersionName="$VERSION_NAME" :app:assembleRelease
apksigner verify --verbose --print-certs app/build/outputs/apk/release/app-release.apk
zipalign -c -P 16 -v 4 app/build/outputs/apk/release/app-release.apk
```

## Перевірка перед поширенням

- Запустіть `python3 android/verify_release.py <шлях-до-apk-або-aab>` (перевіряє підпис `jarsigner`/`apksigner`, `zipalign -c -P 16`, нестиснуті `.so`, вирівнювання всіх `LOAD`-сегментів ELF на 16 КіБ і друкує SHA-256).
- Перевірте AAB через `bundletool validate` і запуск на реальному Android-пристрої.
- Внутрішнє тестування Play, прямий APK, оновлення в обидва боки з вищим
  versionCode, збереження, відновлення після згортання, авторизація, DLC, офлайн.
- Перевірте видалення акаунта у грі та через сайт, політику конфіденційності,
  декларацію Data safety, віковий рейтинг, доступ для перевірки, знімки та /app.
  Публікуйте на сайті тільки перевірений APK з SHA-256.

## Збірка через GitHub Actions

Workflow [`.github/workflows/failoria-android.yml`](../../.github/workflows/failoria-android.yml) збирає і перевіряє 16 КіБ + підписи автоматично:

- **Debug APK (без секретів):** запускається автоматично на `push` у `game-g50` / `game-g50-antigravity` або вручну з `channel: debug`. Артефакт `failoria-<ver>-arm64-debug.apk` доступний у вкладці **Actions → Artifacts**.
- **Ключі.** Власник запускає `bash Valkyrie/android/make_keys.sh` у себе. Скрипт створює обидва сховища й вісім файлів,
  назва кожного — назва секрету, вміст — значення. Тека з ключами не потрапляє в Git, чат чи артефакти.
  Перед збіркою `check_keys.sh` перевіряє всі ключі й каже, який секрет невірний. Зайві переноси рядків у секретах
  прибираються самі.
- **Оновлення без APK (`channel: content`):** пакує й підписує нові файли гри. Потрібен секрет `FAILORIA_UPDATE_KEY`
  (Ed25519), докладно в [UPDATES.md](UPDATES.md).
- **Прямий релізний APK (`channel: direct`):** додайте у *Settings → Secrets and variables → Actions*:
  - `FAILORIA_APP_KEYSTORE_B64` (`base64 -w0 app-release.jks`)
  - `FAILORIA_APP_STORE_PASSWORD`
  - `FAILORIA_APP_KEY_ALIAS`
  - `FAILORIA_APP_KEY_PASSWORD`
- **Google Play AAB (`channel: play`):** додайте у *Settings → Secrets and variables → Actions*:
  - `FAILORIA_UPLOAD_KEYSTORE_B64` (`base64 -w0 upload.jks`)
  - `FAILORIA_UPLOAD_STORE_PASSWORD`
  - `FAILORIA_UPLOAD_KEY_ALIAS`
  - `FAILORIA_UPLOAD_KEY_PASSWORD`

[Play App Signing](https://developer.android.com/studio/publish/app-signing) ·
[Сторінки 16 КіБ](https://developer.android.com/guide/practices/page-sizes) ·
[Вимоги до цільового API](https://support.google.com/googleplay/android-developer/answer/11926878)
