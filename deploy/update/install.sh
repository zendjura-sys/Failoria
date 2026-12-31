#!/usr/bin/env bash
# Одноразове налаштування на сервері (root): вмикає команду «failoria-update» і кнопку
# деплою в admin.failoria.sbs → «Оновлення сайту».
#
#   sudo bash deploy/update/install.sh <логін_або_ID_власника> [гілка]
#   sudo bash deploy/update/install.sh - [гілка]   — лише консольна команда, без кнопки у вебі
#
# Повторний запуск оновлює власника або гілку; якщо гілку не передано — зберігається поточна.
set -euo pipefail

[ "$(id -u)" = 0 ] || { echo "✗ Запустіть від root (через sudo)" >&2; exit 1; }

HERE="$(cd "$(dirname "$0")" && pwd)"
APP="${FAILORIA_APP:-/var/www/failoria}"
OWNER_ARG="${1:?Вкажіть логін або ID власника: sudo bash deploy/update/install.sh <login_or_id> [branch]}"
BRANCH="${2:-$(sed -n 's/^BRANCH=//p' /etc/failoria/update.conf 2>/dev/null || true)}"
BRANCH="${BRANCH:-failoria-site-redesign}"
REPO="${FAILORIA_REPO:-zendjura-sys/Failoria}"

[[ "$BRANCH" =~ ^[A-Za-z0-9._/-]+$ ]] || { echo "✗ Некоректна назва гілки: $BRANCH" >&2; exit 1; }
[[ "$REPO" =~ ^[A-Za-z0-9._-]+/[A-Za-z0-9._-]+$ ]] || { echo "✗ Некоректний репозиторій: $REPO" >&2; exit 1; }

if [ "$OWNER_ARG" != "-" ]; then
    OWNER_ID="$(cd "$APP" && php artisan failoria:owner "$OWNER_ARG" | tail -1)"
    [[ "$OWNER_ID" =~ ^[0-9]+$ ]] || { echo "✗ Не знайдено адміністратора: $OWNER_ARG" >&2; exit 1; }
fi

install -d -m 700 /etc/failoria
install -d -m 755 /var/lib/failoria-deploy /usr/local/lib/failoria

TOKEN_LINE="$(grep -E '^GH_TOKEN=' /etc/failoria/update.conf 2>/dev/null || true)"
{
    echo "REPO=$REPO"
    echo "BRANCH=$BRANCH"
    echo "APP=$APP"
    [ -n "$TOKEN_LINE" ] && echo "$TOKEN_LINE"
} > /etc/failoria/update.conf
chmod 600 /etc/failoria/update.conf

install -m 755 "$HERE/failoria-update" /usr/local/sbin/failoria-update
install -m 755 "$HERE/../rollback.sh" /usr/local/lib/failoria/rollback.sh

# Записуємо поточну ревізію, якщо її ще немає
if [ -d "$APP/.git" ] && [ ! -f "$APP/REVISION" ]; then
    git -C "$APP" log -1 --format='%h %s' > "$APP/REVISION" || true
fi

if [ -n "${SUDO_USER:-}" ] && [ "$SUDO_USER" != root ]; then
    RULE="$(mktemp)"
    printf '%s ALL=(root) NOPASSWD: /usr/local/sbin/failoria-update "", /usr/local/sbin/failoria-update rollback\n' "$SUDO_USER" > "$RULE"
    visudo -cqf "$RULE" || { rm -f "$RULE"; echo "✗ Не вдалося перевірити правило sudoers" >&2; exit 1; }
    install -m 440 -o root -g root "$RULE" /etc/sudoers.d/failoria-update
    rm -f "$RULE"
    echo "✓ Користувач $SUDO_USER може запускати failoria-update без пароля"
fi

if [ "$OWNER_ARG" = "-" ]; then
    echo "✅ Готово! Команди: failoria-update | failoria-update rollback | failoria-update log"
    exit 0
fi

printf '{"owner_id":%s,"repo":"%s","branch":"%s"}\n' "$OWNER_ID" "$REPO" "$BRANCH" > /var/lib/failoria-deploy/config.json
chmod 644 /var/lib/failoria-deploy/config.json

install -d -m 2775 -o www-data -g www-data "$APP/storage/app/deploy"

cat > /etc/systemd/system/failoria-update.service <<UNIT
[Unit]
Description=Failoria: оновлення сайту за запитом власника з адмінки
[Service]
Type=oneshot
Environment=HOME=/root
ExecStart=/usr/local/sbin/failoria-update --from-site
TimeoutStartSec=30min
UNIT

cat > /etc/systemd/system/failoria-update.path <<UNIT
[Unit]
Description=Failoria: очікування запиту на оновлення сайту
[Path]
PathExists=$APP/storage/app/deploy/request
[Install]
WantedBy=multi-user.target
UNIT

systemctl daemon-reload
systemctl enable --now failoria-update.path

echo "✅ Готово! Службу автодеплою увімкнено для власника UID #$OWNER_ID ($REPO @ $BRANCH)."
echo "   • В адмінці: https://admin.failoria.sbs → Оновлення сайту"
echo "   • У консолі: failoria-update | failoria-update rollback | failoria-update log"
