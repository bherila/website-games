# Parking Pickup

The public URL is `/parking-pickup`. Its Blade page loads `resources/js/games/parking-pickup/index.tsx`
into `#parking-pickup-root`. The game's catalog card uses the same campaign and displays up to 40 levels and 120 stars.

## Rules

- Tap a vehicle and it drives straight out along its arrow, if nothing is in the way, to the first free space.
- People join a loop and board a parked vehicle of their color. Full vehicles leave and free their space.
- The level is won when everyone has been picked up. It is jammed when nobody can board and nothing can move.
- There are no timers, and the moment someone passes the gate never changes the result. That is why a taxi takes
  only whoever has waited longest without a ride.

`engine/rules.ts` holds all of this as functions over a plain `GameState`, so undo and saving are copies.

### Three ways to board

| `boarding` | `places` | How it works |
| --- | --- | --- |
| `loop` | 4 to 8 | One line feeds the loop. Anyone in the loop can board. |
| `two-lines` | 4 to 8 | Two lines feed the loop and take turns. |
| `strict` | 1 | Only the person at the front can board. |

All three are one mechanism: a strict line is a loop with one place. Two lines that take turns join in the same order
as one merged line, so what sets those levels apart is their runs of color. Each line has long runs, which together
ask for two vehicles at once.

Fewer places make a harder level. The previous game used 18 to 34, where random tapping nearly always wins.

### Vehicles and spaces

- Car 4 seats, van 6, bus 10. A taxi (4) takes anyone without a matching ride.
- The limo takes only the VIP and parks on the red carpet. Until it does, the VIP holds a place in the loop.
- A tarp hides the color until the way out is clear.
- A garage releases its vehicles one at a time and blocks others until it is empty.
- A convoy is two chained vehicles that leave together and need two spaces.
- Four spaces start open. Three more cost 100, 150 and 200 coins, for the current level only.
- A full vehicle pays 5 coins and a VIP 50. Coins carry over between levels, and replays pay too.
- Three stars without help. Each opened space or tow costs one star, down to one.

## Campaign

`levels/plans.ts` says what each of the 40 levels contains and how often random tapping should beat it.
`levels/levels.json` holds the result. To rebuild levels after changing a plan or a rule:

```bash
node scripts/parking-pickup/generate-levels.mjs 12 13   # or no numbers for 8 to 40
```

Levels 1 to 7 are lessons, laid out by hand in `levels.json` as shapes. The generator leaves them alone. Each teaches
one idea:

| Level | Shape | Idea |
| --- | --- | --- |
| 1 | V | Tap a car and its color boards |
| 2 | Star | Follow the arrows, and move what is in the way |
| 3 | Fan | Four spaces, and a bus holds one longer |
| 4 | Cross | A strict line: two colors take turns, so park both |
| 5 | Wings | Two lines |
| 6 | Sun | A garage |
| 7 | Snowflake | The VIP and the limo |

In a lesson, tapping a blocked vehicle also points at what blocks it, a warning appears when one space is left, and the
jam card explains what went wrong and suggests Undo. `LESSONS` in `levels/index.ts` sets how many levels get this help.

Keep the hand-tuned exits when rebuilding the other boards. On 37 and 39, a green car and a pink car respectively have independent
exits. These let players who match the waiting riders open a second route through the traffic. Recheck
the opening tips on 22, 24, 31 and 32 if you change their lines or their blockers.

The generator lays out a lot that can always be cleared, plays a random legal order, and adds people to suit it, so
every level starts with a solution. `__tests__/levels.test.ts` proves each shipped level again: nothing overlaps, there
is a seat for everyone, the solution wins without help in any boarding order, and the difficulty is close to the plan.

## Scene

A tap settles the whole move in the rules at once. Everything on screen only acts out what the rules decided, so
tapping fast queues up movement but never changes a result. A tapped vehicle makes a sound and rises right away, and
drives as soon as its way and its space are free, without holding up others. It gets the space that has been free
longest. Every finger on the lot counts, taps pass through vehicles that are driving by, and the second half of a
double tap is ignored so that it can't send a neighbor. The lot turns off pinch zoom, because two quick thumbs look
like a pinch and the browser then drops the taps.

- `play/playback.ts` acts moves out: where every vehicle and person is at each moment. It knows nothing about WebGL.
- `play/traffic.ts` holds the paths vehicles drive. A trip waits until it can finish without hitting another vehicle.
- `play/round.ts` is one play of a level: the rules, undo, towing, notices and the playback.
- `scene/view.ts` draws a round with Three.js. `scene/models.ts` builds the vehicles, people and scenery from code.
- `ParkingScene.tsx` runs the view and handles touch and keyboard. `ParkingPickupGame.tsx` adds the controls.

`__tests__/playback.test.ts` plays every level's solution, tapped all at once and one move at a time, and checks that
everyone ends up in the vehicle the rules chose.

### Controls and daily challenge

The header and toolbar sit outside the canvas and the phone's safe insets. The first car has a tap hint, and the
toolbar explains new rules as they appear. When graphics are unavailable, the player can retry or leave the level
without accidentally spending coins or a tow.

On short landscape phones, the controls move to the sides. The vehicle buttons become a scrollable
list next to the lot, where each vehicle keeps its slot after others leave, with a separate touch target at least 44 pixels across for each vehicle. Each entry
shows direction, seats and color. A lock indicates blocked traffic and a crossed-out eye hides a tarp’s color.

The daily challenge uses the same unlocked levels and unfinished round as level select. It tracks today's best stars
on the device, separately for each account and guests. Its target stays fixed as the player unlocks new boards.
The daily rotation visits every available board once before repeating, including at 31 to 40 unlocked levels.

### Sound

`sound.ts` holds the synthesized sounds and picks one for each `RoundEvent`. The pop for a boarding person rises as the
vehicle fills. Phones only allow sound after a finger lifts, so the game unlocks it on `pointerup`.

### Accessibility

- Every vehicle in the lot is also a button named by kind, color, seats and whether it can leave. The lot is one tab
  stop. Arrow keys move between vehicles, and Enter sends one.
- Hidden text lists who is in the loop, who is next, and how full each parked vehicle is.
- The shapes button gives each color its own shape, on open seats and on caps.
- Under reduced motion vehicles and people appear in their new places instead of traveling there. The setting is read
  when a level starts.

## Saving

`progress.ts` defines three pieces, stored in the browser or, when signed in, in the account (`persistence.md`):

| What | Row | Notes |
| --- | --- | --- |
| Stars and unlocked levels | `profile/default`, `level/1` to `level/40` | Best result wins |
| Coins | `profile/inventory` | Replaced, not merged, because coins go down too |
| The unfinished level | `save/autosave` | Its moves, starting coins and undos left |

- **Everyone starts afresh.** Rows carry `campaign_revision: 2`. The server replaces the first game's rows with them, and
  each game ignores the other's rows.
- **An unfinished level is saved as its moves**, because the rules always play them the same way. `Round.resume` plays them
  again, which also brings back undo. A save that no longer fits its level is ignored. Raise `CAMPAIGN_REVISION` only for a
  new campaign, since that resets stars as well.
- **A win counts from the winning tap**, before the last people are seated on screen. From then on the level cannot change.
- The game saves stars and the absolute coin balance before replacing the checkpoint. Guests roll back
  earlier writes if any step fails. Signed-in updates stage together in the account’s offline cache before sync.
  On failure a warning offers a retry while the game keeps the latest moves and winnings in memory.
  Retrying cannot pay the same fare twice. A Learning Mode boost starts only after the updated balance and
  the new checkpoint have both been saved.
- Coins earned or spent in a level only count once it is won. Restarting gives back what was spent.
- Sound and shapes are settings of the device and stay in the browser.

The previous campaign used different boards and rules. Its local `bwh.cars-game.*.v3` keys stay untouched.
The new game uses `bwh.parking-pickup.progress.v1`, `bwh.parking-pickup.coins.v1` and
`bwh.parking-pickup.round.v1`. A separate daily challenge key keeps old daily stars out of the new campaign.

When signed in, the catalog reads only the level and profile summary. Opening the game hydrates the full
inventory and round together through the shared account store. Its local account cache keeps moves and
undo history playable across an offline reload. The catalog never migrates a guest's wallet or active round.

## Browser checks

See [Parking Pickup Playwright checks](parking-pickup-playwright.md) and the
[visual harness](parking-pickup-visual-harness.md). The signed-in offline test is in `tests/e2e/games-pwa.spec.ts`.
