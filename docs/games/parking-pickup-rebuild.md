# Parking Pickup rebuild

The replacement for the current Parking Pickup (`parking-pickup.md`, `resources/js/games/cars`). The rules, campaign
and 3D scene are in `resources/js/games/parking-pickup`. Nothing on the site loads them yet; the current game stays
live until the new one has level select, saving, sound and translations. This file replaces `parking-pickup.md` then.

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
node scripts/parking-pickup/generate-levels.mjs 12 13   # or no numbers for all 40
```

The generator lays out a lot that can always be cleared, plays a random legal order, and adds people to suit it, so
every level starts with a solution. `__tests__/levels.test.ts` proves each shipped level again: nothing overlaps, there
is a seat for everyone, the solution wins without help in any boarding order, and the difficulty is close to the plan.

## Scene

A tap settles the whole move in the rules at once. Everything on screen only acts out what the rules decided, so
tapping fast queues up movement but never changes a result.

- `play/playback.ts` acts moves out: where every vehicle and person is at each moment. It knows nothing about WebGL.
- `play/traffic.ts` holds the paths vehicles drive. A trip waits until it can finish without hitting another vehicle.
- `play/round.ts` is one play of a level: the rules, undo, towing, notices and the playback.
- `scene/view.ts` draws a round with Three.js. `scene/models.ts` builds the vehicles, people and scenery from code.
- `ParkingScene.tsx` runs the view and handles touch and keyboard. `ParkingPickupGame.tsx` adds the controls.

`__tests__/playback.test.ts` plays every level's solution, tapped all at once and one move at a time, and checks that
everyone ends up in the vehicle the rules chose.

### Accessibility

- Every vehicle in the lot is also a button named by kind, color, seats and whether it can leave. The lot is one tab
  stop. Arrow keys move between vehicles, and Enter sends one.
- Hidden text lists who is in the loop, who is next, and how full each parked vehicle is.
- The shapes button gives each color its own shape, on open seats and on caps.
- Under reduced motion vehicles and people appear in their new places instead of traveling there. The setting is read
  when a level starts.
