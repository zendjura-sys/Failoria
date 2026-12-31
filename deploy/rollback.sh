#!/usr/bin/env bash
# Миттєвий відкат Failoria до попередньої збереженої версії (/root/failoria-prev).
#   sudo bash /var/www/failoria/deploy/rollback.sh
# Дані БД не перезаписуються (міграції лише додають поля/таблиці); шлях до бекапу БД скрипт виведе в кінці.
set -euo pipefail
umask 002

APP="${FAILORIA_APP:-/var/www/failoria}"
PREV="${FAILORIA_PREV:-/root/failoria-prev}"

[ -f "$PREV/artisan" ] && [ -f "$PREV/public/build/manifest.json" ] && [ -d "$PREV/vendor" ] \
    || { echo "✗ Немає збереженої попередньої версії в $PREV" >&2; exit 1; }

OWNER="$(stat -c %U "$APP" 2>/dev/null || echo www-data)"
echo "→ Повертаю попередню версію: $(cat "$PREV/REVISION" 2>/dev/null || echo 'попередній реліз')"

(cd "$APP" && { php artisan down --render=errors.503 --retry=5 || php artisan down --retry=5; } >/dev/null 2>&1) || true
trap '(cd "$APP" && php artisan up >/dev/null 2>&1) || true' EXIT

rsync -a --delete-after \
    --exclude='/.git' \
    --exclude='/.env' \
    --exclude='/storage/' \
    --exclude='/node_modules/' \
    --exclude='/public/storage' \
    --exclude='/bootstrap/cache/' \
    --exclude='/public/build/assets/' \
    --exclude='/.db-backup' \
    "$PREV/" "$APP/"

mkdir -p "$APP/public/build/assets"
rsync -a "$PREV/public/build/assets/" "$APP/public/build/assets/"

cd "$APP"
mkdir -p bootstrap/cache
rm -f bootstrap/cache/*.php

php artisan package:discover --ansi >/dev/null 2>&1 || true
php artisan optimize:clear >/dev/null 2>&1 || true
php artisan config:cache >/dev/null
php artisan route:cache >/dev/null
php artisan view:cache >/dev/null

find "$APP" \( -path "$APP/storage" -o -path "$APP/bootstrap/cache" \) -prune -o -exec chown -h "$OWNER":www-data {} + 2>/dev/null || true
bash "$APP/deploy/fix-perms.sh" "$APP"

PHP_VER="$(php -r 'echo PHP_MAJOR_VERSION.".".PHP_MINOR_VERSION;')"
systemctl reload "php${PHP_VER}-fpm" 2>/dev/null || true
systemctl reload nginx 2>/dev/null || true
systemctl restart failoria-reverb 2>/dev/null || true

php artisan up >/dev/null 2>&1 || true

echo "✅ Повернуто попередню версію. Бекап БД перед останнім оновленням: $(cat "$PREV/.db-backup" 2>/dev/null || echo '—')"
