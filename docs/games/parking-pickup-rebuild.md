# Parking Pickup rebuild

The replacement for the current Parking Pickup (`parking-pickup.md`, `resources/js/games/cars`). The rules and
campaign are in `resources/js/games/parking-pickup`. Nothing on the site loads them yet; the current game stays live
until the new one has a scene, controls and saving. This file replaces `parking-pickup.md` at that point.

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
