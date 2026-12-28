# BWH Games

A small collection of browser games (2048, Block Blaster, Chick's Challenge, Hover,
Klondike Solitaire, Marble Sort, Math Horde, Parking Pickup, Tower Throwback) served from
`games.bherila.net`. Laravel 13 + Vite + React 19, with a server-side API for
authenticated cloud-saves.

## What's here

- `resources/js/games/**` — one Vite entrypoint per game, plus shared `_shared/` and
  `pwa/` code.
- `resources/views/games/**` + `resources/views/layouts/game.blade.php` — the Blade
  shells that mount each game's React entrypoint.
- `app/Services/Games`, `app/Models/{UserGameData,TowerSaveSlot}.php`,
  `app/Http/Controllers/Api/{GameDataController,TowerSaveController}.php` — the
  authenticated save API (`/api/games/...`).
- A handful of generic shared components (`@/lib/utils`, `@/fetchWrapper`,
  `@/components/{MainTitle,container}`, and six `@/components/ui/*` primitives).

## Route prefix

Routes are root-mounted — `/`, `/2048`, `/block-blaster`, `/chicks-challenge`,
`/hover`, `/klondike`, `/marble-sort`, `/marble-works`, `/math-horde`, `/parking-pickup`,
`/tower-defense`, `/tower-throwback` — with
no `/games` prefix. Route *names* use the `games.` prefix (`games.index`,
`games.2048`, ...), while the service worker and user-facing routes are rooted at `/`.
The API remains under `/api/games/...` as a namespaced API path.

## Auth

This app has its own `users` table and signs in through the identity provider over an
authorization-code flow with PKCE, configured by the `OAUTH_*` keys in `.env`.

Sign-in remembers the browser for one year, renewed on authenticated visits. Laravel's
remember cookie restores authentication after the ordinary idle session expires, so
`SESSION_LIFETIME` can remain short without making returning players sign in again.
Existing sessions gain the remember cookie on their next sign-in. Explicit sign-out
clears the cookie and rotates the server-side remember token. Clearing browser cookies
or returning after more than a year without a visit requires signing in again. Cookies
remain host-scoped, encrypted and HttpOnly, and use the session's HTTPS/SameSite settings.

Accounts bind to the provider's immutable `sub` claim, stored as
`users.oauth_provider` + `users.oauth_subject` — **never** to the email address. An
address is user-mutable and can be reassigned, so matching on one would orphan an
account when its owner changes theirs, and hand over the previous owner's saved games
when an address is reused. The provider does not assert `email_verified`, so there is
nothing that raises a matching address above an unverified claim.

### Account email

`/account` shows the signed-in account's email and lets its owner confirm or change it. A
confirmation link (60 minutes, single use, only a SHA-256 of its token stored) goes to the address
and only completes for the same signed-in account. A change notice goes to the previous address.
Asking for a link reveals nothing about whether another account holds the address: that is only
reported after the link is opened, and such a change is refused. Requests are limited to five an
hour per account. Changes and confirmations are written to the access audit (`account_email_changed`,
`account_email_verified`).

`email_verified_at` is set only by this confirmation. Once confirmed, the address belongs to
this application: sign-in keeps refreshing the name but no longer replaces the email with the
provider's. Unconfirmed addresses still follow the provider, which is also how delegated-access
placeholders are filled in on first sign-in. Accounts still bind to the provider's `sub`; a
confirmed address is the groundwork for linking further sign-in methods.

Mail is sent through Brevo's API in production: `MAIL_MAILER=brevo` (or `hybrid`, which falls
back to the SMTP relay) with `MAILER_DSN="brevo+api://<api key>@default"`. Locally `MAIL_MAILER=log`
writes messages to the log.

### Privacy page and account deletion

`/privacy` describes what is stored, the cookies and services involved, and how to delete an
account. It includes the California notice at collection, the no-sale/no-sharing statement with
Global Privacy Control, consumer rights, verification, authorized agents and the 45-day response
time. `/accessibility` is the accessibility statement, targeting WCAG 2.1 AA, with its known
limitations. Both are linked from every site page, and `/privacy` is the privacy policy link for
Google's consent screen.

Both pages end in one request form (`App\Services\Privacy\PrivacyRequests`). It emails
`PRIVACY_CONTACT`, which is never shown on the site, with the requester as reply-to, and
acknowledges receipt to the requester. Nothing is stored. It appears only when `PRIVACY_CONTACT`
is set and the mailer is not `log` or `array`. A hidden honeypot field and limits of five an hour
per IP and three a day per address keep it from being used to spam. `tests/e2e/site-accessibility.spec.ts`,
part of the always-run PWA browser job, checks the site pages (home, sign-in, account, privacy,
accessibility) against axe's WCAG 2.1 AA rules in light and dark. It also checks for exactly one
`main` landmark per page, since the layout provides it.

The account page can delete the signed-in account after the holder types `DELETE`
(`App\Services\Account\AccountDeletion`). Game saves, tower save slots, API tokens and database
sessions are deleted explicitly. Sign-in links, email requests and Mandarin practice history
cascade from the user row. An `account_deleted` audit row is kept with its user nulled and the old
id in metadata. Administrators are refused until their flag is revoked. A test pins every table
with a `user_id` column to a deletion decision, so a new table fails until it has one. Signing in
again later starts a new, empty account.

### Merging accounts

When a signed-in player opens the confirmation link for an address another account holds, the
outcome depends on that account. If it confirmed the address, the account page offers a merge:
opening the link proved control of that mailbox, and under the email rule that is control of the
account. The offer lasts 15 minutes in that session. If the other account never confirmed the
address, the change is refused, because the mailbox proves nothing about that account. Support
can merge by id with `php artisan users:merge <keep> <absorb>` (`--force` skips the prompt).

`App\Services\Account\AccountMerge` treats the absorbed account as a second device of the kept
one:

- **Sign-in methods** move across. Two identity-provider bindings or two Google links are refused
  rather than dropped, and an administrator is never absorbed.
- **Profile and level rows** combine through `GameDataMerger`, the same rules that settle two
  devices: best values win for metrics, and otherwise the newer row's fields win. The kept row
  gets a new revision so its devices re-read it.
- **In-level snapshots** keep the newer one, and a deletion tombstone never erases live progress.
- **Tower saves** move into free manual slots. On a clash the autosave keeps the newer one.
- **Mandarin practice events** move, except duplicates, and are numbered after the kept account's
  last event.

The merge is audited as `accounts_merged` with counts, then the absorbed account is deleted
through `AccountDeletion`, which records `account_deleted`.

### Google sign-in

"Continue with Google" appears on `/login` once `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are
set (authorized redirect URI `${APP_URL}/oauth/google/callback`, scopes `openid email profile`).
Google players never touch the identity provider, so they reach none of its other applications.

A Google account is bound by its `sub` in `user_identities`, one per games account. The first
sign-in resolves as follows:

| Google says the email is verified | Account with that email here | Result |
|---|---|---|
| no | any | refused |
| yes | none | new Google-only account, email confirmed |
| yes | confirmed on the account page | Google is linked to that account |
| yes | not confirmed | refused, with a pointer to confirm it first |

An unconfirmed address is never taken over, because the identity provider does not verify
addresses: only this application's confirmation link makes an email a key. Once linked, the
subject finds the account even if either address later changes. Links are audited as
`sign_in_method_linked`.

With provider identity enforcement on, a Google sign-in of an account bound to bherila ID is
checked with bherila ID first, and its session ends when that identity does; Google-only accounts
are unaffected. See [docs/provider-identity.md](docs/provider-identity.md), which also lists
every credential path and the cutover steps.

Administering needs more than the flag: the `administer` gate also requires that the session
signed in through the identity provider. A Google session, or one restored from the
remember-me cookie, is sent through the identity provider first (`identity-provider-session`
middleware on the admin pages and APIs). Signing out of a Google session is local.

### Linking an existing account

Rows copied across before OAuth existed carry an address but no subject, so no sign-in
can reach them: the first login tries to create a second account, collides with the
unique index on the address, and is refused with a 409 (with a redacted explanation in
the log). Sign-in deliberately will not resolve this itself. Confirm out of band that
the local row and the provider account are the same person, then link it once:

```bash
php artisan oauth:bind-subject <local-users-id> <provider-sub>
```

The command refuses to re-point an account that is already linked, and refuses to give
one subject to a second account. It is safe to re-run.

### Application administrators

`users.is_admin` marks an application administrator. Sign-in never sets it: every account,
including the very first one, starts as an ordinary player. It gates only operator surfaces
(the `administer` gate): queueing paid Mandarin audio generation (everyone else gets cache
hits only), the Mandarin audio QA page and the admin panel, in every environment. Everything
else an operator does here is an artisan command on the server.

```bash
php artisan users:admin grant  <local-users-id>
php artisan users:admin revoke <local-users-id>
php artisan users:admin list
```

The account is named by its exact numeric id, never by address. Grant and revoke are
idempotent and refuse an unknown id. Each change writes one row to the audit table (see
[Access audit](#access-audit)) and a line to the application log, by row id; a re-run that
changes nothing writes neither. Grant
refuses an account with no provider subject bound (link it first with `oauth:bind-subject`).

**Locally**, the same gate applies, so make your own development account an administrator:
sign in once through the identity provider (which creates the row and binds its subject),
then run `php artisan users:admin grant <your-local-users-id>` against your local database.
Make sure `.env` points at a local database first. For the browser end-to-end suite, grant
the flag to the account named by `E2E_USER_ID`. Feature tests use
`User::factory()->administrator()`.

**Last-administrator rule:** revoking is refused when it would leave no administrator who can
still sign in (one bound to a subject under the configured provider). Holders of the flag who
cannot sign in do not count, and revoking them is always allowed. The rule lives in
`App\Services\Admin\ApplicationAdministrators`; change the flag only through it
(`canRevoke()` to ask, `grant()`/`revoke()` to act).

**Admin panel** (`/admin`; the games page shows an "Admin" link to administrators only). Guests
are sent to sign in and other accounts get 403. It links to the identity provider's
user-management page for this application (`OAUTH_PROVIDER_URL` +
`/applications/<GAMES_DELEGATED_ACCESS_APPLICATION>/access`, shown only when both are set) and
to the audio QA page, and holds the Mandarin audio dashboard: counts by state, a filterable,
paginated list of every audio source in the published revision with a play button for ready
clips, and four paid actions, each idempotent and never re-queueing a clip that is already
queued or generating (`App\Services\Games\Mandarin\Audio\AudioOperations`):

| Action | Endpoint (`POST`, CSRF, 30/min per user) |
|---|---|
| Request one missing or failed source | `/api/admin/mandarin/audio/request` (`source`) |
| Regenerate one ready source | `/api/admin/mandarin/audio/regenerate` (`source`, `confirm=1`) |
| Request every missing source | `/api/admin/mandarin/audio/request-missing` (`confirm=1`) |
| Retry every failed source | `/api/admin/mandarin/audio/retry-failed` |

The list is `GET /api/admin/mandarin/audio` (`state`, `q`, `page`, `per_page`), which never
generates; the page refreshes it every few seconds while anything is queued or generating. Each
action that queues something writes one `mandarin_audio_requested` audit row (see
[Access audit](#access-audit)).

### Delegated access (managing accounts from the identity provider)

The identity provider's user-management page can list and search accounts here, create one for a
subject before its first sign-in, grant or revoke the administrator flag, and remove an account's
access, through `POST /application-access` (the auth package's delegated access contract,
version 3). This app is account-only: there are no workspaces. `App\Services\Admin\DelegatedApplicationAccess`
decides every request:

- Only an administrator who can sign in (bound under `OAUTH_PROVIDER`) may do anything, reads
  included. Nobody may change their own flag, and the last-administrator rule above still holds.
- A search matches part of the name or address, ignoring case, among the accounts the listing
  shows (bound under `OAUTH_PROVIDER`). Placeholder addresses of accounts not yet signed in to
  never match.
- Each account in a listing or read carries `provisioned_at`, when its row was created (by first
  sign-in or by provisioning). Sign-ins are not tracked, so first and last sign-in are not sent.
- A created account is bound to the exact subject with placeholder contact details, and first
  sign-in fills them in. An already-bound subject is refused, and no existing row is adopted.
- Removing an account's access clears its administrator flag, the only access managed here. The
  account, its sign-in binding and its game data stay. Removing yourself or the last administrator
  is refused (and not offered), and removing an account without the flag changes nothing.
- Each change writes an audit row (see [Access audit](#access-audit)) carrying the request's
  `jti` and the provider's `operation_id`, and is logged at info level with both and row ids.
- The package answers a retried change from its stored receipt instead of applying it again, and
  the provider can ask for that receipt after an uncertain answer. Receipts are kept 30 days.

It is off by default. To enable it:

1. Apply migrations (the deploy does), which creates the `bherila_auth_delegated_nonces` and
   `bherila_auth_delegated_receipts` tables. Changes are refused until the receipts table exists.
2. Set, in the server environment:

   | Variable | Value |
   |---|---|
   | `GAMES_DELEGATED_ACCESS_ENABLED` | `true`; the route answers 404 otherwise |
   | `GAMES_DELEGATED_ACCESS_ISSUER` | the provider's issuer; must equal `OAUTH_PROVIDER_URL` |
   | `GAMES_DELEGATED_ACCESS_ENDPOINT` | this endpoint's exact HTTPS URL, as the provider calls it |
   | `GAMES_DELEGATED_ACCESS_APPLICATION` | this app's key in the provider's registry |
   | `GAMES_DELEGATED_ACCESS_PUBLIC_KEYS` | `key-id\|/absolute/path/to/public.pem`, comma-separated |
   | `OAUTH_PROVIDER` | already set for sign-in; must be set explicitly |

3. Start read-only. Changes (provisioning, the flag and removal) are refused with 403 until
   `GAMES_DELEGATED_ACCESS_WRITES_ENABLED=true`. Unset it again to stop accepting changes without
   touching the provider.

Use one integration key for this application alone, never one shared with another
application. To rotate, list both keys, switch the provider to the new key id, then remove the
old one. A misconfigured key, issuer or provider refuses every request rather than falling back.
`php artisan bherila-auth:prune-delegated-nonces` deletes expired nonces and receipts older than
30 days. It is scheduled daily in `routes/console.php`, so it runs wherever the Laravel scheduler
(`schedule:run`) does.

### Access audit

Every change to who has an account here or who administers the application writes one row to
the auth package's audit table (`auth_audit_log`, or `bherila-auth.audit.table`), in the same
database transaction as the change: if the row cannot be written, the change is rolled back.
The row is written whatever `bherila-auth.audit.driver` is set to; that driver only governs
the package's own sign-in events. `App\Services\Admin\AccessAudit` writes it.

| Event | `auth_method` | Written when |
|---|---|---|
| `application_admin_granted` / `application_admin_revoked` | `console` | `users:admin grant` / `revoke` changes the flag |
| `delegated_access_changed` | `delegated` | the identity provider's user-management page changes the flag or removes access |
| `account_provisioned` | `delegated` | the identity provider's user-management page creates an account |
| `mandarin_audio_requested` | `session` | an administrator queues paid audio from the admin panel |

`user_id` is the account changed and `acting_user_id` the administrator who acted (empty from
the console). `metadata` holds `change`, `before` and `after`, plus the delegated request's
`jti` and `operation_id`, `administrators_remaining` on a revocation, and
`application_admin_requested` on provisioning. A delegated `change` is `administrator_granted`,
`administrator_revoked`, or `access_removed` when a removal cleared the flag. Provisioning an administrator writes two rows: the account, then the grant. No
address, subject or token is stored. A request that changes nothing writes no row.
`mandarin_audio_requested` rows name the administrator as both `user_id` and `acting_user_id`,
and their `metadata` holds `action` (`request`, `regenerate`, `request_missing`,
`retry_failed`), the exact `count`, `course_id`, `content_version`, and up to 50 source keys in
`sources` (`sources_truncated` says whether there were more).

The table comes from a migration (`2026_06_05_000000_create_auth_audit_log_table`, the
package's own, published) that creates it only when it is missing; the deploy applies it.

## Running locally

```bash
composer install
pnpm install
cp .env.example .env
php artisan key:generate
touch database/database.sqlite   # default local DB is sqlite
php artisan migrate

composer run dev   # runs php artisan serve + queue + pail + vite concurrently
```

## Testing

```bash
pnpm run type-check
pnpm run lint
pnpm run test                          # Jest (jsdom + node projects)

pnpm run build                         # required before PHPUnit (Vite manifest)
./vendor/bin/pint --test
php -d memory_limit=1G artisan test
```

E2E (Playwright) specs live under `tests/e2e/`; see `package.json`'s `test:e2e:*`
scripts. CI requires the PWA offline/account-cache suite and the desktop/mobile gameplay
suite (2048, Tower Throwback, Parking Pickup, Chick's Challenge, and Marble Works). Both feed
`Run Tests`, so a browser failure blocks deployment. `Browser Regression` also runs both
suites weekly on Monday and supports manual dispatch.

For focused or deployed-preview checks, use the `Tower Throwback Playwright`,
`Parking Pickup Playwright`, and `BWH Games PWA Playwright` workflows. Every local
browser server uses file sessions/cache. Only the PWA suite migrates and seeds its
isolated SQLite fixture; it never targets a deployed database. Reports, traces,
screenshots, and server logs are retained for seven days.

## Deployment

CI targets GitHub-hosted `ubuntu-24.04-arm` runners. Production is deployed to a
dedicated application directory and database, with credentials kept in the server
environment.

The deploy job uses a dedicated SSH key and pinned host keys from repository secrets.
It deploys only the games application and never includes the server environment file.

## Privacy

Keep credentials, account numbers, and other identifying information out of the
repository, commit messages, and CI configuration.

## auth-laravel v0.30 upgrade

Deploy and qualify the identity provider's v0.30-compatible release before this
application update. Package credential routes remain disabled, explicitly including
password confirmation. This application has no two-factor attempt table and sends
no local 2FA emails, so the package's optional link-secret migration is not copied.
An explicit `email_verified: false` provider identity is refused before account
creation; legacy providers omitting the claim retain their supported sign-in path.
Session password-hash checks retire sessions after the stored password changes.

Run focused tests locally; full tests, builds and static analysis run in required
CI on the candidate commit. The dependency refresh stays within existing stable
Composer and pnpm ranges except the deliberate auth-laravel minor adoption.

The dependency refresh also applies scoped patched versions for advisory-affected
transitives. deepmerge 4.3.1 has no published patched release; this repository carries the
same reviewed pnpm repair used by sibling applications, covering source, CommonJS
and UMD. `pnpm run test:dependency-security` tests the copy actually loaded by Jest,
including prototype-poisoning negative cases and normal configuration merging.
The upstream advisory can still name version 4.3.1; no advisory is ignored or dismissed.
