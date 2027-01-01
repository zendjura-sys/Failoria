#!/usr/bin/env bash
# Takes the update key from the secret FAILORIA_UPDATE_KEY (base64 of a PEM file) into a private file.
# Says what is wrong with it without ever printing it. "required" makes a missing key an error.
set -euo pipefail
if [ -z "${UPDATE_KEY:-}" ]; then
  message="No secret FAILORIA_UPDATE_KEY: see Valkyrie/docs/UPDATES.md, section about the key."
  if [ "${1:-}" = required ]; then echo "::error::$message"; exit 1; fi
  echo "::warning::$message This application will not take updates of the game."
  exit 0
fi
file="$RUNNER_TEMP/failoria-update.pem"
umask 077
if ! printf '%s' "$UPDATE_KEY" | tr -d ' \r\n' | base64 -d > "$file" 2>/dev/null; then
  rm -f "$file"; echo "::error::FAILORIA_UPDATE_KEY is not base64."; exit 1
fi
if ! openssl pkey -in "$file" -noout -text 2>/dev/null </dev/null | grep -q '^ED25519 Private-Key'; then
  rm -f "$file"; echo "::error::FAILORIA_UPDATE_KEY is not an Ed25519 private key in PEM."; exit 1
fi
[ -z "${GITHUB_ENV:-}" ] || echo "UPDATE_KEY_PATH=$file" >> "$GITHUB_ENV"
echo "The update key is fine."
