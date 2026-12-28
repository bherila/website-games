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
# Before maintenance, some runners have briefly received an HTML page instead
# of the identity file. Never follow redirects or accept a partial response.
for attempt in 1 2 3 4 5; do
    : > "$file"
    result=$(curl --silent --show-error --connect-timeout 10 --max-time 30 \
        --header 'Cache-Control: no-cache' --header 'Pragma: no-cache' \
        --output "$file" --write-out '%{http_code} %{content_type}' \
        "$base/deployment-identity.json?preflight=1") || result='000 unavailable'
    status=${result%% *}
    mime=${result#* }
    mime=${mime%%;*}
    case "$mime" in
        text/html|application/json|text/plain|unavailable) ;;
        *) mime=other ;;
    esac
    if [ "$status" = 200 ] && jq -se '
        length == 1 and (.[0].source_commit | type == "string" and test("^[a-f0-9]{40}$"))
    ' "$file" >/dev/null 2>&1; then
        echo "Validated public release metadata on attempt $attempt."
        exit 0
    fi
    echo "Release metadata unavailable on attempt $attempt (HTTP $status, $mime)." >&2
    case "$status:$mime" in
        200:text/html|000:*|408:*|429:*|5??:*) ;;
        *) break ;;
    esac
    if [ "$attempt" -lt 5 ]; then
        sleep "${DEPLOY_PREFLIGHT_DELAY:-15}"
    fi
done
echo '::error::Public release metadata unavailable. Deployment stopped before maintenance.' >&2
exit 1
