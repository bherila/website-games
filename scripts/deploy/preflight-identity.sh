#!/usr/bin/env bash
# Fail before touching the live site if this runner cannot read release metadata.
# The current release may differ from the candidate. Do not warm its cache key.
set -euo pipefail

base=${DEPLOY_SITE_URL%/}
case "$base" in
    https://*) ;;
    http://127.0.0.1:*) [ "${DEPLOY_VERIFY_ALLOW_HTTP:-false}" = true ] || exit 2 ;;
    *) exit 2 ;;
esac

file=$(mktemp)
trap 'rm -f "$file"' EXIT
status=$(curl --silent --show-error --fail --connect-timeout 10 --max-time 30 \
    --header 'Cache-Control: no-cache' --output "$file" --write-out '%{http_code}' \
    "$base/deployment-identity.json?preflight=1")
if [ "$status" != 200 ] || ! jq -se '
    length == 1 and (.[0].source_commit | type == "string" and test("^[a-f0-9]{40}$"))
' "$file" >/dev/null 2>&1; then
    echo '::error::Public release metadata unavailable. Deployment stopped before maintenance.' >&2
    exit 1
fi
