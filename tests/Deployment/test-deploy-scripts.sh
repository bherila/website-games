#!/usr/bin/env bash
set -euo pipefail

repository=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)
temporary=$(mktemp -d)
server_pid=
trap 'if [ -n "$server_pid" ]; then kill "$server_pid" 2>/dev/null || true; wait "$server_pid" 2>/dev/null || true; fi; rm -rf "$temporary"' EXIT

fail() {
    echo "FAIL: $*" >&2
    exit 1
}

home="$temporary/home"
candidate="$home/.deployments/games-laravel/releases/candidate"
stable_release="$home/.deployments/games-laravel/releases/old"
stable="$home/games-laravel"
mkdir -p "$candidate" "$stable_release" "$stable" "$temporary/bin" "$temporary/proc"
touch "$candidate/artisan" "$stable_release/artisan" "$stable/artisan" "$temporary/bin/php"
chmod +x "$temporary/bin/php"

# The production guard requires Linux procfs, GNU readlink -f and Bash mapfile.
# Keep every guard assertion on Linux; other hosts still run activation and HTTP probes.
if [ "$(uname -s)" = Linux ]; then
    make_process() {
        local root=$1 pid=$2 uid=$3 cwd=$4 executable=$5
        shift 5
        mkdir -p "$root/$pid"
        printf 'Name:\tfixture\nUid:\t%s\t%s\t%s\t%s\n' "$uid" "$uid" "$uid" "$uid" >"$root/$pid/status"
        printf '%s (%s) S 1 1 1 0 -1 0 0 0 0 0 0 0 0 0 0 0 1 0 %s 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0\n' \
            "$pid" "${executable##*/}" "${process_starttime:-1000}" >"$root/$pid/stat"
        ln -s "$cwd" "$root/$pid/cwd"
        ln -s "$executable" "$root/$pid/exe"
        printf '%s\0' "$@" >"$root/$pid/cmdline"
    }


    HOME="$home" DEPLOY_QUIESCE_PROC_ROOT="$temporary/proc" DEPLOY_QUIESCE_UID=123 \
        bash "$repository/scripts/deploy/assert-no-running-artisan.sh" \
        .deployments/games-laravel/releases/candidate "$temporary/bin/php" games-laravel >/dev/null

    mkdir -p "$temporary/sibling"
    make_process "$temporary/proc" 101 123 "$temporary/sibling" "$temporary/bin/php" php artisan queue:work
    HOME="$home" DEPLOY_QUIESCE_PROC_ROOT="$temporary/proc" DEPLOY_QUIESCE_UID=123 \
        bash "$repository/scripts/deploy/assert-no-running-artisan.sh" \
        .deployments/games-laravel/releases/candidate "$temporary/bin/php" games-laravel >/dev/null

    make_process "$temporary/proc" 102 123 "$stable" "$temporary/bin/php" php artisan queue:work
    if HOME="$home" DEPLOY_QUIESCE_PROC_ROOT="$temporary/proc" DEPLOY_QUIESCE_UID=123 \
        bash "$repository/scripts/deploy/assert-no-running-artisan.sh" \
        .deployments/games-laravel/releases/candidate "$temporary/bin/php" games-laravel >/dev/null 2>&1; then
        fail 'games-owned Artisan process was accepted'
    fi
    rm -rf "$temporary/proc/102"

    make_process "$temporary/proc" 103 123 "$home" "$temporary/bin/php" \
        php "$home/games-laravel/artisan" queue:work
    if HOME="$home" DEPLOY_QUIESCE_PROC_ROOT="$temporary/proc" DEPLOY_QUIESCE_UID=123 \
        bash "$repository/scripts/deploy/assert-no-running-artisan.sh" \
        .deployments/games-laravel/releases/candidate "$temporary/bin/php" games-laravel >/dev/null 2>&1; then
        fail 'games-owned Artisan process launched by absolute script path was accepted'
    fi
    rm -rf "$temporary/proc/103"

    touch "$temporary/bin/php8.5"
    chmod +x "$temporary/bin/php8.5"
    make_process "$temporary/proc" 104 123 "$stable" "$temporary/bin/php8.5" \
        php8.5 artisan queue:work
    if HOME="$home" DEPLOY_QUIESCE_PROC_ROOT="$temporary/proc" DEPLOY_QUIESCE_UID=123 \
        bash "$repository/scripts/deploy/assert-no-running-artisan.sh" \
        .deployments/games-laravel/releases/candidate "$temporary/bin/php8.5" games-laravel >/dev/null 2>&1; then
        fail 'games-owned Artisan process using the configured versioned PHP executable was accepted'
    fi
    rm -rf "$temporary/proc/104"

    touch "$temporary/bin/php8.4"
    chmod +x "$temporary/bin/php8.4"
    make_process "$temporary/proc" 105 123 "$stable" "$temporary/bin/php8.4" \
        php8.4 artisan queue:work
    if HOME="$home" DEPLOY_QUIESCE_PROC_ROOT="$temporary/proc" DEPLOY_QUIESCE_UID=123 \
        bash "$repository/scripts/deploy/assert-no-running-artisan.sh" \
        .deployments/games-laravel/releases/candidate "$temporary/bin/php8.5" games-laravel >/dev/null 2>&1; then
        fail 'games-owned Artisan process using a stale versioned PHP executable was accepted'
    fi
    rm -rf "$temporary/proc/105"

    retained_release="$home/.deployments/games-laravel/releases/retained"
    mkdir -p "$retained_release"
    touch "$retained_release/artisan"
    make_process "$temporary/proc" 106 123 "$retained_release" "$temporary/bin/php8.4" \
        php8.4 artisan queue:work
    if HOME="$home" DEPLOY_QUIESCE_PROC_ROOT="$temporary/proc" DEPLOY_QUIESCE_UID=123 \
        bash "$repository/scripts/deploy/assert-no-running-artisan.sh" \
        .deployments/games-laravel/releases/candidate "$temporary/bin/php8.5" games-laravel >/dev/null 2>&1; then
        fail 'games-owned Artisan process rooted in a retained release was accepted'
    fi
    rm -rf "$temporary/proc/106"

    make_process "$temporary/proc" 107 123 "$home" "$temporary/bin/php8.4" \
        php8.4 "$home/.deployments/games-laravel/releases/pruned/artisan" queue:work
    if HOME="$home" DEPLOY_QUIESCE_PROC_ROOT="$temporary/proc" DEPLOY_QUIESCE_UID=123 \
        bash "$repository/scripts/deploy/assert-no-running-artisan.sh" \
        .deployments/games-laravel/releases/candidate "$temporary/bin/php8.5" games-laravel >/dev/null 2>&1; then
        fail 'games-owned Artisan process from a pruned release was accepted'
    fi
    rm -rf "$temporary/proc/107"

    run_guard() {
        HOME="$home" DEPLOY_QUIESCE_PROC_ROOT="$temporary/proc" DEPLOY_QUIESCE_UID=123 \
            bash "$repository/scripts/deploy/assert-no-running-artisan.sh" \
            .deployments/games-laravel/releases/candidate "$temporary/bin/php" games-laravel \
            >/dev/null 2>"$temporary/guard.err"
    }

    # Replace one procfs file with a FIFO whose writer removes the process directory while the
    # guard is blocked reading it, then releases the original contents. The guard therefore
    # always observes the exit at exactly this point, whatever the scheduling or effective UID.
    exit_while_reading() {
        local directory=$1 file=$2 contents=$3 after=${4:-}
        rm -f "$directory/$file"
        mkfifo "$directory/$file"
        (
            exec 3>"$directory/$file"
            rm -rf "$directory"
            if [ -n "$after" ]; then "$after"; fi
            printf "$contents" >&3
            exec 3>&-
        ) &
        writer_pid=$!
    }

    finish_writer() {
        kill "$writer_pid" 2>/dev/null || true
        wait "$writer_pid" 2>/dev/null || true
    }

    make_process "$temporary/proc" 108 123 "$stable" "$temporary/bin/php" php artisan queue:work
    exit_while_reading "$temporary/proc/108" status 'Name:\tfixture\nUid:\t123\t123\t123\t123\n'
    run_guard || fail 'games-owned process exiting between status and cmdline aborted deployment'
    finish_writer
    [ ! -e "$temporary/proc/108" ] || fail 'status fixture did not simulate an exit'

    make_process "$temporary/proc" 109 123 "$stable" "$temporary/bin/php" php artisan queue:work
    exit_while_reading "$temporary/proc/109" cmdline 'php\0artisan\0queue:work\0'
    run_guard || fail 'games-owned process exiting between cmdline and cwd aborted deployment'
    finish_writer
    [ ! -e "$temporary/proc/109" ] || fail 'cmdline fixture did not simulate an exit'

    make_process "$temporary/proc" 110 123 "$stable" "$temporary/bin/php" php artisan queue:work
    rm -f "$temporary/proc/110/cmdline"
    if run_guard; then
        fail 'live process with an unreadable cmdline was accepted'
    fi
    grep -q 'Cannot inspect same-user PHP process 110' "$temporary/guard.err" \
        || fail 'live unreadable cmdline failed for the wrong reason'
    rm -rf "$temporary/proc/110"

    make_process "$temporary/proc" 111 123 "$stable" "$temporary/bin/php" php artisan queue:work
    rm -f "$temporary/proc/111/cwd"
    ln -s "$temporary/missing/working-directory" "$temporary/proc/111/cwd"
    if run_guard; then
        fail 'live Artisan process with an unresolvable cwd was accepted'
    fi
    grep -q 'Cannot inspect the working directory of Artisan process 111' "$temporary/guard.err" \
        || fail 'live unresolvable cwd failed for the wrong reason'
    rm -rf "$temporary/proc/111"

    reuse_pid_112() {
        process_starttime=2000 make_process "$temporary/proc" 112 123 "$stable" "$temporary/bin/php" \
            php artisan queue:work
        rm -f "$temporary/proc/112/cmdline"
    }
    make_process "$temporary/proc" 112 123 "$stable" "$temporary/bin/php" php artisan queue:work
    exit_while_reading "$temporary/proc/112" status 'Name:\tfixture\nUid:\t123\t123\t123\t123\n' reuse_pid_112
    run_guard || fail 'PID reused by a newer process after exit aborted deployment'
    finish_writer
    rm -rf "$temporary/proc/112"

    make_process "$temporary/proc" 113 123 "$stable" "$temporary/bin/php" php artisan queue:work
    rm -f "$temporary/proc/113/stat"
    if run_guard; then
        fail 'games-owned process without a readable stat file was accepted'
    fi
    rm -rf "$temporary/proc/113"

else
    echo "Skipping Linux-only process-guard fixtures on $(uname -s); activation and production-verification tests still run."
fi

activation_log="$temporary/activation.log"
printf '#!/usr/bin/env bash\nprintf "%%s\\n" "$*" >"%s"\n' "$activation_log" >"$temporary/bin/activate-php"
chmod +x "$temporary/bin/activate-php"
rm -rf "$home/games-laravel"
mv "$candidate" "$home/games-laravel"
HOME="$home" bash "$repository/scripts/deploy/activate-mandarin-course.sh" \
    games-laravel "$temporary/bin/activate-php" games-laravel
grep -Fx -- '-d memory_limit=1G artisan mandarin:course:import --activate --no-ansi' "$activation_log" >/dev/null \
    || fail 'activation command did not use the stable selected release'

mv "$home/games-laravel" "$home/games-laravel-selected"
ln -s games-laravel-selected "$home/games-laravel"
if HOME="$home" bash "$repository/scripts/deploy/activate-mandarin-course.sh" \
    games-laravel "$temporary/bin/activate-php" games-laravel >/dev/null 2>&1; then
    fail 'stable-directory activation accepted a symlinked application path'
fi

allocate_port() {
    php -d memory_limit=1G -r 'if (ini_get("memory_limit") !== "1G") { exit(1); } $s = stream_socket_server("tcp://127.0.0.1:0", $e, $m); $n = stream_socket_get_name($s, false); echo substr($n, strrpos($n, ":") + 1); fclose($s);'
}

start_server() {
    local scenario=$1
    if [ -n "$server_pid" ]; then
        kill "$server_pid" 2>/dev/null || true
        wait "$server_pid" 2>/dev/null || true
    fi
    port=$(allocate_port)
    rm -rf "$temporary/counters" && mkdir "$temporary/counters"
    VERIFY_SCENARIO="$scenario" VERIFY_COUNTER_DIR="$temporary/counters" php -d memory_limit=1G -S "127.0.0.1:$port" "$repository/tests/Deployment/fixtures/production-router.php" \
        >"$temporary/server.log" 2>&1 &
    server_pid=$!
    for _ in {1..50}; do
        curl --silent --output /dev/null "http://127.0.0.1:$port/up" && return
        sleep 0.05
    done
    fail "fixture server did not start for $scenario"
}

preflight() {
    DEPLOY_PREFLIGHT_DELAY=0 DEPLOY_SITE_URL="http://127.0.0.1:$port" DEPLOY_VERIFY_ALLOW_HTTP=true \
        bash "$repository/scripts/deploy/preflight-identity.sh"
}

verify() {
    DEPLOY_SITE_URL="http://127.0.0.1:$port" \
    DEPLOY_RELEASE_ID=release DEPLOY_SOURCE_COMMIT=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa \
    DEPLOY_LIVE_RELEASE=release DEPLOY_LIVE_COMMIT=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa DEPLOY_LIVE_STATE=serving \
    DEPLOYMENT_MODE=atomic DEPLOY_VERIFY_ALLOW_HTTP=true DEPLOY_VERIFY_RETRIES=0 DEPLOY_VERIFY_DELAY=0 \
        bash "$repository/scripts/deploy/verify-production.sh"
}

start_server success
(cd "$repository" && verify >/dev/null) || fail 'successful production fixture was rejected'

# The old release is expected before maintenance. Never require the candidate here.
start_server stale_deployment
preflight >/dev/null || fail 'preflight required the upcoming commit'
start_server transient_html:/deployment-identity.json
preflight >"$temporary/preflight.out" 2>"$temporary/preflight.err" || fail 'did not recover from temporary preflight HTML'
grep -q 'attempt 3' "$temporary/preflight.out" || fail 'did not require a valid JSON response'
grep -q 'HTTP 200, text/html' "$temporary/preflight.err" || fail 'preflight did not identify the response type'
for scenario in html_identity malformed_identity http_redirect:/deployment-identity.json; do
    start_server "$scenario"
    if preflight >/dev/null 2>&1; then
        fail "preflight accepted $scenario"
    fi
done

# A 200 with the wrong body right after maintenance passes once the real file answers (#156),
# and every content probe asks caches not to answer for the origin.
for path in /deployment-identity.json /manifest.webmanifest /api/games/mandarin/bootstrap; do
    start_server "transient_html:$path"
    (cd "$repository" && verify >/dev/null 2>"$temporary/verify.err") \
        || fail "transient HTML at $path was not retried: $(cat "$temporary/verify.err")"
done
# A fixed attempt budget still applies, including on HTML responses.
start_server transient_html:/deployment-identity.json
if (cd "$repository" && DEPLOY_VERIFY_ATTEMPTS=10 verify >/dev/null 2>"$temporary/verify.err"); then
    fail 'verification ignored the operator retry limit'
fi
grep -q 'after 10 attempts' "$temporary/verify.err" || fail 'unexpected retry count'

# curl transport retries are off here. The page check must retry the whole request.
start_server transient_forbidden
(cd "$repository" && verify >/dev/null 2>"$temporary/verify.err") \
    || fail "transient HTTP 403 was not retried: $(cat "$temporary/verify.err")"
grep -q '403' "$temporary/verify.err" || fail 'the transient failure was not exercised'

start_server cached_html_identity
(cd "$repository" && verify >/dev/null 2>"$temporary/verify.err") \
    || fail "verification did not bypass a cached identity page: $(cat "$temporary/verify.err")"

# A wrong body that persists still fails, and says what answered.
start_server html_identity
if (cd "$repository" && verify >/dev/null 2>"$temporary/verify.err"); then
    fail 'verification accepted an HTML identity page'
fi
grep -q 'Last response Content-Type: text/html' "$temporary/verify.err" \
    && ! grep -q '<!doctype html>' "$temporary/verify.err" \
    || fail "HTML failure should report the MIME type without logging the body: $(cat "$temporary/verify.err")"

grep -q 'after 51 attempts' "$temporary/verify.err" || fail 'identity extension was not bounded'

for scenario in stale_deployment wrong_mime stale_course preview_runtime endpoint_failure; do
    start_server "$scenario"
    if (cd "$repository" && verify >/dev/null 2>"$temporary/verify.err"); then
        fail "verification accepted $scenario"
    fi
    grep -q 'after 10 attempts' "$temporary/verify.err" || fail "unexpected extension for $scenario"
done

# Every redirect-following probe must refuse to leave HTTPS, even in the loopback HTTP
# fixture mode: that exception covers the configured base URL only, never a redirect.
redirect_paths=(/up / /mandarin /deployment-identity.json /manifest.webmanifest /api/games/mandarin/bootstrap)
for path in "${redirect_paths[@]}"; do
    start_server "http_redirect:$path"
    # Guard against a vacuous pass: a client that follows the redirect reaches a valid page.
    curl --fail --silent --location --output /dev/null "http://127.0.0.1:$port$path" \
        || fail "HTTP redirect fixture for $path is not followable"
    if (cd "$repository" && verify >/dev/null 2>"$temporary/verify.err"); then
        fail "verification followed an HTTP redirect from $path"
    fi
    grep -Eq 'Protocol "?http"? (not supported|(is )?disabled)' "$temporary/verify.err" \
        || fail "HTTP redirect from $path failed for the wrong reason: $(cat "$temporary/verify.err")"
done

start_server 'ftp_redirect:/deployment-identity.json'
if (cd "$repository" && verify >/dev/null 2>"$temporary/verify.err"); then
    fail 'verification followed a non-HTTP redirect'
fi
grep -Eq 'Protocol "?ftp"? (not supported|(is )?disabled)' "$temporary/verify.err" \
    || fail "non-HTTP redirect failed for the wrong reason: $(cat "$temporary/verify.err")"

echo 'Deployment script tests passed.'
