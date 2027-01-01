# Mandarin Quest

The page opens on the [unit lessons](#unit-lessons), which start from single characters and work
towards following Chinese shows. The earlier course, The Seven-School Supper, is below them on
the same home screen under "Earlier story lessons", and the rest of this document is about it
unless it says otherwise.

The story is a listening-first Mandarin course told as a ten-scene story. Served at `/mandarin`;
entry point `resources/js/games/mandarin/index.tsx`.

Shipped story design: `docs/games/mandarin-story-review.md` describes revision `1.1.0`,
its recurring characters, new scenes, listening-first reveals, and separate character practice.

Read next: `docs/games/mandarin-phase2-live.md` (historical local validation at `44c6986`), `docs/games/mandarin-phase1-handoff.md` (the UI pass and its
invariants), `docs/games/mandarin-asset-slots.md` (artwork slots).

Teaching redesign (#95) and rollout references include `docs/games/mandarin-skill-contract.md` (skills,
cards and the first retrieval loop) and `docs/games/mandarin-event-schema-v2.md` (event schema v2
and its rollout). Background: `mandarin-scheduler-audit.md`, `mandarin-pedagogy-digest.md`,
`mandarin-curriculum-map.md`.

## Unit lessons

A unit is three short lessons. Each teaches a few characters, has the player build words from
them and guess what those words mean, and ends in a scene that uses nothing new. The reading
practice shows a line for as long as a subtitle stays up, starting at four seconds. After some
units a "Try watching" goal links something real to watch, with the words to listen and look for.

- **Content** is `resources/data/mandarin/units.v1.json`, validated by `domain/units.ts`.
  `__tests__/units.test.ts` fails when a step uses a word before it is taught. It is separate from the immutable
  course revision, so adding a unit needs no publish and no recording has to exist before a
  deploy. Keep the text neutral: units prepare players for shows, and are not about one. Ids are
  stored in progress and must stay the same.
- **Sound is optional.** Every question can be answered in silence. A word or line is an audio
  source of kind `unit` (variant `normal`), played from its stored recording, else by the
  device's Mandarin voice, else its Hear button is not shown. Recordings are made like the
  course's: when an administrator plays one, or from the [audio dashboard](#audio-dashboard-admin-panel).
  Text the course already recorded in the same voice is reused.
- **Progress** goes through the shared game-data adapter under the slug `mandarin`: one `level`
  row for each unit and a `profile` row for the days played and the words caught while watching
  (`domain/unitProgress.ts`). A word becomes strong with four right answers over two different
  days. Unit answers are not practice events, so the scheduler never sees them.
- **Sound-alikes** tie a word to English: `sound.like` is what it sounds close to, and `sound.trick`
  is a picture that leads from that sound to the meaning. Every word that is not built from others
  has one. It is shown when the word is met and after a miss, and a question about the word offers
  the sound alone as a reminder. They are approximate and cannot carry the tone, so the pinyin or
  the meaning is always beside them, and the wording is "sounds a little like". When two words
  would share a sound (买 and 卖, 能 and 冷), say so in `note` or pick another sound.
- **Extras** (`tricks` on a lesson) are lines given away for their sound-alike when the lesson
  ends, such as 我的美人 for "watermelon". They are never asked, and are collected on the home
  screen. Most are common words, so teach them properly when a later unit has room: 爱, 买, 手, 狗,
  累, 慢, 书, 冷 and 谢谢 come first.
- **A miss costs nothing.** The question returns a few steps later (`domain/unitRun.ts`), and a
  lesson left half way resumes on the same device.

The Chinese has not been checked by a fluent speaker yet (#57).

## Prepare a review of the units and story course 1.2.0

Run `node scripts/mandarin-review.mjs` from the checkout root. Each run creates a
fresh directory under `~/mandarin-review` and prints its path. Keep completed files
private and outside Git. The worksheets contain IDs and blank fields only, with
manifest coverage for audio sources. A mapping does not establish playback or quality.

### Start with the current home screen

Use the unit worksheets for new players starting with **Who is it?** and **Tea for two**.
These lessons do not send events to the story scheduler. Keep the results separate
from the ten-scene trial, even if the same person plays both.

1. Open `unit-review.csv` alongside `resources/data/mandarin/units.v1.json`.
   The revision identifies this exact set of lessons. Copy it into each observation.
   The lesson column identifies the first lesson that uses an item. For each lesson,
   check question order, wrong choices, story continuity and the reading time allowed.
   Have a fluent speaker check each gloss and normal-speed pronunciation. Record
   whether the sound came from a recording, device speech or was unavailable.
   Flag cues that imply the wrong sound, tone or meaning. Check the bonus lines
   separately because collecting one does not test comprehension.
2. Use `unit-observations.csv` privately with a study label. Let a new player start
   without coaching. Record their first attempt before they tap a sound hint or hear
   a replay. Note whether they can assemble a word, read a timed subtitle and
   explain a new line. Record silence and the subtitle duration. A correct silent
   answer only gives evidence about reading. Check that a missed item comes back
   and the player can leave and resume.
3. Ask about an unprompted return and check recall after roughly one and seven
   days from practice. Record exposure to the same words elsewhere, including
   the optional viewing goal. Decide which cues or timings to revise before
   adding units. A single session cannot establish delayed recall.

### Review the earlier story separately

- For #57, open the item IDs in `resources/data/mandarin/foundations.v2.json`.
  Check scene continuity, naturalness, glosses, distractors, construction and recall
  cues. Audition mapped sources at both speeds for tones, pronunciation and prosody.
  Record pass, revise or blocked, the reason and recheck date. Some glossary entries
  have no separate clip. Use `reserved-review.csv` only with the reviewer and keep
  those items out of practice. Leave review flags unchanged until review is complete.
- For #58 and #103, use `observation-template.csv` with the
  [Gate C protocol](../mandarin-kickoff/04-evaluation-and-release-gates.md). Use a
  pseudonymous study label. Probe formulation before listening reveals the answer
  or use matched separate items. Record first attempts separately from help, replays
  and previous exposure. Schedule follow-ups around one and seven days from actual
  practice. Leave uncertain delays unclassified. Sync time alone cannot establish
  elapsed practice time. Summarize workload, motivation and limits before expansion.

## Release status and follow-ups

The teaching epic is [#95](https://github.com/bherila/website-games/issues/95).
The baseline report, scheduler audit, pedagogy digest and curriculum map shipped
in #108; review continuation and Hard-card graduation shipped in #109. Skill/card
design and the event migration plan are recorded in
[the skill contract](mandarin-skill-contract.md) and
[the v2 rollout](mandarin-event-schema-v2.md). The v2 server/client compatibility
work shipped in #114; the compatible recall release enables v2 by default, with
`MANDARIN_EVENTS_ADVERTISE_V2=false` available for rollback. It
preserves historical event payloads and listening schedules; the five-sentence self-rated recall loop ships in revision 1.2.0 after the compatible
client release. The 1.1.1 source remains as a legacy validation fixture. The multi-session learner trial remains outstanding.

Revision `1.1.0` shipped in [#54](https://github.com/bherila/website-games/pull/54)
at `e7251b6`; its [deployment run](https://github.com/bherila/website-games/actions/runs/34186230928)
completed successfully. It contains ten scenes, 20 nodes, 50 mastery targets,
100 listening exercises, five constructions and 20 reserved checkpoint items.
Revision `1.1.1` shipped the dedicated construction support chunk in
[#61](https://github.com/bherila/website-games/pull/61). Revision `1.2.0` adds five
self-rated recall exercises while retaining those learning counts, Chinese and content IDs.

Full-course Polly recordings and bucket-backed assets are shipped capabilities.
Production stages the course, strictly imports/verifies its audio manifest, then activates
that revision (`.github/workflows/ci.yml`). Playback uses pre-generated recordings with
provider generation disabled. Offline practice covers cached content and durable event
replay; it does not promise every unheard clip or a first visit will work offline.

Remaining work:

- [#57: fluent-speaker editorial and audio review](https://github.com/bherila/website-games/issues/57). Both course review flags remain false; asset/playback checks are not full language QA.
- [#58: multi-session learner trial](https://github.com/bherila/website-games/issues/58), before further course expansion.
- [#59: installed-iPhone OAuth verification](https://github.com/bherila/website-games/issues/59).

Guest progress import remains absent: `runtime/liveRuntime.ts` selects the bootstrap
account’s partition, and `adapters/previewStore.ts` keeps guest and account stores separate;
there is no import action in the current Mandarin runtime/API. This is an intentional
scope limit, not a broken sync promise or a committed feature. Sign-in never reassigns
guest events to an account. Any future deliberate import needs its own agreed design.

## Spoken recall (revision 1.2.0)

Five familiar construction sentences now have a “say it, then check” step. The cue
shows an English situation and meaning; Mandarin text and model playback appear
only after “Show answer” or “I don’t know”. The learner compares their attempt with
the recording and self-rates. A skipped or unfinished recording supplies no score.
This uses no microphone and makes no claim of machine-verified pronunciation.

Recall has its own utterance cards and cannot refresh listening schedules. Due
cards mix by due time; at most two new recall cards follow due work in a review
session. Recall intervals stay within seven days pending learner calibration.
The baseline report lists these claims separately from comprehension results and
excludes v2 retries from unaided accuracy. Existing Chinese, recordings, target IDs
and reserved checkpoint items are unchanged. The corpus retains all 314 assets
and now has 316 mappings for each of 1.1.1 and 1.2.0.

## Runtimes

| URL | Runtime | Data | Audio |
|---|---|---|---|
| `/mandarin` | live (`MANDARIN_RUNTIME`, default `live`) | Laravel API, account-partitioned local copy | lazily generated by the configured provider, cached forever |
| `/mandarin/preview` | mock, with `?scenario=` selector | `mandarin.preview.*` in the browser only | device-voice or simulated preview, never a fabricated ready URL |

The Blade shell stamps `data-runtime` from server config. Only an explicit `preview`
mounts the mocks, and `/mandarin/preview` returns 404 in production, so a live page can
never be switched to mocks from the URL.

## Product rules the code enforces

- **Teach before scoring.** Every node opens with a teaching screen before any question.
- **Audio → meaning, not reading.** Question text and pinyin stay hidden until the learner
  answers or asks for help. Help is allowed and recorded on the same opportunity. A retry
  after feedback has seen the answer and is therefore assisted, never unaided.
- **Every route to help is accounted for.** The header's Words button reaches the English
  meaning of every introduced word, so during an unanswered lesson or review question it
  confirms first and records `meaning` help on that opportunity; strict checkpoint items
  disable it until the item is answered. A question publishes itself through
  `registerAssessment` so the shell cannot hand out help behind its back.
- **Scenery yields to the task.** The diorama is decorative. On phones it collapses to a
  slim strip on lesson, review and checkpoint so the whole question fits, and the strip
  carries the scene number only — a node title or objective can disclose what an
  unanswered question is asking. From `lg` it is a side column and never competes.
- **Construction feedback names the mistake.** A wrong arrangement is marked per position
  and hinted from the target order (`domain/construction.ts`). Derived text only ever
  describes the sentence the learner heard; general grammar stays in the authored
  `explanation`, because one `correctTileIds` sequence is not evidence about Mandarin.
- **Honest audio states.** A source is `unavailable | queued | generating | ready | failed`
  plus the non-live `preview` state. Any answer without completed real audio is unscored.
- **One speech channel.** Navigation cancels speech, a new play interrupts the old one,
  stale callbacks are ignored, a rejected play promise yields a fresh Play control, and
  sound effects never play over speech.
- **Server grades.** The client sends what it showed and what the learner did; the server
  computes correctness and the Again/Hard/Good grade from the versioned course. At most
  one schedule-changing result per target every ten minutes; the rest is practice.
- **Story unlocks are not mastery.** Scene completion counts any resolved run.
- **Reserved items stay reserved.** Twenty checkpoint utterances appear only in the listening
  check after the last node.
- **Partitioned local state.** Preview data lives under `mandarin.preview.*`, live data
  under `mandarin.live.<account>.`; a sign-in never relabels queued events.

## Construction tile audio

`domain/constructionTiles.ts` maps each tile to its pinyin, gloss and the curated source a
tap plays. The mapping is written out rather than matched on Chinese strings at runtime,
which would attach a wrong recording silently instead of failing.

All 18 tiles have an allowlisted recording source. The three supporting chunks in `g04`
(请, 再, 一遍) use the `support` source kind, which resolves text from the versioned
`supportGlossary` without adding those words to the 50 scheduled mastery targets.

在这里 now uses the dedicated `support:at-here` chunk (normal and slow), introduced at
`s3n2`, with no terminal punctuation. Dialogue `05c` keeps its original `在这里。`
recording. This adds no mastery target or checkpoint exposure. See
[the support-audio record](mandarin-support-audio-handoff.md) and
[#56](https://github.com/bherila/website-games/issues/56). Full-course fluent-speaker
review, including chunk prosody, remains [#57](https://github.com/bherila/website-games/issues/57).

## Full screen and the address bar

Three different things, chosen by capability rather than by user agent:

| Situation | What the player gets |
| --- | --- |
| Element Fullscreen API present (Android, desktop) | A toggle in the header, plus one in Settings |
| Installed PWA (`display-mode: standalone`) | Nothing — already chrome-less |
| No API, not installed (iPhone Safari) | Settings explains Add to Home Screen |

The logic is the shared `_shared/useFullscreen`, which seven other games already use;
Mandarin renders its own button because it has its own palette rather than the site theme
tokens. **Safari on iPhone implements no Element Fullscreen API, so no web page can hide
the iOS address bar** — installing the PWA is the only route, which is why Settings carries
the instruction and why `/mandarin` is in the manifest's `shortcuts` (a game missing from
that list has no first-class path into an installed window).

`webkit-mobile-375` reports no fullscreen API, matching real iPhone Safari, so
`settings-fullscreen-webkit-mobile-375.png` shows the install advice and the desktop
capture shows the toggle. The two are committed side by side for exactly that contrast.

## Offline practice and the outbox

Every practice event is written to the outbox before it is sent and removed only when the
server acknowledges it, so a session played with no connection is kept rather than lost. It
is replayed on the next load, on the next append, and on the browser's `online` event.

Replay is safe by construction: `(user_id, client_event_id)` is unique and an identical
re-upload is answered `already_present`, which is not a rejection and so clears the entry.
A different payload under the same id is rejected as `conflict`.

A rejection that a resend can never fix (`PERMANENT_REJECTION_REASONS` in `domain/outbox.ts`:
`conflict`, `invalid_*`, `unknown_*`) moves the event out of the outbox into a dead-letter
list (`outbox-dead.v1`, newest 200 kept), and the save status shows how many answers were
not accepted. Every other rejection, including `unsupported_schema`, `sign_in_required` and
any reason code this client does not know, stays queued and is retried. See
`mandarin-event-schema-v2.md`, "Rejections".

The client also compares the server's `schedulerVersion` with its own `SCHEDULER_VERSION`.
When they differ (a tab left open across a deploy that changed the scheduler), the page asks
the learner to reload.

Uploads are chunked at `MAX_EVENT_BATCH` (`domain/outbox.ts`) because the API caps a batch at
`mandarin.events.max_batch`. An oversized replay is a permanent 422 — the backlog can only
grow — so `MandarinEventBatchTest` fails if the server limit is ever lowered past the client
constant.

Audio is cached by the service worker from `/media/games/mandarin/{asset}/{hash}.{ext}`, so a
line heard once stays playable offline. The whole corpus is ~2.3 MB across 314 assets.

## Backend layout (`app/Services/Games/Mandarin/`)

- `Course/` — `CourseValidator` (mirrors the TS validator), `CourseImporter` (immutable
  revisions, same payload no-op, different payload conflict), `CourseRepository`,
  `CourseIndex`.
- `Speech/` — `SpeechSynthesizer` interface; `NullSpeechSynthesizer`,
  `MacOsSpeechSynthesizer` (`say` + `afconvert`, zh_CN voice discovery, stable per-role
  voices), `PollyCliSpeechSynthesizer` (`aws polly synthesize-speech`, Zhiyu/neural/cmn-CN,
  SSML prosody for the slow variant) and `PollySdkSpeechSynthesizer` (the same service and
  the same recipe through `aws/aws-sdk-php`, for hosts without the AWS CLI). Subprocesses
  always get argument arrays.
- `Sfx/SfxRenderer` — the four UI cues as real PCM WAV from versioned recipes.
- `Audio/` — `AudioRecipe` (identity = provider settings + normalized text + template
  version; never the source id, role or user), `AudioAssetService` (claim by unique
  recipe hash, lease-fenced generation, validation, content-hashed storage, bounded
  retry, expired-lease recovery), `AudioValidator` (container magic + ffprobe duration),
  `AudioDeliveryService` (local media route with Range; temporary URLs for S3-style
  disks), `GenerationBudget` (daily characters, reserved atomically per attempt),
  `AudioMigrationService` (verified disk-to-disk moves behind `mandarin:audio:migrate`),
  `AudioManifestService` (portable export/import of the asset and source rows behind
  `mandarin:audio:export` / `mandarin:audio:import`).
- `Progress/` — `PracticeEventService` (append-only, idempotent, server-graded),
  `ProgressProjector` (unlocks + graded review log for the client scheduler).

Endpoints (`routes/api.php`): `GET /api/games/mandarin/bootstrap` (guests allowed),
`POST /api/games/mandarin/audio/resolve` (guests get cache hits only), `GET
/api/games/mandarin/audio/requests/{id}` (never enqueues), `GET /api/games/mandarin/progress`
and `POST /api/games/mandarin/events` (signed in). Media: `GET|HEAD
/media/games/mandarin/{asset}/{contentHash}.{ext}`.

## Commands

```bash
php -d memory_limit=1G artisan mandarin:course:import            # idempotent; default path from config
php -d memory_limit=1G artisan mandarin:course:import --stage    # import without switching live play yet
php -d memory_limit=1G artisan mandarin:course:import --activate # also select this exact revision for live play and rollback
php -d memory_limit=1G artisan mandarin:validate                 # validate + compare with the imported revision
php -d memory_limit=1G artisan mandarin:audio:doctor             # course / provider / storage / queue / ffprobe / budget / counts
php -d memory_limit=1G artisan mandarin:audio:warm --node=s1n1 --variant=both --dry-run
php -d memory_limit=1G artisan mandarin:audio:warm --node=s1n1 --variant=both --execute --sfx
php -d memory_limit=1G artisan mandarin:audio:warm --node=s4n2 --variant=both --support --dry-run
php -d memory_limit=1G artisan mandarin:audio:recover --dry-run  # then --execute
php -d memory_limit=1G artisan mandarin:audio:migrate --to=s3 --dry-run
php -d memory_limit=1G artisan mandarin:audio:migrate --to=s3 --execute [--limit=100] [--delete-source]
php -d memory_limit=1G artisan mandarin:audio:export resources/data/mandarin/audio-manifest.json [--disk=s3] [--all]
php -d memory_limit=1G artisan mandarin:audio:import storage/app/private/mandarin-audio.json --dry-run
php -d memory_limit=1G artisan mandarin:audio:import storage/app/private/mandarin-audio.json --verify-objects --execute
php -d memory_limit=1G artisan queue:work --queue=mandarin-audio
```

`mandarin:audio:migrate` moves already-generated objects onto another configured disk
(`local` → `s3` when a single host grows a second one). Nothing is regenerated and no
provider is called: keys are content-addressed, so a move is a copy, a read-back from the
target verified against `content_hash`, and then a conditional `UPDATE … WHERE id = ? AND
disk = <old> AND content_hash = <hash>` that changes only `disk`. The source object is kept
unless `--delete-source`, and then only after a verified move. A row whose source object is
missing or whose bytes no longer hash to `content_hash` is reported and left exactly where
it was — it is never marked ready on the target — and the run continues. An unknown `--to`
disk exits 1 without touching anything, and the command is idempotent, resumable and
`--limit`-able, so a large migration can run in bounded batches.

`mandarin:audio:warm --dry-run` computes each provider recipe without synthesizing it and
reports `ready`, `missing`, and whether the exact revision mapping exists. Supporting
glossary entries are included only with `--support`, so an ordinary full-course warm does
not unexpectedly expand from the scored corpus to all 21 context entries.

### Baseline report

```bash
php -d memory_limit=1G artisan mandarin:report:baseline [--since=2026-10-01] [--until=2026-10-31] [--course=mandarin-foundations] [--time-basis=accepted|client] [--json]
```

A read-only, anonymised snapshot of the practice log taken before mechanics change (issue #103, part of #58).
It writes nothing and needs no migration. Learners are printed as "Learner 1..N" in order of first activity,
plus an all-learners total; no user id, email, event id or session id appears in text or `--json` output.
`preview` mode is excluded everywhere. `--since`/`--until` limit which events are counted; earlier history
(prior exposure, previous scored response, an earlier Good) is still read from the whole log up to `--until`.

Learning measures use only the first response per learner/opportunity, with `attemptIndex` 0
when present. Legacy v1 responses are deduplicated by opportunity too. An unscored first
response still consumes the opportunity; retries cannot become comprehension, checkpoint,
delayed-recall, self-rating or lapse evidence, or establish an earlier Good. Responses before
`--since` still establish this history. Activity and help dependence count all responses,
including retries; the report does not rewrite events or change scheduling.
Legacy rows without an opportunity ID retain their existing counting rules; the report
does not infer an opportunity from a target or exercise ID.

Measures: (1) activity: distinct sessions, active days, first/last day, response events; (2) lesson/review
comprehension correct rate split unaided (no text/pinyin help, at most one normal play, no slow play),
replay-assisted (extra or slow plays, no text help) and text/pinyin-assisted, plus don't-know and skip counts;
(3) checkpoint responses split first exposure (unaided, no response or `checkpoint_exposure` for that exercise
in an earlier opportunity), replay-assisted, text-assisted and previously exposed (buckets are exclusive; previous
exposure wins, then text, then replay). The client logs `checkpoint_exposure` when an item is shown, under the
same opportunity as its answer, so that event does not make its own showing "previously exposed"; only the first
answer per opportunity is classified; (4) delayed recall: unaided correct rate for scored responses whose previous scored
response on the same target was 1 to under 7 days, or 7+ days, earlier; (5) help dependence: `help_revealed`
per 100 responses and the share of responses with text or pinyin help; (6) lapses: targets answered incorrectly after
an earlier Good (a correct answer with text or pinyin help is also graded Again, but is not counted as a lapse).

The additive `scheduler` block provides audit queries P1/P4/P6/P8 in both text and JSON:

- Eligible grade counts and Again reasons, separated by `listen.meaning` and `form.recall`.
  Incorrect listening answers are separate from helped-correct Again; recall misses are
  labelled self-report. Only the first response in an opportunity, with attemptIndex 0,
  server schedule eligibility and lesson/review mode enters these measures. Legacy v1
  responses are deduplicated too. Construction, checkpoint and extra practice are excluded.
- The next eligible response to the same learner's same skill/card, grouped by earlier
  grade, gap and the later answer's assistance. It reports sample counts and next-Good /
  next-Again rates. History before `--since` supplies the predecessor; the later response
  must be in the window. Gaps are <1 day, 1 to <7 days or 7+ days; a backwards untrusted
  client clock is a separate bucket, never delayed-recall evidence. Again does not always
  mean forgetting, and these rates are exploratory, not validated interval calibration.
- Counts of cards with at least four eligible first responses and no historical Good or
  Easy through `--until`, touched by an eligible result in the window. These are a possible
  re-teaching signal, not a leech diagnosis; recovered cards and different skills/learners
  are not conflated. No automatic suspension or scheduler change is made.
- Stored non-preview event-schema arrivals and accepted-minus-client sync lag: unparsed,
  future clock, <1 minute, 1 minute to <1 hour, 1 hour to <1 day and 1+ days. These count all
  stored events in the selected report window, not rejected requests or outbox retries.

No target/card identifiers are printed. Producing the report is tooling; #103 and #58
still require actual multi-session observations before deciding to stretch intervals or
expand the curriculum.

Time defaults to `accepted_at`, which includes sync delay for offline sessions (an offline session is stamped
when it uploads). `--time-basis=client` uses `clientOccurredAt`, labelled "client-reported, untrusted".

## Ship audio to production without a provider

Production is meant to serve a fully generated course with `MANDARIN_SPEECH_PROVIDER=null`
and `MANDARIN_GENERATION_ENABLED=false`: no AWS credentials, no speech bill, no queue
worker needed for playback. Copying the objects into the bucket is only half of that. A
cache hit needs two rows as well — a `mandarin_audio_assets` row (recipe hash → disk, key,
content hash, type, size, duration) and a `mandarin_audio_sources` row mapping the course
source to that recipe hash. `mandarin:audio:export` / `mandarin:audio:import` move them.

The checked-in manifest `resources/data/mandarin/audio-manifest.json` is the current
corpus: every utterance and target of `mandarin-foundations@1.1.1` in both variants, the
normal and slow support sources for 请, 再, 一遍, 吃, 很 and 在这里, and the four cues. Its 314 assets and
316 revision mappings were generated with Polly (Zhiyu, neural) and stored on the `s3`
disk under content-addressed keys. Regenerate it when the course or the voice changes:

```bash
# Locally, with a provider bound (polly-cli or polly-sdk) and generation enabled:
php -d memory_limit=1G artisan mandarin:audio:warm --node=<each node> --variant=both --execute --sfx
php -d memory_limit=1G artisan mandarin:audio:migrate --to=s3 --execute        # objects land on the bucket disk
php -d memory_limit=1G artisan mandarin:audio:export resources/data/mandarin/audio-manifest.json --disk=s3

# In production (the objects are already in the bucket; the disk needs read access to verify):
php -d memory_limit=1G artisan mandarin:course:import resources/data/mandarin/foundations.v1.json --stage
php -d memory_limit=1G artisan mandarin:course:import --stage
php -d memory_limit=1G artisan mandarin:audio:import resources/data/mandarin/audio-manifest.json --dry-run --verify-objects --strict --require-configured-course
php -d memory_limit=1G artisan mandarin:audio:import resources/data/mandarin/audio-manifest.json --verify-objects --execute --strict --require-configured-course
php -d memory_limit=1G artisan mandarin:course:import --activate
php -d memory_limit=1G artisan mandarin:audio:doctor
```

With no provider bound, `resolve` answers from the recorded source mapping: a mapped, ready
asset whose object is present is `ready` for guests and signed-in learners alike; anything
else is `unavailable / provider_unconfigured`, and nothing is claimed, enqueued, demoted or
re-pointed. With a provider bound, the provider's recipe identity governs as before, so
binding `polly-cli` or `polly-sdk` in production is a no-op for this corpus (same hashes)
and only matters once generation is enabled for new lines. Resolve still asks the disk
whether each ready object exists; on a bucket the app has no read key for, set
`MANDARIN_AUDIO_VERIFY_OBJECTS=false` so rows from a verified manifest are served from the
public URL directly (the media domain answers 404 for a missing object either way).

Timestamp columns in the Mandarin migrations are `dateTime`, not `timestamp`: MySQL and
MariaDB refuse a NOT NULL `timestamp` without a default under `NO_ZERO_DATE`, and give the
first such column an implicit `ON UPDATE CURRENT_TIMESTAMP` (migration `000004` repairs
`imported_at` on hosts that ran the original create).

The export leaves out ready assets that no course source maps to (a line regenerated with a
different voice leaves its old object orphaned); `--all` includes them. The manifest is
inert JSON: recipes, content-addressed keys, hashes, sizes and counts. It carries no
credentials, no URLs, no absolute paths and no audio bytes, and a `schemaVersion` plus a
sha256 over the canonical asset list so a truncated or edited file is refused.

Import rules, all covered by `tests/Feature/Mandarin/AudioManifestTest.php`:

- A ready row whose `content_hash` differs from the manifest's is **never** downgraded — it
  is reported as a conflict and left exactly as it is, so a stale manifest cannot un-publish
  newer audio.
- A row that is not ready (queued, failed, lease-expired) is refreshed to ready from the
  manifest's disk, key and metadata; an unseen recipe hash is inserted as ready.
- `--verify-objects` checks each object on its disk (presence and recorded size) before the
  row is marked ready, and skips the ones that do not check out.
- `--dry-run` writes nothing and prints insert/refresh/unchanged/conflict/missing counts with
  a few example recipe hashes. A second `--execute` is a no-op.
- `--strict` exits unsuccessfully when any asset or source mapping is skipped, so deployment
  cannot report success with an incomplete cache.
- `--require-configured-course` binds deployment to the exact configured revision and requires
  all of its utterance, primary-target and cue mappings before that revision can be activated.
- An unconfigured disk, a course revision that was never imported here, an object key that is
  not a relative storage key, or a digest mismatch all exit 1 before anything is written.

## Audio QA page

`GET /mandarin/qa` (`games.mandarin.qa`, application administrators only) is a server-rendered audition sheet for
the published revision: every utterance grouped by scene with its role, every target, each
with Chinese, pinyin, English, usage, a "reserved for the listening check" tag on the twenty
checkpoint lines, and — per `normal`/`slow` variant — either a plain `<audio controls>`
element for a ready object (with the asset's provider, voice and duration) or the honest
state (`queued`, `generating`, `failed: <code>`, `unavailable: <code>`). The header shows
the bound provider id, ready/pending/failed/unavailable counts and the revision's
`native_reviewed` / `audio_auditioned` flags as they actually are.

It resolves read-only, so opening it can never call a provider, enqueue a job or spend
budget; use `mandarin:audio:warm` to fill the cache. It carries `Cache-Control: no-store`,
needs no JavaScript, and returns 404 to anyone who is not an application administrator, in every environment (see
the README for granting the flag, locally too). Production additionally needs
`MANDARIN_QA_ENABLED=true`.

## Audio dashboard (admin panel)

`/admin` (administrators only; see the README) lists every audio source of the published
revision and of the unit lessons with the state of the asset that serves it: `ready`, `queued`, `generating`, `failed`,
`missing` (no asset under the current recipe) or `unavailable` (no recipe can be made). The
list reads asset rows only, never storage, and never generates
(`App\Services\Games\Mandarin\Audio\AudioCatalog`). From it an administrator can request a
missing or failed source, regenerate a ready one (after a confirmation; the clip is out of
service until the new one is ready), request every missing source (after a confirmation that
shows the count) or retry every failed one. A missing source is claimed through the same
resolver as playback and `mandarin:audio:warm`; a failed or ready row is re-queued by
`AudioAssetService::requeue()` with its attempts starting over. Nothing already queued or
generating is queued again, and speech is not queued while generation is disabled.

## Configuration (`config/mandarin.php`, `.env.example`)

| Variable | Default | Meaning |
|---|---|---|
| `MANDARIN_RUNTIME` | `live` | `live` or `preview` for `/mandarin` |
| `MANDARIN_SPEECH_PROVIDER` | `null` | `null`, `macos`, `polly-cli` (AWS CLI), `polly-sdk` (`aws/aws-sdk-php`); both Polly adapters share one recipe identity, so a cache generated with either is a hit for the other |
| `MANDARIN_GENERATION_ENABLED` | `false` | Off until explicitly enabled; cache hits and SFX still work |
| `MANDARIN_MEDIA_DISK` | `local` | Disk for **new** audio objects (`mandarin:audio:migrate` moves existing ones) |
| `AWS_URL` | unset | Public base URL of the media bucket (e.g. `https://games-assets.bherila.net`); when set, ready clips are served from it directly instead of presigned URLs |
| `MANDARIN_AUDIO_VERIFY_OBJECTS` | `true` | Check a ready row's object exists before serving it. `false` trusts ready rows on a disk with a public `url` (an imported, verified corpus on a bucket the app holds no read key for); local disks are always checked |
| `MANDARIN_QA_ENABLED` | `false` | Serve `/mandarin/qa` in production (to administrators only) as well as elsewhere |
| `MANDARIN_DAILY_CHARACTER_BUDGET` | `20000` | Characters per day across all attempts |
| `MANDARIN_POLLY_PROFILE`, `MANDARIN_POLLY_REGION` | unset, `us-east-1` | Profile / region for both Polly adapters (the CLI's chain or the SDK's default credential chain); no keys in `.env` |
| `MANDARIN_MACOS_VOICE_GUIDE` etc. | unset | Optional explicit role → voice overrides |
| `MANDARIN_AUDIO_QUEUE` | `mandarin-audio` | Queue name for generation jobs |

Lease (`mandarin.audio.lease_seconds`, 90s), job timeout (lease − 10s) and the database
queue's `retry_after` (90s) are aligned so a recovered attempt never overlaps a live one.

## Run it locally with real speech (macOS)

```bash
pnpm run build
mkdir -p storage/app/private
# every artisan/serve command below with the same environment; --no-reload forwards it to the PHP server
export APP_ENV=local DB_CONNECTION=sqlite DB_DATABASE=$PWD/database/database.sqlite SESSION_DRIVER=file \
  CACHE_STORE=database QUEUE_CONNECTION=database MANDARIN_RUNTIME=live \
  MANDARIN_SPEECH_PROVIDER=macos MANDARIN_GENERATION_ENABLED=true MANDARIN_MEDIA_DISK=local
php -d memory_limit=1G artisan migrate
php -d memory_limit=1G artisan mandarin:course:import
php -d memory_limit=1G artisan mandarin:audio:doctor
php -d memory_limit=1G artisan mandarin:audio:warm --node=s1n1 --variant=both --execute --sfx
php -d memory_limit=1G artisan queue:work --queue=mandarin-audio &      # keeps generating lazily
php -d memory_limit=1G artisan serve --no-reload
# open http://127.0.0.1:8000/mandarin  (plays warmed lines; only an administrator's session generates the rest)
```

`artisan serve` without `--no-reload` forwards only an allowlist of variables to the PHP
server; with an empty `$_ENV` (the default `variables_order=GPCS`) the whole shell
environment still reaches it, but pass `--no-reload` so the behaviour does not depend on
php.ini.

## Validation

Standard repo gates plus:

```bash
pnpm run test:e2e:mandarin                      # preview journeys + visuals (live spec skips)
MANDARIN_LIVE_E2E=1 E2E_AUTH_TOKEN=… pnpm run test:e2e:mandarin   # also the live spec, against APP_ENV=e2e
```

The manual workflow `.github/workflows/mandarin-playwright.yml` runs the preview suites on
Chromium and WebKit; CI has no speech provider, so the live spec skips there.

## Boundary and splitting

Mandarin is the only game with a backend of its own, and it lives in this repository for now.
The rule that keeps a later split mechanical is: **Mandarin code may use shared code, but shared
code must not reach into Mandarin** (issue [#94](https://github.com/bherila/website-games/issues/94)).

### Mandarin-owned

| Area | Where |
|---|---|
| Front end | `resources/js/games/mandarin/` and `resources/js/admin/mandarin/` (everything below them) |
| Backend | `app/Services/Games/Mandarin/`, `app/Models/Mandarin/`, `app/Http/Controllers/Api/Mandarin/`, `app/Console/Commands/Mandarin/`, `MandarinQaController`, `MandarinAudioAdminController` |
| Routes | `routes/mandarin.php`, loaded by `App\Providers\MandarinServiceProvider` (which also owns the container bindings). `routes/web.php` and `routes/api.php` hold no Mandarin lines |
| Config and data | `config/mandarin.php`, `resources/data/mandarin/`, the `MANDARIN_*` variables in `.env.example` |
| Tests | `tests/Feature/Mandarin/`, `tests/Unit/Mandarin/`, `resources/js/games/mandarin/__tests__/`, `resources/js/admin/mandarin/__tests__/`, `tests/e2e/mandarin.*` |
| Pipeline | `.github/workflows/mandarin-playwright.yml`, `scripts/deploy/activate-mandarin-course.sh`, and the `mandarin:*` commands in the `deploy` job of `ci.yml` |
| Migrations | the `*mandarin*` files in `database/migrations/`. They stay in the shared folder (moving migration files under a live database needs its own plan); they are Mandarin-owned and the tables they create are `mandarin_*` |

### Shared, and the seams into Mandarin

- **Routes.** `routes/mandarin.php` sits outside the groups `bootstrap/app.php` gives the shared route files,
  so it applies the same `web` group, and `api` group plus `/api` prefix, itself. Route names, URIs, middleware
  and rate limits are pinned by `tests/Feature/Mandarin/MandarinRoutesTest.php`; change that test deliberately
  or not at all.
- **Game-select card.** `gameCatalog.ts` knows no game by name beyond its own list and exposes `registerGame()`.
  `game-select/registerGames.ts` adds Mandarin's card, defined in `game-select/mandarinCatalogEntry.ts`, the
  one game-select module that imports from `games/mandarin`.
- **Service worker.** `pwa/serviceWorkerPolicy.ts` has no import from Mandarin. It matches the media URL shape
  `/media/games/mandarin/{asset}/{hash}.{ext}` as a plain string pattern. Each game may publish static URLs through an
  `assets/offlineImages.ts` module. The worker discovers these at build time. Mandarin lists both
  the versioned artwork and the fallback SVGs from its visual registry.
- **Admin panel.** `AdminPage.tsx` has one import from `admin/mandarin/index.ts`. That module owns
  the audio dashboard, HTTP adapter and audio contracts; the shared panel owns user management only.
  The existing server payload and endpoints are unchanged. `AdminPanelController` delegates to
  `MandarinAudioAdminController`.
- **What Mandarin may use freely:** `@/lib/utils`, `games/_shared`, `App\Models\User`, `Controller`.

### The CI guard

`scripts/check-mandarin-boundary.mjs` runs in the Frontend Static Checks job. It fails when a file outside
the game or admin Mandarin module imports from either module (static, dynamic, `require`, re-export or `jest.mock`
specifiers, relative or `@/`), unless explicitly allow-listed at the top of the script, and when
`routes/web.php` or `routes/api.php` mention Mandarin. Its own tests are `tests-ts/mandarinBoundary.test.ts`.
The shared `AdminPage.tsx` exception allows only the `./mandarin` barrel, not its internals.
The catalog registration and its integration test may import only from the game Mandarin
module, never the admin module. Exceptions are importer/target pairs; relative and alias
paths are normalized before checking them, including any `..` segments.
Run it locally with `node scripts/check-mandarin-boundary.mjs`. Widening the allow-list widens the coupling, so
do it in a PR that says why.

### Steps a split would take

1. Copy the Mandarin-owned paths above into the new repository, along with the shared pieces Mandarin uses
   (`games/_shared`, `@/lib/utils`, the `User` model, base `Controller`, the auth middleware setup).
2. Carry the `*mandarin*` migrations over unchanged and keep the table names. A separate database needs the
   existing rows copied; sharing the database means only one side may run the migrations.
3. In this repository, delete `routes/mandarin.php`, `MandarinServiceProvider` (and its entry in
   `bootstrap/providers.php`), `mandarinCatalogEntry.ts` and its `registerGames()` line. Replace the card with a
   plain link entry to the new site, and drop the admin dashboard import and the allow-list.
4. Re-point the service worker's media pattern if the media URL moves host, and move the Playwright workflow and the
   `mandarin:*` deploy commands with the code.
5. Delete `scripts/check-mandarin-boundary.mjs` and its CI step; the boundary no longer exists.

## Unit 2

Tea for two adds three lessons on asking for drinks, offering cake and sharing a
slice. Its 15 new words and phrases build on Unit 1. The lessons, including the
timed reading practice, can be completed with sound off.
