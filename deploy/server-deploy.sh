#!/usr/bin/env bash
# Безпечний деплой Failoria прямо на сервері (без простою під час збірки):
# 1) бекап БД → 2) збірка composer + npm у клоні (живий сайт працює) →
# 3) збереження попередньої версії → 4) заміна коду й міграції (кілька секунд) →
# 5) перевірка HTTP (при помилці — авто-відкат на попередню версію).
set -euo pipefail
umask 002

SRC="$(cd "$(dirname "$0")/.." && pwd)"
APP="${FAILORIA_APP:-/var/www/failoria}"
PREV="${FAILORIA_PREV:-/root/failoria-prev}"
OWNER="$(stat -c %U "$APP/vendor" 2>/dev/null || stat -c %U "$APP" 2>/dev/null || echo www-data)"

[ -d "$SRC/.git" ] || { echo "✗ $SRC — не git-клон" >&2; exit 1; }
[ -f "$APP/.env" ] || { echo "✗ Немає $APP/.env" >&2; exit 1; }

REV="$(git -C "$SRC" log -1 --format='%h %s')"
echo "→ Код: $REV | Папка: $APP | Власник: $OWNER"

# 1. Резервна копія бази даних
env_get() {
    grep -E "^$1=" "$APP/.env" | head -1 | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//' -e "s/^'//" -e "s/'$//"
}
DB_CONN="$(env_get DB_CONNECTION || true)"
DB_CONN="${DB_CONN:-mariadb}"
BACKUP="none"

if [ "$DB_CONN" = "sqlite" ]; then
    DB_FILE="$(env_get DB_DATABASE || true)"
    [ -n "$DB_FILE" ] || DB_FILE="$APP/database/database.sqlite"
    if [ -f "$DB_FILE" ]; then
        BACKUP="$(dirname "$PREV")/failoria-$(date +%F-%H%M).sqlite.gz"
        (umask 077; gzip -c "$DB_FILE" > "$BACKUP")
        echo "✓ Бекап: $BACKUP ($(du -h "$BACKUP" | cut -f1))"
    else
        echo "✓ Бекап: sqlite не знайдено, пропускаю"
    fi
else
    DB="$(env_get DB_DATABASE || true)"
    U="$(env_get DB_USERNAME || true)"
    P="$(env_get DB_PASSWORD || true)"
    H="$(env_get DB_HOST || true)"
    PORT="$(env_get DB_PORT || true)"
    BACKUP="$(dirname "$PREV")/failoria-$(date +%F-%H%M).sql.gz"
    DUMP_BIN="$(command -v mariadb-dump || command -v mysqldump || true)"
    if [ -n "$DUMP_BIN" ] && [ -n "$DB" ] && [ -n "$U" ]; then
        (umask 077; MYSQL_PWD="$P" "$DUMP_BIN" -h"${H:-127.0.0.1}" -P"${PORT:-3306}" -u"$U" --single-transaction "$DB" | gzip > "$BACKUP")
        if [ "$(stat -c %s "$BACKUP")" -lt 500 ]; then
            echo "✗ Бекап підозріло малий: $BACKUP — зупиняюсь" >&2
            exit 1
        fi
        echo "✓ Бекап: $BACKUP ($(du -h "$BACKUP" | cut -f1))"
    else
        echo "✓ Бекап: пропущено (mysqldump або параметри БД не задані)"
    fi
fi

# 2. Збірка у свіжому клоні (живий сайт продовжує працювати!)
install -m 600 "$APP/.env" "$SRC/.env"
trap 'rm -f "$SRC/.env"' EXIT
(
    cd "$SRC"
    export COMPOSER_ALLOW_SUPERUSER=1
    composer install --no-dev --no-interaction --prefer-dist --optimize-autoloader --no-progress
    npm ci --no-audit --no-fund --loglevel=error
    npm run build
)
[ -f "$SRC/public/build/manifest.json" ] || { echo "✗ Збірка не створила public/build/manifest.json — сайт не змінено" >&2; exit 1; }
rm -f "$SRC/.env"
echo "✓ Нову версію зібрано"

# 3. Збереження попередньої версії для швидкого відкату
CODE_EXCLUDES=(
    --exclude='/.git'
    --exclude='/.env'
    --exclude='/storage/'
    --exclude='/node_modules/'
    --exclude='/public/storage'
    --exclude='/bootstrap/cache/'
)
mkdir -p "$PREV"
rsync -a --delete "${CODE_EXCLUDES[@]}" "$APP/" "$PREV/"
echo "$BACKUP" > "$PREV/.db-backup"

# 4. Коротка заміна коду та міграції
STARTED="$(date +%s)"
(cd "$APP" && { php artisan down --render=errors.503 --retry=5 || php artisan down --retry=5; } >/dev/null 2>&1) || true

printf '%s\n' "$REV" > "$SRC/REVISION"
rsync -a --delete "${CODE_EXCLUDES[@]}" --exclude='/public/build/assets/' "$SRC/" "$APP/"
mkdir -p "$APP/public/build/assets"
rsync -a "$SRC/public/build/assets/" "$APP/public/build/assets/"

own_code() {
    find "$APP" \( -path "$APP/storage" -o -path "$APP/bootstrap/cache" \) -prune -o -exec chown -h "$OWNER":www-data {} + 2>/dev/null || true
}
own_code

cd "$APP"
mkdir -p bootstrap/cache
rm -f bootstrap/cache/*.php

apply() {
    php artisan package:discover --ansi >/dev/null 2>&1 || true
    php artisan migrate --force
    php artisan optimize:clear >/dev/null
    php artisan config:cache >/dev/null
    php artisan route:cache >/dev/null
    php artisan view:cache >/dev/null
    bash "$APP/deploy/fix-perms.sh" "$APP"
    PHP_VER="$(php -r 'echo PHP_MAJOR_VERSION.".".PHP_MINOR_VERSION;')"
    systemctl reload "php${PHP_VER}-fpm" 2>/dev/null || true
    systemctl reload nginx 2>/dev/null || true
    systemctl restart failoria-reverb 2>/dev/null || true
    php artisan up >/dev/null 2>&1 || true
}

if ! apply; then
    echo "✗ Помилка застосування міграцій/кешу — виконую авто-відкат" >&2
    bash "$SRC/deploy/rollback.sh"
    exit 1
fi

echo "✓ Сайт був закритий $(($(date +%s) - STARTED)) с"

# Оновлюємо mtime активних асетів, старі асети чистимо через 14 днів (щоб відкриті вкладки не отримували 404)
(cd "$SRC/public/build/assets" && find . -type f -print0) | (cd "$APP/public/build/assets" && xargs -0 -r touch)
find "$APP/public/build/assets" -type f -mtime +14 -delete 2>/dev/null || true

# 5. Перевірка працездатності сайту (HTTP 200)
APP_URL="$(env_get APP_URL || true)"
APP_URL="${APP_URL:-https://failoria.sbs}"
check_http() {
    curl -fsS --max-time 12 -o /dev/null "$APP_URL"
}
if ! check_http && ! { sleep 3; check_http; }; then
    echo "✗ Перевірка $APP_URL не пройшла — виконую авто-відкат" >&2
    bash "$SRC/deploy/rollback.sh"
    exit 1
fi

echo "✅ Готово! Сайт Failoria оновлено: $(cat "$APP/REVISION")"
echo "   Відкат за потреби: failoria-update rollback"
