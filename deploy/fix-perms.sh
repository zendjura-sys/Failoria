#!/usr/bin/env bash
# Права доступу Laravel для Failoria на проді:
# — storage/ і bootstrap/cache/: www-data:www-data, setgid (2775), без падінь Blade на touch();
# — storage/app/private/: обмежений доступ (моди, DLC, релізи).
#
#   sudo bash deploy/fix-perms.sh
#   sudo bash deploy/fix-perms.sh /var/www/failoria
set -euo pipefail

APP="${1:-/var/www/failoria}"
cd "$APP"

mkdir -p \
    storage/app/deploy \
    storage/app/private/dlc \
    storage/app/private/mods \
    storage/app/private/releases \
    storage/app/public \
    storage/framework/{cache,sessions,views} \
    storage/logs \
    bootstrap/cache

# Очищуємо скомпільовані Blade-шаблони від root/CLI, щоб PHP-FPM (www-data) не отримував touch(): Operation not permitted.
find storage/framework/views -type f -name '*.php' -delete 2>/dev/null || true

chown -R www-data:www-data storage bootstrap/cache
chmod -R ug+rwX storage bootstrap/cache
find storage bootstrap/cache -type d -exec chmod 2775 {} \;
chmod 750 storage/app/private storage/app/private/dlc storage/app/private/mods storage/app/private/releases 2>/dev/null || true

echo "✓ Права виставлено: storage/ і bootstrap/cache/ → www-data:www-data ($APP)"
