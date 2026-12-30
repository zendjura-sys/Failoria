# Failoria · публічний сайт

Використовуйте гілку `main`. Потрібні PHP 8.3+, Composer, Node.js 22.12+ та npm.
Встановіть залежності через `composer install` і `npm ci`. Створіть локальний
`.env` з `.env.example`, якщо його ще немає, та згенеруйте APP_KEY для нової інсталяції.
Для локальної роботи вкажіть APP_URL=http://127.0.0.1:8000, SESSION_DRIVER=file
і CACHE_STORE=file. Laravel обирає маршрути за хостом з APP_URL.
Запустіть `npm run build`, `php artisan test`, `php artisan serve`.

На сервері вкажіть APP_URL=https://failoria.sbs, APP_ENV=production, APP_DEBUG=false.
Корінь сайту — public/. Каталоги storage/ і bootstrap/cache/ мають бути доступні
для запису користувачеві www-data. Для появи кнопки Android у вікні «Про гру» та
внизу сторінки додайте HTTPS-посилання на офіційний реліз до FAILORIA_ANDROID_URL
й оновіть кеш конфігурації. Без посилання доступний лише фрагмент прологу.

## Ресурси

Графіка й тексти — Failoria, гілка game, версія 0.22. Логотипи з novel/game/gui/title,
портрети та сцени з novel/game/images, репліки з novel/story/01-prologue.txt.
Мод із novel/mods/lantern.zip. Походження ресурсів описано в docs/licenses.md гілки game.
Шрифти ShoreTitle (Forum) та ShoreText (Geologica) поширюються на умовах SIL OFL 1.1,
копії ліцензій у public/fonts. Ліцензія MIT на код не змінює ліцензій ресурсів.
