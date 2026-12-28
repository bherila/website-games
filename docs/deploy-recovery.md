# Recovering a deploy stranded in maintenance

Production deploys through `bherila/shared-cpanel-deployment` in atomic mode with
`failure-policy: maintenance` (`.github/workflows/ci.yml`). The deploy takes the
site into Laravel maintenance, migrates, selects the new release, runs the
Mandarin import commands, then runs `artisan up`. A failure between the
database-risk boundary and `artisan up` leaves the site returning **503 on every
path** on purpose, because the schema may no longer match the previous code.

Every later deploy then refuses with *"The selected application is already in
maintenance; refusing to change intentional operator state."* Nothing recovers
by itself, so a person has to.

## How you find out

- The **Production Health** workflow (`production-health.yml`) probes `/` and
  `/up` every 20 minutes. It opens one `production-down` issue when they have
  failed for about six minutes, and closes that issue when they serve again.
- The failed **CI** run's *Deploy to Production* job ends with
  `Deployment failed after the risk boundary; selected code remains in maintenance.`
  and lists `live_release`, `live_commit` and `live_state=maintenance`.

## Diagnose

1. Open the first failed deploy, not a later one that refused. In its log, find
   the last `start-action` before `##[error]`; that step is what failed.
2. Decide whether that step's work is safe to finish by hand:
   - **Migrations** are done if *Verify migrations completed* passed.
   - **Import dry runs** write nothing.
   - **Executed imports** are idempotent, so re-running them is a no-op.
3. `client_loop: send disconnect: Broken pipe` with exit 255 means the
   runner's SSH connection dropped. It is not an application error.

## Recovery after a failed live verification

For a completed, failed push to main where activation and the initial site health check
succeeded, review the failed HTTP probe, release identity and deployment log. Confirm the
candidate is safe to serve and that no operator has requested ongoing maintenance. Select
the numeric ID of the **Deploy to Production** job from the original failure. A run ID or
a later refusal to deploy will fail the checks.

```bash
gh workflow run restore-games.yml --ref main -f job_id="$job_id"
```

This dispatch requires the production environment. It checks the job and failure phase
against the Actions log, then checks the selected release, identity file, lock, maintenance
state and scheduler backup on the host. It refuses unexpected cron entries. It restores
the scheduler, runs Artisan up and verifies the public site. Check the workflow result,
the public home page and the release identity. If only the public probe failed, inspect
the live site before any further action. Do not repeat the recovery on a serving site.

Use manual recovery for earlier failures, missing logs or any guard that needs operator review.

## Recover manually

On the deploy host, inside the deploy directory (`deploy-dir` in `ci.yml`),
use the PHP binary and memory limit from the deploy log:

1. Re-run whichever `artisan-commands` lines from `ci.yml` did not complete,
   in order. The site stays in maintenance while they run.
2. If the deploy failed before *Run the atomic post-activation script*, run
   `php -d memory_limit=1G artisan mandarin:course:import --activate --no-ansi`,
   which is what `scripts/deploy/activate-mandarin-course.sh` runs. Do it while
   the site is still in maintenance. Nothing else publishes the staged course.
3. If the deploy log reports preserved cron at
   `~/.deployments/<deploy-dir>/recovery/<release>.cron`, restore those lines.
   It normally holds the `# JOB:games-laravel-scheduler` line. Save `crontab -l` to a
   backup file, edit a copy, install the copy with `crontab <file>`, and diff the
   result against the backup. Never pipe `crontab -l` into `crontab -`.
4. Run `php artisan up`.
5. Check that `/` and `/up` both return 200.
6. Run `scripts/deploy/verify-production.sh` from a checkout of the live
   commit. Set `DEPLOYMENT_MODE=atomic`, `DEPLOY_SITE_URL`, and set
   `DEPLOY_RELEASE_ID`, `DEPLOY_LIVE_RELEASE`, `DEPLOY_SOURCE_COMMIT` and
   `DEPLOY_LIVE_COMMIT` from the log, with `DEPLOY_LIVE_STATE=serving`.
7. Re-run the newest CI run on `main`, or push again, so the newest commit
   deploys normally.

If the failure was a migration, do not bring the old code up against the
new schema. Fix forward, or restore the schema deliberately first.

## Release identity checks

On 2026-12-28 the public identity URL returned HTML through the last retry,
about 55 seconds after the page checks passed. The same release verified during
recovery four minutes later. The logs did not identify the source of the HTML.

The deployment runner now requests the existing identity before calling the
deployment action. It expects one JSON object with a full commit ID. Temporary HTML,
network errors, HTTP 408, 429 and server failures get up to five attempts 15 seconds
apart. The log includes the status and response type. Redirects and malformed JSON
fail immediately. A failure
here leaves the existing site alone. Check the public endpoint and retry the
deployment after it recovers. Do not run the maintenance recovery for this case.

After activation, the public identity must match the exact candidate. If the
identity URL keeps returning HTTP 200 with an HTML content type, the default
retry window extends to about five minutes (51 attempts at six-second intervals).
An explicit `DEPLOY_VERIFY_ATTEMPTS` remains a hard limit. Other failures keep
the original budget. Diagnostics report the attempt count and response type
without printing response bodies.

## 2026-09-29 incident

- **What happened:** the audio import's object check ran for more than four
  minutes without output. Action v2.1.2 set no SSH keepalive, so the runner's
  idle connection was dropped and the site stayed in maintenance until
  2026-10-04.
- **The fix:**
  - action v2.2.1, which sends SSH keepalives;
  - one metadata request per object, with progress output and HTTP timeouts;
  - the Production Health workflow.

## 2026-10-25 and 2026-10-26 incidents

- **What happened:** twice, the deploy finished, ran `artisan up`, and then the
  production check read `/deployment-identity.json` as a 200 HTML page instead
  of the JSON file (`jq: parse error`). The finalizer put the site back into
  maintenance, and it returned 503 until recovered by hand. Minutes later the
  same request answered correct JSON. The paused scheduler cron line had to be
  restored too (`# JOB:games-laravel-scheduler`).
- **The fix (#156):** `scripts/deploy/verify-production.sh` retries each
  content check (identity, manifest type, Mandarin bootstrap) for about a minute
  before failing, sends `Cache-Control: no-cache`, and originally printed the first bytes of
  failed responses. See the updated release identity checks above.

## 2026-10-27 incident

- **What happened:** about a minute into the executed audio import, a hangup
  signal on the host killed PHP (`Hangup`, exit 129). The SSH session was still
  alive, so this was not the idle disconnect fixed in v2.2.1. The failure came
  after the risk boundary, so the site stayed in maintenance. The course
  activation in the post-activation script never ran, and the paused scheduler
  cron line had to be restored by hand.
- **The fix:**
  - action v2.5.0, which starts every remote step under `nohup`, so neither
    Artisan nor the hooks can be killed by SIGHUP;
  - recovery step 2 above, for failures that come before course activation.
