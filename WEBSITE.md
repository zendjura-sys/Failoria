# Failoria · публічний сайт

Використовуйте гілку `main`. Потрібні PHP 8.3+, Composer, Node.js 22.12+ та npm.
Встановіть залежності через `composer install` і `npm ci`. Створіть локальний
`.env` з `.env.example`, якщо його ще немає, та згенеруйте APP_KEY для нової інсталяції.
Для локальної роботи вкажіть APP_URL=http://127.0.0.1:8000, SESSION_DRIVER=file
і CACHE_STORE=file. Laravel обирає маршрути за хостом з APP_URL.
Запустіть `npm run build`, `php artisan test`, `php artisan serve`.

На сервері вкажіть APP_URL=https://failoria.sbs, APP_ENV=production, APP_DEBUG=false.
Корінь сайту — public/. Каталоги storage/ і bootstrap/cache/ мають бути доступні
для запису користувачеві www-data. На /app показуються доступні магазини та збірки.
До першого збереження налаштувань посилання APK береться з FAILORIA_ANDROID_URL.
В адмінці вкажіть версію та HTTPS-посилання. Файл, завантажений для платформи, має
пріоритет над URL. Перевіряйте підпис перед публікацією. Потрібні ext-zip для APK,
постійний локальний диск storage/app/private та ліміти PHP і вебсервера від 6 MiB.
Розмір частини 4 MiB, усього до 1 GiB. Версія стосується каталогу загалом.

## Ресурси

Графіка й тексти — Failoria, гілка game, версія 0.22. Логотипи з novel/game/gui/title,
портрети та сцени з novel/game/images, репліки з novel/story/01-prologue.txt.
Мод із novel/mods/lantern.zip. Походження ресурсів описано в docs/licenses.md гілки game.
Шрифти ShoreTitle (Forum) та ShoreText (Geologica) поширюються на умовах SIL OFL 1.1,
копії ліцензій у public/fonts. Ліцензія MIT на код не змінює ліцензій ресурсів.

## Портал

- /docs — інструкція для гравців, /wiki — пошук серед 19 навичок із novel/story/02-skills.txt.
- /community — вибір шести навичок із 18 стартових. Ідентифікатори передаються
  у фрагменті URL. Це не запис у базі й не імпорт персонажа до гри.
- /mods — приклад із двома фіналами, /developers — структура ZIP і формат сценарію.
- /rules — правила спільноти. /privacy та /terms — політика конфіденційності й умови використання. Реквізити з config/legal.php можна змінити через LEGAL_OPERATOR та LEGAL_EMAIL.

## Google

Для /account зареєструйте окремий вебзастосунок у проєкті Firebase GameCon.
У Firebase Authentication увімкніть Google і додайте failoria.sbs у Authorized domains.
Перенесіть публічні поля apiKey, authDomain, projectId та appId вебзастосунку
до FIREBASE_WEB_API_KEY, FIREBASE_AUTH_DOMAIN, FIREBASE_PROJECT_ID та FIREBASE_WEB_APP_ID.
Виконайте php artisan config:cache. Ці чотири поля доступні браузеру.
Не додавайте до них приватні ключі. Без конфігурації залишається гостьовий режим.

Поточна сесія Firebase існує на клієнті. Перед наданням доступу до захищених
функцій необхідно перевіряти ID-токени на сервері та окремо перевіряти права.
Сам стан React не підтверджує доступ до адмінки, збережень або публікації.

## Адмінка

На admin.failoria.sbs налаштуйте той самий public/ і додайте піддомен у Firebase
Authorized domains. У FIREBASE_ADMIN_UIDS вкажіть через кому лише UID адміністраторів
з Firebase Authentication. Після зміни виконайте php artisan config:cache.
Лише проєкт GameCon, Google через Firebase і підтверджена адреса допускаються
до захищеного /overview. Список UID перевіряється щоразу. Для відкликання прав
приберіть UID зі списку й оновіть кеш. Уже виданий ID-токен сам по собі чинний
до закінчення терміну дії. Не журналюйте Authorization.
Релізами керують адміністратори. Нові захищені маршрути додавайте до групи
FirebaseAdmin. Керування правами з браузера не ввімкнено.
