#!/usr/bin/env bash
# Recover only the activated build whose external verification failed on 28 December.
# No other release, unfinished transaction, migration or course import can use this path.
set -euo pipefail
umask 077
release=f8ebee99244d-52240262508-1
commit=f8ebee99244d94beebfb064a11504467f347e9ee
control="$HOME/.deployments/games-laravel"
paused="$control/recovery/$release.cron"
php=/opt/cpanel/ea-php85/root/usr/bin/php
cd "$HOME/games-laravel"
check_release() {
    test ! -e "$control/deploy.lock"
    grep -Fxq "release=$release" .deploy-release
    grep -Fxq "commit=$commit" .deploy-release
    "$php" -r 'exit((json_decode(file_get_contents("public/deployment-identity.json"), true)["source_commit"] ?? "") === $argv[1] ? 0 : 1);' "$commit"
}
check_release
test -f storage/framework/down
test -f "$paused" && test ! -L "$paused"
"$php" -d memory_limit=1G artisan bherila-auth:provider-identity-cutover check --no-ansi
exec 9>"$HOME/.crontab-deploy.lock"
flock -w 120 9
check_release
backup=$(mktemp -d "$control/recovery/$release.before-up.XXXXXX")
crontab -l >"$backup/before"
# Restore only the scheduler line from the deployer's own paused copy.
test "$(awk 'NF {n++} END {print n+0}' "$paused")" -eq 1
grep -F 'games-laravel' "$paused" | grep -F 'schedule:run' | grep -F '# JOB:games-laravel-scheduler' >"$backup/scheduler"
if ! grep -Fxq -f "$backup/scheduler" "$backup/before"; then
    if grep -Fq 'games-laravel' "$backup/before"; then
        echo 'Unexpected existing Games cron entry. Refusing to replace it.' >&2
        exit 1
    fi
    cat "$backup/before" "$backup/scheduler" >"$backup/next"
    crontab -l >"$backup/current"
    cmp -s "$backup/current" "$backup/before"
    crontab "$backup/next"
    crontab -l >"$backup/after"
    cmp -s "$backup/next" "$backup/after"
fi
flock -u 9
check_release
"$php" -d memory_limit=1G artisan up --no-ansi
test ! -e storage/framework/down
echo 'Verified Games release, scheduler and maintenance state.'
