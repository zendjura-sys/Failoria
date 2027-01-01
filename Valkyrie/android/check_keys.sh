#!/usr/bin/env bash
# Перевіряє секрети підпису до довгої збірки й каже, який із них не підходить. Значень не друкує.
# Змінні: APP_* і UPLOAD_* — KEYSTORE_B64, STORE_PASSWORD, KEY_ALIAS, KEY_PASSWORD. Аргумент — APP або UPLOAD.
set -uo pipefail
umask 077
side="$1"
other=$([ "$side" = APP ] && echo UPLOAD || echo APP)
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
fail=0
bad() { echo "::error::$1"; fail=1; }
value() { local name="$1"; printf '%s' "${!name-}" | tr -d '\r\n'; }
opens() { # файл, пароль
  P="$2" keytool -list -keystore "$1" -storepass:env P >/dev/null 2>&1
}

for part in KEYSTORE_B64 STORE_PASSWORD KEY_ALIAS KEY_PASSWORD; do
  [ -n "$(value "${side}_$part")" ] || bad "FAILORIA_${side}_$part is empty."
  # Читаємо змінну напряму: $(…) мовчки відкидає переведення рядка в кінці.
  name="${side}_$part"
  raw="${!name-}"
  clean="${raw//[$'\r\n']/}"
  if [ "$part" != KEYSTORE_B64 ] && [ "$raw" != "$clean" ]; then
    echo "::notice::FAILORIA_${side}_$part ends with a line break. The build removes it."
  fi
  if [ "$part" != KEYSTORE_B64 ] && [[ "$clean" =~ [[:space:]] ]]; then
    bad "FAILORIA_${side}_$part contains a space."
  fi
done
[ "$fail" = 0 ] || exit 1

value "${side}_KEYSTORE_B64" | base64 -d > "$work/key" 2>/dev/null || bad "FAILORIA_${side}_KEYSTORE_B64 is not complete base64 text."
[ "$fail" = 0 ] || exit 1
store="$(value "${side}_STORE_PASSWORD")"
key="$(value "${side}_KEY_PASSWORD")"
if opens "$work/key" "$store"; then
  P="$store" keytool -list -keystore "$work/key" -storepass:env P -alias "$(value "${side}_KEY_ALIAS")" >/dev/null 2>&1 ||
    bad "FAILORIA_${side}_KEY_ALIAS: no such key in the keystore."
  [ "$store" = "$key" ] || bad "FAILORIA_${side}_KEY_PASSWORD differs from FAILORIA_${side}_STORE_PASSWORD. Keys made by make_keys.sh use the same one."
elif opens "$work/key" "$key"; then
  bad "FAILORIA_${side}_STORE_PASSWORD is wrong, FAILORIA_${side}_KEY_PASSWORD fits. Copy the second one into the first."
elif [ -n "$(value "${other}_STORE_PASSWORD")" ] && opens "$work/key" "$(value "${other}_STORE_PASSWORD")"; then
  bad "The keystore in FAILORIA_${side}_KEYSTORE_B64 opens with the ${other} password: APP and UPLOAD are swapped."
elif ! openssl asn1parse -inform DER -in "$work/key" >/dev/null 2>&1; then
  bad "FAILORIA_${side}_KEYSTORE_B64 is damaged or cut off."
else
  [ "$store" = "$key" ] && same="Both passwords are equal, so the keystore is likely from another run of make_keys.sh." || same="The two passwords also differ from each other."
  bad "FAILORIA_${side}_KEYSTORE_B64 is a whole file, but neither password fits it. $same"
fi
[ "$fail" = 0 ] && echo "Signing secrets ($side) fit each other."
exit "$fail"
