# Failoria · публічний сайт

Гілка сайту `failoria-account-mods`. Потрібні PHP 8.3+, Composer, Node.js 22.12+ та npm.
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
- /mods — публічний каталог і особиста бібліотека, /developers — структура ZIP і формат сценарію.
- /rules — правила спільноти. /privacy та /terms — політика конфіденційності й умови використання. Реквізити з config/legal.php можна змінити через LEGAL_OPERATOR та LEGAL_EMAIL.

## Облікові записи та бібліотека Failoria

Єдине джерело облікових записів — MariaDB сайту. PHP потребує pdo_mysql.
Зробіть резервну копію БД. Задайте DB_CONNECTION=mariadb, DB_HOST, DB_PORT,
DB_DATABASE, DB_USERNAME і DB_PASSWORD в локальному .env. Не відкривайте БД
для ігрових клієнтів. Запустіть php artisan migrate --force. Поточні облікові
записи іншого постачальника автоматично не імпортуються.

Працюють реєстрація та вхід за логіном і паролем, Discord OAuth2 (scope identify).
Зареєструйте точний callback https://failoria.sbs/account і задайте
DISCORD_CLIENT_ID, DISCORD_CLIENT_SECRET, DISCORD_REDIRECT_URI. Використовуйте
спільний CACHE_STORE=database для одноразового state. Вхід через Discord створює
новий профіль за ідентифікатором Discord. Щоб зберегти бібліотеку, спочатку
увійдіть за паролем і натисніть «Прив’язати Discord». Автоматичного об’єднання
за ім’ям або поштою немає. Не записуйте OAuth-параметри й Authorization до журналів.

На admin.failoria.sbs використовуйте цей самий public/ і вхід за паролем.
FAILORIA_ADMIN_IDS містить лише перевірені числові users.id через кому. Створіть
власний обліковий запис перед призначенням прав. Не вгадуйте ID. Після зміни
виконайте php artisan config:cache. Увімкніть HTTPS. Виключіть /api/failoria/
з кешу CDN. Токени Sanctum зберігаються у вкладці до доби. Авторизуйте гру
лише після звірки коду на обох екранах. Можна відкликати всі пристрої.

## Публікація модів

На сервері окремо розмістіть portal/compile_mod.py та novel/game/modkit.py
з game-g50, зберігши відносні шляхи поза public/. Задайте FAILORIA_MOD_COMPILER
як абсолютний шлях до compile_mod.py. Потрібні Python 3.10+, доступ до запуску
python3 із PHP, обмежений системний користувач і доступ до тимчасової теки.
Ліміт тіла POST для /api/failoria/catalog на проксі — 512 КіБ.
Власник завантажує ZIP через /mods. Приклад у /developers. Публікуються
тільки перевірені діалоги, вибори та ідентифікатори вбудованих фонів і звуків.
Спочатку оновіть компілятор з game-g50. Перевірте його командою
`python3 -IB "$FAILORIA_MOD_COMPILER" < public/example-mod.zip`.
Для власних фонів потрібен Pillow з WebP у середовищі python3 -I, для ефектів
потрібен ffmpeg у PATH процесу PHP. Перевірте під користувачем PHP:
`python3 -I -c "from PIL import features; assert features.check('webp')"` та
`ffmpeg -version`. Оновіть компілятор до версії з підтримкою власних ресурсів.
ZIP і сума розпакованих файлів обмежені 512 КіБ, результат — 110 КіБ (HTTP 413).
У story.media потрапляють лише нормалізовані дані WebP і PCM. Код і DLC заборонено.
Підтримуються до 32 модів у бібліотеці й 64 КіБ скомпільованого JSON на мод.
Для оновлення збережіть id і збільшіть ціле version. Видалення з публікації
залишає останню версію у наявних гравців. Для тестів використовуйте окрему
тестову БД з міграціями, FAILORIA_MOD_COMPILER і php vendor/bin/phpunit.

## Кадри локальної перевірки

[Акаунт](docs/screenshots/account.jpg) · [Каталог](docs/screenshots/catalog.jpg) ·
[Бібліотека на телефоні](docs/screenshots/catalog-mobile.jpg).
Тестовий приклад на локальній MariaDB. Бойовий сервер не змінювався.
