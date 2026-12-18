#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TMP_DIR="$(mktemp -d "${TMPDIR:-/tmp}/antidote-fresh-clone.XXXXXX")"

cleanup() {
  rm -rf "$TMP_DIR"
}
trap cleanup EXIT

echo "Cloning committed HEAD from $REPO_ROOT into $TMP_DIR..."
git clone --quiet --no-hardlinks "$REPO_ROOT" "$TMP_DIR"

cd "$TMP_DIR"

echo "Installing reproducible dependencies (zero .env, zero API keys)..."
env -u GEMINI_API_KEY -u VITE_SUPABASE_URL -u VITE_SUPABASE_ANON_KEY npm ci

echo "Running npm run verify:judge..."
set +e
env -u GEMINI_API_KEY -u VITE_SUPABASE_URL -u VITE_SUPABASE_ANON_KEY npm run verify:judge
STATUS=$?
set -e

if [ "$STATUS" -eq 0 ]; then
  echo "PASS"
else
  echo "FAIL (exit code $STATUS)"
fi

exit "$STATUS"
