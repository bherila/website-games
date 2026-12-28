# Game Data Persistence

Authenticated game progress is stored in `user_game_data`. Anonymous players continue to use each game's versioned browser-storage format. The shared frontend adapter lives in `resources/js/games/_shared/gameDataPersistence.ts`; the backend row merge and optimistic-save behavior live in `app/Services/Games/`.

## Row Model

Each row is uniquely addressed by `(user_id, game, scope, slot)` and includes JSON `data`, a `revision`, and Eloquent timestamps. Active-save rows also retain an internal writer id/sequence and a clear tombstone so retries and out-of-order requests from one page stay idempotent without weakening cross-device conflict detection. Save-aware game pages receive tombstones as ordering metadata but never decode them as playable state; Game Select requests no save rows at all.

| Scope | Slot examples | Purpose | Reconciliation |
|---|---|---|---|
| `profile` | `default`, `inventory` | Global unlock/score watermarks and mutable power-up inventory | Progress metrics retain their maximum or best value; inventory follows the active save owner |
| `level` | `1`, `2`, or a stable Hover map id | One independently upsertable level/map result | Best stars, score, clear watermark, or lowest positive move count wins |
| `save` | `autosave` | A complete active-board JSON snapshot | Whole-document replacement guarded by an optimistic revision |

The API allowlists every supported game/scope/slot combination. Summary and level documents are limited to small JSON payloads; active snapshots have a larger limit. Completing a level sends its profile, level, inventory, and autosave-clear operations as one transactional batch so the completed result cannot be lost behind a racing snapshot deletion.

## Browser Behavior

- The authenticated page hydrates its requested games before mounting React. Game Select requests progress rows only, not active-board snapshots.
- A valid anonymous save is promoted only after its first successful authenticated write, then the local copy is removed.
- Authenticated API failures do not silently fall back to `localStorage`, which would create two competing sources of truth.
- Rapid active-board updates are coalesced and re-debounced between requests. Pending writes use a keepalive request when the page is hidden; same-page writer sequencing makes an overlapping lifecycle flush safe.
- A stale active-save revision stops that tab from writing the active save or mutable inventory and shows a reload warning. Monotonic best-score and level rows may still reconcile safely.
- Device-only preferences such as mute and colorblind mode remain local. Mute goes through
  `_shared/audio/muteStorage.ts`, which keeps each game's shipped key and format (`'1'`/`'0'` or
  JSON) and treats blocked or corrupt storage as sound on.

## Supported Games

The database adapter currently covers Chick's Challenge, Block Blaster, Marble Sort, Marble Works, Parking Pickup, Hover, Math Horde, Plate Escape, Tower Defense, 2048, Klondike, and Mandarin Quest's unit lessons. 2048 is the first score-only game here: it has no `level` rows at all, its `profile/default` row keys best score and highest tile per board size under monotonic metric names, and its `save/autosave` row holds the live board plus the remaining undo history. Tower Throwback is deliberately not registered in this adapter yet. Its existing concurrent-play guard remains the authority; a later integration can map each Tower save slot to a generic `save` row without changing this row model.

2048 preserves unreadable or newer-version active saves and pauses board input and autosaving until the player explicitly confirms a replacement. The recovery dialog keeps cancellation focused and waits for an account replacement to reach the server before starting play; failed or conflicting replacements retain browser recovery bytes. A consented account write may still sync after an offline failure, which the warning explains. Best-score rows and valid saved runs retain their existing behavior.

Klondike keeps stats per draw count in `profile/default` and stores a live game as its shuffled pack plus the moves played, which rebuild the table and the undo history. See `klondike.md`.

Mandarin Quest stores one `level` row for each unit (lessons finished, and right answers and days for each word) and the days played and words caught in `profile/default`. It has no `save` row: a lesson left half way resumes on the same device only. The story course keeps its own progress, described in `mandarin.md`.

Learning Mode stores its settings, points and cards here too, as if it were a game called `learning`. Every page that uses `mountPersistedGame` loads it. See `learning-mode.md`.

When adding another game, add its backend slug/slot allowlist, define versioned frontend row codecs, register only the definitions needed by each page, and cover anonymous promotion, malformed data, reconciliation, and concurrent-save behavior with tests.

### Interrupted levels on this device

Block Blaster, Chick's Challenge, Plate Escape, Marble Works, Math Horde and Hover keep a short-lived checkpoint under `bwh.run.v1` per game and account (or guest). Suspending or leaving the page captures the attempt, with a periodic backup while visible. Reopening the same game restores it. Selecting the game’s own exit or finishing the level ends the checkpoint. These attempts stay on this device. Campaign progress continues to use its existing cloud rows.

Chick's Challenge and Plate Escape reconstruct the board and undo stack by playing the recorded moves under the current rules. Marble Works restores the placed track in edit mode. Block Blaster validates the layout and restores moving bodies. Math Horde and Hover start paused and reset held controls. Hover replans the drone's route. Invalid checkpoints, changed layouts that cannot be replayed and unavailable storage leave the normal start screen usable.

## Installed app, offline play, and sign-in

The service worker caches game shells (network-first with a 3s timeout), `/build/assets/**`
and `/audio/games/**`, plus Mandarin's content-hashed speech at
`/media/games/mandarin/{asset}/{hash}.{ext}` (cache-first — the hash is the content digest,
so there is nothing to revalidate). A cached shell is rewritten to `authenticated: false`
with a blank CSRF token; `readAuthenticationContext` recognises `pwaCachedShell` and restores
the account from `LAST_AUTHENTICATED_USER_KEY`, so an offline player is still the right user.

**Every game is cached when the worker installs.** Cache names carry the deploy's commit, so
each update starts empty caches. Before a new worker takes over, `precacheEveryGame()` reads
`/build/manifest.json`, caches every game entry with the chunks, styles and emitted files
(fonts, sprite sheets, icons) it needs (`gameBuildAssets`, about 4 MB; the operator panel is
left out), and caches a sanitized
shell for every page in `GAME_SHELL_ROUTES`. So after any update every game opens offline, not
only the ones visited since. `tests/Feature/GamePwaTest.php` keeps `GAME_SHELL_ROUTES` in step
with the game routes. Mandarin's speech is still cached as it is played.

**Progress made offline syncs on reconnecting.** A signed-in player offline plays against the
account-scoped local shadow; the `online` event replays the queued writes through the normal
revision checks. `tests/e2e/games-pwa.spec.ts` covers both: every game, visited or not, opens
offline after installing, and a Plate Escape clear made offline reaches the account once the
browser is back online.

**Airplane Wi-Fi may have no internet access.** Games with shared account saves allow
four seconds for the game index, including its body. A timeout, a login page returned
instead of JSON, or a transient server error uses the same account-scoped copy as a
disconnected device. An authenticated API response reporting an expired session still
ends account mode. While offline, returning to the tab or a 30-second foreground retry
can restart sync even when the browser reports no network change. Write attempts have
a 12-second deadline and reuse the existing writer sequence when retried.

**Sign-out requires a reachable session.** The form first fetches the account game index
without saves or redirects and checks the session token. It drains pending game writes
before clearing the game caches and submitting the original provider logout form.
A failed preflight or sync keeps the form available and shows a reconnect message.

**Sign-in routes are never served from cache.** `/login`, `/logout` and `/oauth/*` are excluded
from the shell handler (`isAuthNavigation`). `/oauth/callback` is what establishes the session;
answered from the shell cache after the 3s timeout it would silently never run, leaving a
player on a games page that looks signed in only because the account id is still in local
storage.

Two things about an installed iOS app are worth knowing before promising anything in the UI:

- **Its storage is its own.** Cookies, local storage, IndexedDB and the service worker
  registration are all separate from Safari's. Nothing carries across, so a player must sign in
  again inside the installed app; only progress held on the server comes back.
- **OAuth leaves the manifest scope.** `/oauth/redirect` is a cross-origin 302 to the identity
  provider. Returning in-scope lands back in the app on Android; iOS behaviour around which
  browsing context receives the callback is worth testing on a real device before relying on it.

Installed apps are exempt from Safari's 7-day eviction of unused site data, which matters for
a player whose progress is waiting in an outbox.

### Checking downloads

Game Select asks the controlling service worker to check each route's sanitized HTML, linked build files, entry, shared imports, styles and translations. A missing game can be downloaded again from the catalog. The size shown is the cached app assets measured at installation or refresh. Spoken Mandarin clips are cached separately as they are played. A replacement worker will not take over with missing game pages or build dependencies. Refreshing downloads never resets player saves.

Mandarin Quest requires the published course for an offline start. The worker requests it without credentials and keeps only the public course payload. An offline launch reads the player’s existing account or guest partition and cannot request generation privileges from the cache. Speech still depends on the audio already saved and on available device voices.
