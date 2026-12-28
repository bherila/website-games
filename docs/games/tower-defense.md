# Tower Defense

A mazing tower defense at `/tower-defense`. Waves of enemies walk across open terrain toward
the keep. The player's hero runs around the field building towers and walls, and collects the
gold coins defeated enemies drop. Thirty levels, each with its own map and 8 to 25 waves.

## Implementation

- `gameEngine.ts`: the headless simulation and every player command. `tickGame` is a fixed
  step and a whole game replays from its seed. It imports nothing from Three or React.
- `pathfinding.ts`: Dijkstra flow fields and the step rule walkers use to descend them.
- `catalog.ts`: elements, towers, enemies and hero upgrades. All the balance numbers but the
  wave curve live here.
- `levels.ts`: the thirty maps as ASCII, and `buildWaves`, the one rule all waves come from.
- `TowerDefenseScene.tsx` + `scene/`: rendering only. An orthographic camera (`boardCamera.ts`)
  fits the board and turns a quarter turn on a wide screen, so one map fills a phone in portrait
  and an iPad in landscape. Pointer rays hit a level above the ground first, because tall
  towers stand in front of the cells behind them.
- `TowerDefenseGame.tsx` + `ui/`: level select, HUD, tray, panels and overlays. What the pointer
  means depends on the armed tool, and that decision lives here, not in the scene.

## Rules

- **Maze or break.** Walkers follow `openField`, which treats buildings as solid. Where it gives
  no way through they follow `breachField`, where a building costs `1 + hp/30` to enter, and
  attack whatever is next. So sealing the route is allowed: enemies go for the weakest point,
  and the route reopens when something falls. Sappers always use `breachField`, so a very long
  maze cannot hold them, and flyers ignore the ground entirely. Route arrows on the board show
  the current path (red when breaking through) and a cyan line shows the next flyers' path.
- **The hero is the bottleneck.** Gold is paid when an order is given, but nothing is built until
  the hero reaches it. A tap on the ground sends the hero there first; queued jobs wait. The
  hero climbs over buildings at a high cost, so it can never be walled in, and cannot be hurt.
  An idle hero sweeps up coins within 3.2 cells and repairs adjacent buildings.
- **Coins must be collected.** Each kill drops up to five coins, which fade after 32 s (blinking
  for the last 7). A flyer's coins land on the nearest walkable cell, so none are unreachable.
  Clearing a wave also pays a small bonus, so missing coins does not end a run.
- **Elements.** Fire beats nature beats earth beats light beats dark beats water beats fire, at
  1.6× damage (0.6× the other way). Each wave from the third has an element. Every few waves
  the player picks a new element, which unlocks its tower; the simulation stops until they do.
- **Upgrades.** Three tiers: double, then quadruple damage, with more range and health. Upgrading
  costs about what another tower would, so it trades no dps for keeping the maze intact. Selling
  returns 70%, or everything if the hero had not finished building it.
- **Winning.** Starting from 20 lives, stars come from lives left: 18+ is three, 10+ is two.

## Replay and combat

- Winning a map unlocks Hard on that map. Hard runs through the next boss after the
  Normal finish, adding one to five waves for a total of 10 to 30. Base health rises by 5%
  and counts by 3% before rounding. Saved rounds from the shorter Hard campaign keep their
  original enemies and finish line. Its best stars are saved separately in each level row under `hard.stars`.
  A prior win on map 8 unlocks 9. Original level signatures are unchanged.
- After the tutorial map, conditions in `conditions.ts` change range, reload time or travel
  speed. A cyan flight line appears when planning a build. Air first makes a selected
  anti-air tower prefer flyers and fall back to its usual targeting when none are in reach.
- Manual orders and construction take priority. Otherwise the hero pursues enemies within
  five cells of the keep. The bow does 4, 8, 16 or 32 damage and gains range with each upgrade.
- Damaged enemies show remaining HP. Ice glows blue, fire burns orange and poison shows stacks.

## Campaign, Bank and records

The choice of elemental towers grows with the highest unlocked Normal map, including on earlier
Normal and Hard replays. Start with Ember and Frost. Reach maps 2, 3, 5 and 8 for Thorn,
Boulder, Sun and Hex respectively. Eight maps forbid one element each. The level picker warns
before a restricted start and the win screen warns before advancing into one. Arrows always
cover air. The saved roster stays fixed for that run. Older saves retain all six choices.

Keep 1,000 points per surviving life and up to 999 more for unspent coins on a win. Each map
tracks Normal and Hard records independently. The Bank credits the highest unspent amount
on each map and difficulty, capped at gold picked up, without the score cap. A better replay
credits the difference. Spending grants permanent starting tiers of the magnet, boots and bow
in any order, up to three ranks per branch. Each of the nine purchases costs the same
on every path. Existing purchases default to their original branches. The highest
purchased tier determines total spend even when devices choose different upgrades
offline. Each slot gets one choice after sync. If conflicting choices would overfill
a branch, the remaining rank goes to the first branch with room.

Tower Defense, Block Blaster and Parking Pickup rotate weekly star goals starting
each Monday in local time. Only the best clear of each map counts that week. Weekly
records stay on the device per account. Four badges reflect saved campaign stars,
including past clears. Tower Defense uses Normal stars for badges, and either Normal
or Hard can improve a weekly result.

Endless opens on each cleared map and adds five waves at a time. The keep falling records
the highest wave reached. The UTC daily rotates seven fixed map and tower combinations,
loans its elements and disables Bank perks. It saves today's best score separately. Both
modes resume from a checkpoint, give no campaign credit and stay out of the balance report.

## Controls

Tap a tray card to see targeting, attack effects, damage and effective range. Tap a tile
to preview the range, then the same tile again to build. A new tile moves the preview.
Pinch and pan with two fingers to inspect the board. Zooming out fully recenters it. Walls paint as you drag, and the card stays armed until tapped again. With nothing armed,
tap the ground to send the hero (holding keeps it chasing the finger), a building to upgrade or
sell it, or a queued ghost to cancel and refund it. Keys: arrows or WASD steer, 1-8 pick a
card, N sends the next wave, Space pauses, Escape clears the selection. A hidden tab pauses.

## Progress

`_shared/levelStarsProgress.ts`, in `bwh.tower-defense.progress.v1`. `GameSlug::TowerDefense`
allows levels 1-30, profile `default`, and `save/autosave`. `runProgress.ts` registers a separate
`bwh.tower-defense.run.v1` key through the shared persistence facade: anonymous runs stay in the
browser, and signed-in runs use the account save with its offline shadow and revision guards.

The level select offers the last run; resuming always opens paused. Starting another level asks
before replacing it, and a failed replacement keeps the previous bytes. Unreadable browser data
and unsupported account snapshots also require explicit replacement consent; account hydration
keeps their recovery signal, including when offline, and a valid account run remains authoritative. First-time play can proceed
without storage, with a visible warning. Changes debounce for 750 ms, simulation checkpoints every
10 seconds, and pause, level select, tab hide, pagehide and unmount flush immediately. A completed
run clears its snapshot after committing/queuing its victory stars; a failed progress write
retains the previous run. The replacement confirmation uses the shared modal keyboard lifecycle
(initial safe focus, trapped Tab navigation, Escape and return to its opener).

`runSnapshot.ts` stores version 1, the level definition signature, the exact Mulberry32 state, all
runtime entities/jobs/wave queues and the bounded flow-field caches. Infinity is encoded as null.
Those caches must survive: damage and repairs change HP between structural field rebuilds, so
recomputing breach costs on load would change paths. Rules and building references are rebuilt,
snapshot objects are copied/validated, presentation events are discarded, and physical key input
is cleared by the UI after reload. Bump `RUN_VERSION` if future simulation changes cannot continue
old runs safely; a changed level signature also refuses an incompatible run without erasing stars.

Graphics startup failures show a keyboard-accessible blocker with retry and level select.
Retry rebuilds only the scene and keeps the current run paused, with physical keys cleared.
No simulation or player commands run before the first successful draw. Returning to level select
checkpoints the run and retains it in memory, so a failed write can still resume the current run
without replacing the previous saved bytes. Partial graphics startup is cleaned up before retry.

## Art

`docs/games/tower-defense-concept.webp` is the target look: warm, chunky, toy-like low poly. New models
and themes should match it. Everything on the board is drawn in code, not from image files:

- `scene/models.ts`: towers, walls and enemies. A tower's body is lit; its flame, crystal or orb is a
  separate unlit `towerGlowGeometry`, so it stays bright in every theme and can animate.
- `scene/groundPaint.ts`: paints each level's ground and shores once into one canvas texture. Detail
  has to be bold and have no "up", because wide screens turn the board on its side.
- `scene/water.ts`: animated water and lava in one shader. Its mask matches the holes cut in the land.
- `scene/terrainView.ts`: scenery placement, the keep, portals and the dirt path that follows the route.
- `scene/themes.ts`: every colour for the five themes.

`ui/icons/*.webp` are generated images (192 px, transparent), shown through `ui/GameIcon.tsx`. They came
from an image model working from the concept sheet, in one consistent style: chunky low-poly 3D,
three-quarter view, one bold centred subject filling about 80% of the frame, soft top light, readable at
48 pixels. Add a new tower's icon the same way, and check it at 48 pixels.

## Testing

- `__tests__/gameEngine.test.ts`: every rule above, headlessly.
- `__tests__/levels.test.ts`: map validity, the difficulty curve and balance. `__tests__/pilot.ts`
  is a scripted player that drives only the public commands. By default it never mazes or matches
  elements, so "it can win every level" leaves a real player headroom, and "doing nothing loses by
  wave 5" shows the threat is real. Changing `catalog.ts` or the wave curve should re-run these.
- `__tests__/TowerDefenseGame.test.tsx`: pointer handling, panels, overlays and saved progress.
- `tests/e2e/tower-defense.spec.ts`: real browser journeys at desktop, phone and iPad sizes.

## Flyers against walkers

Walkers test total damage, because a longer maze gives every tower more time to shoot. Flyers test
coverage of the straight line to the keep, because walls do nothing to them. The pilot's `style`
option measures both, and each run returns `leaks`, `routeLength` and `flightCoverage`:

- `plain` builds no maze and covers the route and the flight line.
- `maze-ignoring-flyers` builds wall barriers and aims every tower at the walkers.
- `maze-covering-flyers` builds the same barriers and gives every third tower to the flight line.

Lives lost to flyers per run, averaged over seeds 1-5 at current balance:

| Level | `plain` | `maze-ignoring-flyers` | `maze-covering-flyers` |
|---|---|---|---|
| 1 Meadow Pass | 0 | 0 | 0 |
| 2 Twin Creeks | 0 | 0.6 | 0 |
| 3 Stone Garden | 0 | 0 (4 of 5 runs lost by wave 7) | 0 |
| 4 Two Gates | 0 | 3 | 1 |
| 5 Frozen Switchback | 0 | 6.2 | 3.6 (2 of 5 runs lost at wave 10) |
| 6 Glacier Lake | 0 | 0 | 0 |
| 7 Cinder Crossing | 0 | 6.2 | 3.2 |
| 8 The Last Keep | 0 | 0.8 (1 of 5 runs lost at wave 18) | 0 (3 of 5 runs lost at wave 18) |

A run lost early misses its level's later flyer waves (7, 12 and 17), so Stone Garden and Frozen
Switchback undercount. Trust the flyer columns more than the mazing styles' total lives: these pilots lay out barriers by route length
alone, so they often move walkers away from their own towers, and they do worse than `plain` on
some levels. That says more about their skill than about mazing.

Tuning target, not yet met or enforced: covering the line leaks almost nothing, and ignoring it
costs a good share of lives without ending the run. Flyer count sets the most a player can lose,
flyer health sets how much coverage they need, and speed barely matters. `hpScale` and `countScale`
apply to every enemy, so tuning flyers per level needs a new field.

## Picking this up later

### Status

Shipped in #235, with its current look from #238. Everything above is implemented and tested, but
**nobody had played a full level by hand when these merged**, so the balance below comes only from
the scripted pilot. The first job of any iteration is to ask how it felt on a real device. The iPad
layout and the new graphics have only run in Chromium at iPad size, not on an iPad.

### Where to change what

| To change | Look in |
| --- | --- |
| Tower or enemy numbers, costs, hero speed, sell refund | `catalog.ts` |
| Coin lifetime, wave timers, build reach, repair, sweep radius | constants at the top of `gameEngine.ts` |
| Wave size, health curve, coin curve, which enemies come when | `buildWaves` and the patterns in `levels.ts` |
| A map, its starting gold, its difficulty, its element picks | `LEVELS` in `levels.ts` |
| Models, ground, water and colours | See "Art" above |
| What a tap or drag means | `handlePointer` in `TowerDefenseGame.tsx` |
| Camera angle and fit | `scene/boardCamera.ts` (the e2e helper `cellPoint` reuses it) |
| HUD, tray, panels, overlays | `ui/` |

### Recipes

- **A new tower:** add its id to `TowerId` (`gameTypes.ts`), then an entry in `TOWERS` and
  `TOWER_IDS` (`catalog.ts`), a `towerParts` case (`scene/models.ts`), `TOWER_SHOT_COLOR`
  (`scene/themes.ts`), and `FIRE_SOUND` plus a recipe (`audio/sfx.ts`). The tray lists wall, arrow
  and one tower per unlocked element, so a tower outside that pattern also needs `BuildTray.tsx`
  and the digit-key list in `TowerDefenseGame.tsx`.
- **A new enemy:** `EnemyKind`, `ENEMIES`, `ENEMY_CAPACITY` (`scene/unitView.ts`), `enemyGeometry`
  (`scene/models.ts`), and a wave pattern in `levels.ts`. A test requires every kind to appear in
  the longest level.
- **A new special behaviour:** a field on `TowerDef` or `EnemyDef`, applied in `applyShot` or
  `tickEnemies`, with a rule test in `gameEngine.test.ts`.
- **A new level:** add it to `LEVELS`, 13 x 21 with one `E` and at least one `S`. Then raise
  `GameSlug::TowerDefense` in `app/Enums/Games/GameSlug.php` and the pinned level counts in
  `levels.test.ts` and `tests/Feature/GameDataApiTest.php`.
- **Rebuilding the campaign:** set `campaignRevision` in `gameProgress.ts` so old stars stop
  applying. See "Progress" in `marble-works.md`.

### Balance

The pilot's lives left out of 20, measured on the merged tuning. "Seeds 1-5" are other random
seeds; the tests only pin the default seed, because a seed changes where coins land and so the
order of the pilot's purchases.

| # | Map | Theme | Waves | Gold | Health | Count | Picks after wave | Pilot | Seeds 1-5 | Minutes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Meadow Pass | meadow | 8 | 100 | 0.8 | 0.85 | 3, 6 | 20 | 20, 20, 20, 20, 20 | 3 |
| 2 | Twin Creeks | meadow | 10 | 110 | 0.95 | 0.9 | 0, 4, 8 | 20 | 20, 20, 20, 20, 20 | 5 |
| 3 | Stone Garden | dunes | 12 | 120 | 1 | 0.95 | 0, 4, 8 | 19 | 18, 19, 19, 19, 19 | 6 |
| 4 | Two Gates | dunes | 14 | 140 | 0.8 | 0.85 | 0, 4, 8, 12 | 10 | 10, 10, 8, 10, 10 | 8 |
| 5 | Frozen Switchback | tundra | 15 | 150 | 0.95 | 1 | 0, 4, 8, 12 | 15 | 20, 15, 20, 20, 15 | 9 |
| 6 | Glacier Lake | tundra | 16 | 160 | 0.85 | 0.85 | 0, 4, 8, 12 | 3 | 5, 5, 1, 5, 5 | 8 |
| 7 | Cinder Crossing | ember | 18 | 170 | 0.9 | 0.9 | 0, 4, 8, 12, 16 | 8 | 10, 8, 13, 13, 10 | 10 |
| 8 | The Last Keep | dusk | 20 | 190 | 1.05 | 1 | 0, 4, 8, 12, 16 | 11 | 11, 13, 11, 11, 13 | 11 |

How to read it:

- The default pilot never mazes or matches elements, so its result is a floor, not the difficulty a
  person will feel. The maze styles under "Flyers against walkers" do maze, but not well. Levels 1 to 3 are probably too easy for anyone who mazes.
- Levels are not in strict order for the pilot. Glacier Lake is the hardest for it because its two
  routes around the lake are nearly equal, so a tower can flip the route away from the others.
  A person can see that on the route arrows; check by hand before easing it further.
- Results are chaotic: a small number change can swing a level by many lives. Compare across
  seeds with `runPilot(level, { seed })` before trusting one run. `runPilot` also takes
  `style`, `maxTowers`, `coinEffort`, `thinkSeconds`, `elements` and `callWavesEarly`.
- If a tuning change fails the "can be won" test, first check whether the pilot or the level is
  at fault. Every early failure of this kind was the pilot's: chasing coins starved its build
  queue, and it ignored the flyers' straight line.

### Traps already hit

- **Flow fields must be `Float64Array`.** With 32-bit floats, Dijkstra's stale-entry check throws
  away valid nodes through rounding, and maps look disconnected. Enemies just stand at the spawn.
- **`bestStep` must score `field + entry cost`.** Taking only the lowest field value makes walkers
  smash a wall one step from the exit even when walking around is cheaper.
- **`tickGame` does nothing while `pendingPicks > 0`.** A headless test that does not choose an
  element, or repeats one already chosen, hangs until its time limit.
- **Enemy health needs a floor of 1.** At 0 an enemy can never be killed and the level never ends.
- **`GamePwaTest` pins the number of app shortcuts,** so filtering local PHPUnit to
  `GamePwaRoutes` misses it. Run `--filter=GamePwa`.

### Running it

```bash
pnpm exec jest resources/js/games/tower-defense     # rules, balance, UI; about 15 s
pnpm run build                                      # e2e and page tests need real assets
SESSION_DRIVER=file CACHE_STORE=file php -d memory_limit=1G artisan serve --port=8123 &
PLAYWRIGHT_BASE_URL=http://127.0.0.1:8123 pnpm run test:e2e:tower-defense
```

The port is whatever is free; 8000 was taken by another project on the dev machine. File sessions
avoid needing a migrated local database. `tests/e2e/gameplay-durations.json` has no entries for
this game yet, so its tests run at an estimate until durations are refreshed (see `AGENTS.md`).

### Not built yet

Roughly in the order they seem worth doing. None of these are decided.

1. **Tutorial beyond level 1.** Mazing, element matching, sappers and flyers are explained only in
   the opening dialog and the HUD.
2. **Dual-element towers,** combining two elements into a stronger tower. This is the main piece of
   the Element TD formula left out on purpose. It would fit as new `TOWERS` entries gated on two
   unlocked elements, and needs a way to show them in the tray.
3. **Placing towers by keyboard.** Hero movement and menus work from the keyboard; choosing a cell
   needs a pointer.
4. **Device polish.** Measure the frame rate with a full board on a real iPad. If it struggles, the
   shadow map in `TowerDefenseScene.tsx` is the first thing to try turning down, then one mesh per
   wall, which `scene/buildingView.ts` could instance.

## Balance report

Run `php artisan tower-defense:balance` to see the win rate, remaining lives on wins, average simulated duration and losses by wave. Compare rounds with the same map, mode and total wave count. The report separates older, shorter Hard campaigns.

The unit is a finished round from signed-in play. Several retries by one player count as several rounds. Guests, open saves and abandoned runs are absent. Treat small samples cautiously. Results are client-reported and never influence progress or rewards.

The browser sends a random receipt per result so a network retry counts once. It retries up to 20 results for one week on the same account and device. Laravel keeps the receipt and gameplay figures without an account ID, and groups them by the month received. The scheduled `tower-defense:balance --prune` removes rows before the current and preceding two months.

The administrator panel groups results across the retention window by map, difficulty and
wave count. It shows a win rate and the most common loss wave after 20 completed rounds per
group. Ties show the earlier wave. This is a screening threshold for follow-up playtesting.
Retries, different equipment and changes to game balance can all affect the observed rate.
No receipts or individual rounds appear in the panel.
