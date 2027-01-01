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

- /docs — інструкція для гравців, /wiki — галерея героїв, /wiki#all — пошук серед 19 навичок із novel/story/02-skills.txt.
  Галерея на головній та у Вікі використовує один компонент characters.jsx. Пози в public/art/poses
  скопійовані з novel/game/images/pose гри Failoria. Назви файлів та переклади задано в heroEmotions у copy.js.
- /account — бібліотека й збереження, безпека, особисті дані. Зміна імені не змінює логін.
  Посилання на адмінку залежить від can_admin у відповіді /me. Адмінка перевіряє доступ окремо.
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
Для POST /api/failoria/catalog дозволити 256 МіБ на кожному проксі та CDN.
У чинному location Nginx потрібні `client_max_body_size 256m;` та
`fastcgi_read_timeout 300s;` (для HTTP upstream — proxy_read_timeout).
У PHP-FPM встановіть post_max_size=260M, upload_max_filesize=256M,
max_input_time=300, max_execution_time=300 і достатній request_terminate_timeout.
Вхідний формат — сирий application/zip. Залишіть місце на диску для тимчасових
копій на кожен одночасний запит. Час компілятора обмежений 240 с.
Власник завантажує ZIP через /mods. Приклад у /developers. Публікуються
тільки перевірені діалоги, вибори та ідентифікатори вбудованих фонів і звуків.
Спочатку оновіть компілятор з game-g50. Перевірте його командою
`python3 -IB "$FAILORIA_MOD_COMPILER" < public/example-mod.zip`.
Для власних фонів потрібен Pillow з WebP у середовищі python3 -I, для ефектів
потрібен ffmpeg у PATH процесу PHP. Перевірте під користувачем PHP:
`python3 -I -c "from PIL import features; assert features.check('webp')"` та
`ffmpeg -version`. Оновіть компілятор до версії з підтримкою власних ресурсів.
ZIP до 256 МіБ, розпаковані файли до 300 МіБ разом, ресурс до 40 МіБ,
до 256 ресурсів. Компілятор з --pack пише WebP і PCM у приватний пакет.
JSON з індексом до 110 КіБ. Не відкривайте storage/app/private через вебсервер.
Зберігайте storage/app/private/mods між релізами разом із БД. Стара версія
пакета може залишитися після оновлення. Видаляйте лише об’єкти без посилань
у mods.story.pack.hash з урахуванням прихованих модів і поточних публікацій.
Код і DLC через каталог модів заборонено.
Підтримуються до 32 модів у бібліотеці й 64 КіБ скомпільованого JSON на мод.
Для оновлення збережіть id і збільшіть ціле version. Видалення з публікації
залишає останню версію у наявних гравців. Для тестів використовуйте окрему
тестову БД з міграціями, FAILORIA_MOD_COMPILER і php vendor/bin/phpunit.

## DLC

Перед оновленням API виконайте `php artisan migrate --force`. Для позначення
права використовується числовий ID користувача сайту. У storage/app/private/dlc
покладіть перевірений VEP1 bonus.vep та bonus.vea з таким вмістом:

```json
{"format":"Valkyrie DLC","version":1,"game":"failoria","id":"bonus","package":"bonus.vep"}
```

- `php artisan failoria:dlc 42 bonus` надає або оновлює доступ до цієї версії.
- `php artisan failoria:dlc 42 bonus --revoke` відкликає доступ.

Підставте реальний ID замість 42. Сервер зберігає копію VEP за SHA-256.
Поширюйте лише перевірені пакети студії. До 32 доповнень на акаунт,
до 256 МіБ кожне. Права перевіряються при завантаженні. Клієнт вимикає
відкликані доповнення після синхронізації в меню. Оплати не реалізовано.

## Firebase Auth та Аналітика

Для входу через Google (Firebase Auth) і веб-аналітики (Firebase Analytics)
задайте публічні змінні у `.env` (не комітьте їх у репозиторій):

```ini
FIREBASE_API_KEY=
FIREBASE_AUTH_DOMAIN=
FIREBASE_PROJECT_ID=
FIREBASE_STORAGE_BUCKET=
FIREBASE_MESSAGING_SENDER_ID=
FIREBASE_APP_ID=
FIREBASE_MEASUREMENT_ID=
```

Додайте `failoria.sbs` до **Authorized domains** у Firebase Console (Authentication →
Settings). Після входу на сайті ID-токен перевіряється на бекенді через RS256
(`POST /api/failoria/auth/firebase`), прив’язується до запису користувача у MariaDB
(`users.firebase_uid`) і видає стандартну сесію Sanctum.

## Оформлення модів і версія рушія

- `/mods` — Бібліотека модів для гравців (категорії `Сюжет`, `Інтерфейс (UI)`,
  `Персонажі`, `Системні можливості`, `Звук` + опціональний фільтр `18+`, вимкнений
  за замовчуванням).
- `/mods/{slug}` — повна сторінка мода з версією сумісності, залежностями та правами.
- `/mods/create` — студія оформлення сторінки мода й завантаження ZIP до 256 МіБ
  (`PUT /api/failoria/catalog/{slug}/page`, міграція `portal_meta`).
- `/developers` — портал розробників (ModKit, REST/Lua API, версія рушія Valkyrie).
- На `admin.failoria.sbs` версію гри та версію рушія Valkyrie (`engine_version`)
  можна оновлювати у розділі «Релізи та збірки», а моди модерувати через
  `POST /mods/{slug}/toggle`.

## Адмін-панель: Інтеграції та Налаштування системи (без редагування .env)

На `admin.failoria.sbs` доступні розділи **«Інтеграції»** та **«Налаштування системи»**
(`GET /settings`, `PUT /settings`, таблиця `portal_settings` із міграції):

- **Інтеграції:** Firebase Auth & Analytics (підтримує вставку готового `firebaseConfig`
  із Firebase Console з автозаповненням полів), Discord OAuth2 (Client ID, зашифрований
  Client Secret, Redirect URI, запрошення Discord у шапці сайту), ModKit (шлях до
  `compile_mod.py` і ліміт ZIP у МіБ) + діагностика стану на сервері.
- **Налаштування системи:** назва та SEO-опис порталу, мова за замовчуванням (`uk`/`ru`/`en`),
  режим технічних робіт (`maintenance_mode`), перемикачі реєстрації, сторінки `/app` та
  контенту `18+`, список `admin_ids` (із захистом від випадкового самоблокування
  поточного адміністратора), резервне APK-посилання та юридичні реквізити.
- Секрети (наприклад, `discord_client_secret`, `mail_password`) шифруються в БД за допомогою Laravel `Crypt`
  (`APP_KEY`) і ніколи не повертаються у відкритому вигляді в API. У `.env` достатньо
  один раз задати `APP_KEY`, `APP_URL` та доступ до БД MariaDB.

## Права доступу (RBAC), пошта та розсилки

- **Творець (`creator`, UID #1 `Monsory`):** автоматично отримує повний необмежений
  доступ до всіх розділів адмінки після міграції (`2027_01_02_000003_add_roles_email_and_broadcasts`),
  захищений від зняття прав.
- **Ролі та детальні дозволи:** у розділі **«Акаунти і права»** (`GET /users`, `PUT /users/{id}/access`)
  можна призначати ролі (`creator`, `admin`, `developer`, `moderator`, `player`) і точково
  вмикати дозволи (`overview`, `releases`, `mods`, `users`, `mail`, `integrations`, `settings`,
  `deploy`, `roles`), відкликати пристрої користувачів і переглядати журнал дій (`admin_audit_logs`).
- **Пошта та розсилки:** у розділі **«Пошта та розсилки»** (`GET /mail`, `POST /mail/test`,
  `POST /mail/broadcast`) налаштовується SMTP (із шифрованим паролем у БД), відправляється
  тестовий лист і розсилки обраним аудиторіям (`subscribed`, `all_email`, `staff`). Кожен лист
  містить автоматичне посилання відписки `/unsubscribe/{token}`, а гравець керує своїм e-mail і
  підпискою в профілі `/account` (`PUT /api/failoria/profile`).

## Хмарні збереження (G50.8), DLC-менеджер та Новини

- **Хмарні збереження (G50.8):** клієнт Valkyrie використовує `GET/PUT /api/failoria/device/saves/{profile}/{slot}`
  із `format_version`, `base_revision` та `sha256`. При розходженні ревізій сервер повертає `409 Conflict`
  із метаданими обох копій без перезапису новішої версії; при `resolution: keep_client|keep_server`
  друга копія зберігається у `cloud_save_backups` і може бути відновлена на `/account`.
- **Керування DLC в адмінці:** розділ **«Канал VEP і DLC»** (`GET /dlc`, `POST /dlc/grant`,
  `DELETE /dlc/{userId}/{slug}`) дозволяє видавати та відкликати права на VEP1-пакети без SSH.
- **Новини порталу:** розділ **«Новини та анонси»** (`GET/POST/PUT/DELETE /news`) публікує
  тримовні новини, які динамічно підвантажуються на головну сторінку через `GET /api/failoria/news`.

## Деплой через адмін-панель (systemd path-unit)

У каталозі `deploy/` реалізовано безпечний деплой без виконання shell-команд із PHP:

- Одноразове встановлення на сервері (від `root`):
  ```bash
  sudo bash /var/www/failoria/deploy/update/install.sh <логін_або_ID_власника> failoria-site-redesign
  ```
- Служба `failoria-update.path` стежить за файлом `storage/app/deploy/request`. Кнопка в
  `admin.failoria.sbs` → **«Оновлення сайту»** (після повторної перевірки пароля власника)
  записує туди лише слово `update` або `rollback`. Репозиторій і гілка зберігаються поза
  веб-коренем у `/etc/failoria/update.conf` (`chmod 600`).
- Деплой виконує: бекап БД → збірку `composer` + `npm` у свіжому клоні (сайт працює без простою)
  → збереження попередньої версії у `/root/failoria-prev` → коротку заміну коду й міграції →
  HTTP-перевірку (при помилці спрацьовує авто-відкат).
- Також доступно в SSH-консолі: `failoria-update`, `failoria-update rollback`, `failoria-update log`.

## Кадри локальної перевірки

[Завантаження ZIP на ПК](docs/screenshots/workshop1360.jpg) · [На телефоні](docs/screenshots/workshop390.jpg).

[Акаунт](docs/screenshots/account.jpg) · [Каталог](docs/screenshots/catalog.jpg) ·
[Бібліотека на телефоні](docs/screenshots/catalog-mobile.jpg).
Тестовий приклад на локальній MariaDB. Бойовий сервер не змінювався.
