#!/usr/bin/env bash
# Створює ключі підпису Failoria для Android. Запускає власник на своєму комп'ютері або в Google Cloud Shell.
#   bash make_keys.sh [тека]      типово ~/failoria-keys
# Результат — два сховища .jks і вісім файлів у теці secrets: назва файла — назва секрету на GitHub, вміст — його значення.
# Нічого нікуди не надсилає й не друкує. Теку не можна класти в Git чи чат.
set -euo pipefail
umask 077

out="${1:-$HOME/failoria-keys}"
command -v keytool >/dev/null || { echo "Потрібна Java (JDK): немає команди keytool." >&2; exit 1; }
if git -C "$(dirname "$out")" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  echo "Тека $out лежить у репозиторії. Вибери іншу: ключі не можна зберігати в Git." >&2
  exit 1
fi
if [ -e "$out" ]; then
  echo "Тека $out уже є. Не перезаписую: утрачений ключ не відновити." >&2
  exit 1
fi
mkdir -p "$out/secrets"

make_key() { # ім'я файла, початок назви секрету, псевдонім
  KEY_PASSWORD="$(head -c 24 /dev/urandom | base64 | tr -d '+/=\n')"
  export KEY_PASSWORD
  keytool -genkeypair -storetype PKCS12 -keystore "$out/$1.jks" -alias "$3" \
    -keyalg RSA -keysize 4096 -validity 10950 -dname "CN=Failoria, O=GCDEV Studio" \
    -storepass:env KEY_PASSWORD -keypass:env KEY_PASSWORD >/dev/null 2>&1
  base64 < "$out/$1.jks" | tr -d '\n' > "$out/secrets/$2_KEYSTORE_B64"
  printf '%s' "$KEY_PASSWORD" > "$out/secrets/$2_STORE_PASSWORD"
  printf '%s' "$KEY_PASSWORD" > "$out/secrets/$2_KEY_PASSWORD"
  printf '%s' "$3" > "$out/secrets/$2_KEY_ALIAS"
  # Перевірка: сховище відкривається тим самим паролем.
  keytool -list -keystore "$out/$1.jks" -alias "$3" -storepass:env KEY_PASSWORD >/dev/null
  unset KEY_PASSWORD
}

make_key app-release FAILORIA_APP failoria
make_key upload FAILORIA_UPLOAD upload

echo "Готово: $out"
echo "1. Збережи копію всієї теки у двох надійних місцях. Без app-release.jks гру не можна буде оновити."
echo "2. Додай вісім секретів на GitHub. Назва секрету — назва файла в $out/secrets, значення — його вміст."
