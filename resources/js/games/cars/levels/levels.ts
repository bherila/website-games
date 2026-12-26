import { msg } from '@/i18n/translate'

import type { CarColor, Direction } from '../gameTypes'
import { lengthForCapacity } from '../gameTypes'
import type { CarCapacity, LevelCarDef, LevelDef } from './levelTypes'

/**
 * Hand-authored campaign levels on the standard 24×16 board. Levels 1–8 are
 * self-teaching. Level 9 scripts the first three-lane puzzle. Levels 10–30
 * use the deterministic queue planner for pacing. Every level is
 * proven solvable on the four starting slots by `levels.test.ts` — edit a
 * layout and the suite will tell you if it broke.
 *
 * Add new levels by appending to `PARKING_LEVELS`; the level select, unlock
 * watermark, and "coming soon" cap all derive from the array length.
 */

function car(
  capacity: CarCapacity,
  direction: Direction,
  x: number,
  y: number,
  color?: CarColor,
  colorHidden?: boolean,
): LevelCarDef {
  return { capacity, direction, x, y, ...(color ? { color } : {}), ...(colorHidden ? { colorHidden: true } : {}) }
}

/** Contiguous stack of cars in one column; each car is blocked by the one nearer the exit. */
function column(x: number, yStart: number, capacities: CarCapacity[], direction: 'down' | 'up' = 'up'): LevelCarDef[] {
  const cars: LevelCarDef[] = []
  let y = yStart
  for (const capacity of capacities) {
    cars.push(car(capacity, direction, x, y))
    y += lengthForCapacity(capacity)
  }

  return cars
}

/** Contiguous run of cars in one row; each car is blocked by the one nearer the exit. */
function rowRun(y: number, xStart: number, capacities: CarCapacity[], direction: 'left' | 'right'): LevelCarDef[] {
  const cars: LevelCarDef[] = []
  let x = xStart
  for (const capacity of capacities) {
    cars.push(car(capacity, direction, x, y))
    x += lengthForCapacity(capacity)
  }

  return cars
}

function seats(color: CarColor, count: number): CarColor[] {
  return Array.from({ length: count }, () => color)
}

export const PARKING_LEVELS: readonly LevelDef[] = [
  {
    id: 1,
    intro: msg('Tap a car with a clear road to park it — matching passengers hop aboard!'),
    cars: [
      car(4, 'up', 11, 6, 'red'),
      car(4, 'up', 13, 6, 'red'),
    ],
    queue: [...seats('red', 8)],
  },
  {
    id: 2,
    intro: msg('Passengers wait in line and only ride their own color.'),
    cars: [
      car(4, 'up', 10, 6, 'red'),
      car(4, 'up', 12, 6, 'blue'),
      car(4, 'up', 14, 6, 'yellow'),
    ],
    queue: [...seats('red', 4), ...seats('blue', 4), ...seats('yellow', 4)],
  },
  {
    id: 3,
    intro: msg('Blocked cars bounce back — free the car in front first.'),
    cars: [
      car(4, 'up', 12, 4, 'blue'),
      car(4, 'up', 12, 7, 'red'),
      car(4, 'up', 9, 6, 'green'),
      car(4, 'up', 15, 6, 'yellow'),
    ],
    queue: [...seats('blue', 4), ...seats('red', 4), ...seats('green', 4), ...seats('yellow', 4)],
  },
  {
    id: 4,
    intro: msg('Bigger buses seat more passengers — they hold their space until full.'),
    cars: [
      car(10, 'up', 12, 4, 'purple'),
      car(6, 'up', 15, 3, 'blue'),
      car(4, 'up', 9, 6, 'red'),
      car(4, 'up', 17, 7, 'yellow'),
    ],
    queue: [...seats('purple', 10), ...seats('blue', 6), ...seats('red', 4), ...seats('yellow', 4)],
  },
  {
    id: 5,
    intro: msg('Cars drive the way their arrow points — any edge of the lot works.'),
    cars: [
      car(4, 'up', 12, 5, 'green'),
      car(4, 'right', 13, 7, 'red'),
      car(4, 'down', 12, 8, 'blue'),
      car(4, 'left', 10, 7, 'yellow'),
    ],
    queue: [...seats('green', 4), ...seats('red', 4), ...seats('blue', 4), ...seats('yellow', 4)],
  },
  {
    id: 6,
    intro: msg('Garages hide extra cars — send off the door car and the next pops out.'),
    cars: [
      car(4, 'up', 14, 4, 'green'),
      car(4, 'up', 16, 8, 'yellow'),
      car(4, 'down', 7, 10, 'red'),
    ],
    tunnels: [
      { direction: 'right', x: 10, y: 7, cars: [{ color: 'blue', capacity: 4 }, { color: 'red', capacity: 4 }] },
    ],
    queue: [...seats('blue', 4), ...seats('green', 4), ...seats('yellow', 4), ...seats('red', 8)],
  },
  {
    id: 7,
    intro: msg("'?' cars keep their color secret until their lane is clear."),
    cars: [
      car(4, 'up', 12, 4, 'blue'),
      car(4, 'up', 12, 7, 'red', true),
      car(4, 'up', 12, 10, 'green', true),
      car(4, 'up', 9, 6, 'yellow'),
      car(4, 'up', 15, 6, 'purple'),
    ],
    queue: [...seats('blue', 4), ...seats('yellow', 4), ...seats('purple', 4), ...seats('red', 4), ...seats('green', 4)],
  },
  {
    id: 8,
    intro: msg('Diagonal cars drive corner to corner.'),
    cars: [
      car(4, 'up-right', 11, 6, 'cyan'),
      car(4, 'down-left', 14, 9, 'orange'),
      car(4, 'up', 8, 4, 'red'),
      car(4, 'down', 18, 10, 'blue'),
      car(6, 'right', 9, 12, 'green'),
    ],
    queue: [...seats('red', 4), ...seats('cyan', 4), ...seats('green', 6), ...seats('orange', 4), ...seats('blue', 4)],
  },
  {
    id: 9,
    intro: msg('Three lanes of traffic — peel each lane from the front.'),
    cars: [
      car(4, 'up', 8, 3, 'red'),
      car(4, 'up', 12, 3, 'blue'),
      car(6, 'up', 8, 5, 'green'),
      car(10, 'up', 12, 5, 'orange'),
      car(4, 'up', 8, 8, 'purple', true),
      car(6, 'up', 12, 9, 'red', true),
      car(4, 'up', 16, 3, 'yellow'),
      car(6, 'up', 16, 5, 'blue'),
      car(4, 'up', 16, 8, 'green'),
      car(10, 'left', 5, 13, 'cyan'),
    ],
    // Red and blue can fill immediately. The yellow lane and the spare bus
    // introduce waiting for a color before committing the last space.
    queue: [
      ...seats('red', 4), ...seats('blue', 4), ...seats('green', 6), ...seats('orange', 10),
      ...seats('purple', 4), ...seats('red', 6), ...seats('yellow', 4), ...seats('blue', 6),
      ...seats('green', 4), ...seats('cyan', 10),
    ],
  },
  {
    id: 10,
    difficulty: 'hard',
    intro: msg('Gridlock! Every car is stuck behind the next — find the loose end.'),
    cars: [
      ...rowRun(4, 8, [4, 6, 4], 'right'),
      ...column(16, 5, [6, 4], 'down'),
      ...rowRun(11, 9, [4, 6, 4], 'left'),
      ...column(7, 5, [4, 6]),
      car(6, 'right', 10, 7, undefined, true),
      car(6, 'left', 11, 8, undefined, true),
      car(10, 'up', 4, 6),
      car(10, 'down', 19, 6),
    ],
  },
  {
    id: 11,
    intro: msg('A herringbone lot — diagonals weave between the straights.'),
    cars: [
      car(4, 'up-right', 8, 3),
      car(4, 'up-right', 11, 3),
      car(4, 'up-right', 14, 3),
      car(4, 'down-left', 9, 10),
      car(4, 'down-left', 12, 10),
      car(4, 'down-left', 15, 10),
      ...column(18, 3, [4, 10], 'down'),
      ...column(5, 6, [10, 4]),
      car(6, 'right', 9, 7),
      car(6, 'left', 12, 6),
    ],
  },
  {
    id: 12,
    intro: msg('Four corners, four exits — work every direction at once.'),
    cars: [
      ...column(8, 2, [4, 10]),
      ...column(15, 2, [10, 4]),
      ...column(8, 9, [10, 4], 'down'),
      ...column(15, 9, [4, 10], 'down'),
      car(4, 'left', 5, 7),
      car(4, 'right', 17, 7),
      ...rowRun(7, 10, [4, 4], 'right'),
    ],
  },
  {
    id: 13,
    intro: msg('A chevron of buses — the point of the V leads the way.'),
    cars: [
      car(4, 'up', 12, 2),
      car(4, 'up', 10, 4),
      car(4, 'up', 14, 4),
      car(10, 'up', 8, 6),
      car(10, 'up', 16, 6),
      car(6, 'up', 10, 7, undefined, true),
      car(6, 'up', 14, 7, undefined, true),
      car(10, 'up', 12, 5),
      car(6, 'left', 5, 10),
      car(6, 'right', 17, 10),
      ...rowRun(12, 10, [4, 4], 'left'),
    ],
  },
  {
    id: 14,
    intro: msg('Two garages feed the jam from inside.'),
    cars: [
      ...column(8, 3, [10, 4, 4]),
      ...column(16, 3, [10, 4, 4]),
      car(6, 'up', 12, 2),
      ...rowRun(11, 10, [4, 4], 'left'),
      car(6, 'down', 6, 7),
      car(6, 'down', 18, 7),
    ],
    tunnels: [
      { direction: 'right', x: 11, y: 6, cars: [{ capacity: 6 }, { capacity: 6 }] },
      { direction: 'left', x: 12, y: 8, cars: [{ capacity: 6 }, { capacity: 6 }] },
    ],
  },
  {
    id: 15,
    difficulty: 'hard',
    intro: msg('An arrow pointing home — but the shaft is packed tight.'),
    cars: [
      car(4, 'up', 12, 2),
      car(4, 'up-left', 10, 3),
      car(4, 'up-right', 13, 3),
      car(6, 'up-left', 6, 4),
      car(6, 'up-right', 15, 4),
      ...column(12, 4, [4, 6, 4]),
      car(6, 'up', 12, 11, undefined, true),
      ...column(10, 6, [4, 4], 'down'),
      ...column(14, 6, [4, 4], 'down'),
      car(10, 'left', 5, 12),
      car(10, 'right', 15, 12),
    ],
  },
  {
    id: 16,
    intro: msg('Rush hour at the depot — garages on every side.'),
    cars: [
      ...column(10, 2, [4, 4]),
      ...column(13, 2, [4, 4]),
      ...rowRun(8, 8, [4, 4, 4], 'right'),
      ...rowRun(10, 9, [4, 4], 'left'),
    ],
    tunnels: [
      { direction: 'up', x: 5, y: 4, cars: [{ capacity: 10 }, { capacity: 10 }] },
      { direction: 'down', x: 18, y: 8, cars: [{ capacity: 10 }, { capacity: 10 }] },
      { direction: 'right', x: 7, y: 6, cars: [{ capacity: 6 }, { capacity: 6 }, { capacity: 6 }] },
      { direction: 'left', x: 15, y: 12, cars: [{ capacity: 6 }, { capacity: 6 }] },
    ],
  },
  {
    id: 17,
    intro: msg('A diamond lattice — every diagonal has exactly one way out.'),
    cars: [
      car(4, 'up-left', 10, 4),
      car(4, 'up-right', 13, 4),
      car(4, 'down-left', 10, 9),
      car(4, 'down-right', 13, 9),
      car(4, 'up-left', 7, 6),
      car(4, 'up-right', 15, 6),
      car(4, 'down-left', 7, 11),
      car(4, 'down-right', 15, 11),
      car(10, 'up', 12, 6),
      car(10, 'left', 3, 3),
      car(10, 'right', 17, 3),
      ...rowRun(13, 10, [4, 4], 'right'),
      car(10, 'left', 2, 12),
      car(10, 'right', 18, 12),
    ],
  },
  {
    id: 18,
    intro: msg('Show the lot some love.'),
    cars: [
      car(4, 'up', 9, 3),
      car(4, 'up', 14, 3),
      car(4, 'up-left', 7, 4),
      car(4, 'up-right', 15, 4),
      car(4, 'up', 11, 4),
      car(4, 'up', 12, 4),
      ...column(6, 6, [4], 'up'),
      ...column(17, 6, [4], 'up'),
      car(6, 'down-right', 8, 8),
      car(6, 'down-left', 13, 8),
      car(4, 'down', 11, 9),
      car(4, 'down', 12, 9),
      car(4, 'down', 11, 12),
      car(4, 'down', 12, 12),
      car(10, 'left', 2, 13),
      car(10, 'right', 18, 13),
    ],
  },
  {
    id: 19,
    intro: msg('Serpentine parking — every row flows the opposite way.'),
    cars: [
      ...rowRun(2, 7, [4, 4, 10], 'right'),
      ...rowRun(4, 7, [10, 4, 4], 'left'),
      ...rowRun(6, 7, [10, 10], 'right'),
      ...rowRun(8, 7, [10, 4, 4], 'left'),
      ...rowRun(10, 7, [4, 4, 10], 'right'),
      ...rowRun(12, 7, [10, 10], 'left'),
      car(6, 'up', 5, 3),
      car(6, 'down', 16, 8),
    ],
  },
  {
    id: 20,
    difficulty: 'super-hard',
    intro: msg('The fortress: crack the outer wall to reach the couriers inside.'),
    cars: [
      ...rowRun(3, 8, [4, 4, 4], 'right'),
      ...column(16, 4, [4, 4, 4], 'down'),
      ...rowRun(11, 10, [4, 4, 4], 'left'),
      ...column(7, 4, [4, 4, 4]),
      car(4, 'up', 11, 6, undefined, true),
      car(4, 'down', 13, 9, undefined, true),
      car(10, 'up', 4, 3),
      car(10, 'down', 19, 9),
      car(6, 'left', 5, 13),
      car(6, 'right', 16, 1),
    ],
    tunnels: [
      { direction: 'right', x: 10, y: 8, cars: [{ capacity: 6 }, { capacity: 6 }] },
      { direction: 'left', x: 12, y: 6, cars: [{ capacity: 6 }, { capacity: 6 }] },
    ],
  },
  {
    id: 21,
    intro: msg('Twin spirals — unwind them from the outside in.'),
    cars: [
      ...rowRun(2, 6, [4, 4], 'right'),
      ...column(11, 3, [4, 4], 'down'),
      ...rowRun(8, 7, [4, 4], 'left'),
      ...column(6, 3, [4, 4]),
      car(6, 'up', 8, 4, undefined, true),
      ...rowRun(5, 13, [4, 4], 'right'),
      ...column(18, 6, [4, 4], 'down'),
      ...rowRun(11, 14, [4, 4], 'left'),
      ...column(13, 6, [4, 4]),
      car(6, 'down', 15, 8, undefined, true),
      car(10, 'up', 21, 2),
      car(10, 'down', 2, 10),
      car(6, 'left', 5, 13),
      car(6, 'right', 15, 1),
    ],
  },
  {
    id: 22,
    intro: msg('Half this lot is a mystery — reveal colors by clearing lanes.'),
    cars: [
      ...[9, 12, 15].flatMap((x) => [
        car(4, 'up', x, 2),
        car(4, 'up', x, 4, undefined, true),
        car(6, 'up', x, 6, undefined, true),
      ]),
      car(6, 'right', 9, 10, undefined, true),
      car(10, 'right', 12, 10),
      car(4, 'left', 8, 12),
      car(4, 'left', 10, 12, undefined, true),
      car(10, 'left', 12, 12, undefined, true),
      car(10, 'left', 4, 4),
      car(10, 'right', 16, 4),
      car(10, 'down', 6, 8),
      car(10, 'down', 18, 8),
    ],
  },
  {
    id: 23,
    intro: msg('The interchange: five lanes merge and nobody signals.'),
    cars: [
      // The center column blocks three lanes. The other two can leave at once.
      ...rowRun(2, 3, [4, 6, 10], 'right'),
      ...rowRun(4, 13, [10, 4, 6], 'left'),
      ...rowRun(6, 3, [4, 4, 4, 6], 'right'),
      ...rowRun(8, 13, [6, 4, 4, 4], 'left'),
      ...rowRun(10, 3, [4, 6, 10], 'right'),
      car(6, 'up', 12, 1),
      car(4, 'up', 12, 6, undefined, true),
      car(4, 'down', 12, 9),
      car(4, 'up-right', 7, 12, undefined, true),
      car(4, 'up-left', 15, 12, undefined, true),
      car(6, 'down-left', 2, 12),
      car(6, 'down-right', 18, 12),
    ],
  },
  {
    id: 24,
    intro: msg('Full jam. Every trick you know, all at once.'),
    cars: [
      ...column(7, 2, [6, 4, 4]),
      ...column(10, 2, [4, 6]),
      ...column(13, 2, [6, 4]),
      ...column(16, 2, [6, 4, 4]),
      car(4, 'up', 10, 7, undefined, true),
      car(4, 'up', 13, 7, undefined, true),
      ...rowRun(10, 6, [4, 4], 'right'),
      ...rowRun(11, 14, [4, 4], 'left'),
      ...rowRun(12, 8, [6, 6], 'left'),
      car(4, 'down-right', 5, 11),
      car(4, 'down-left', 18, 11),
    ],
    tunnels: [
      // The opening loop serves only these two garages, including their reserves.
      { direction: 'up', x: 19, y: 5, cars: [{ capacity: 10 }, { capacity: 10 }] },
      { direction: 'up', x: 4, y: 5, cars: [{ capacity: 10 }, { capacity: 10 }] },
    ],
  },
  {
    id: 25,
    difficulty: 'super-hard',
    intro: msg('The trophy run. Earn it.'),
    cars: [
      ...rowRun(2, 8, [4, 4, 4], 'right'),
      car(4, 'up', 7, 3),
      car(4, 'up', 16, 3),
      ...column(7, 5, [4], 'down'),
      ...column(16, 5, [4], 'down'),
      car(4, 'up-left', 8, 5),
      car(4, 'up-right', 14, 5),
      ...column(10, 4, [4, 4]),
      ...column(13, 4, [4, 4]),
      car(6, 'up', 11, 8),
      car(6, 'up', 12, 8),
      ...rowRun(12, 9, [4, 4], 'left'),
      ...rowRun(14, 8, [4], 'right'),
      car(10, 'left', 3, 8),
      car(10, 'right', 17, 8),
    ],
    tunnels: [
      { direction: 'down', x: 11, y: 13, cars: [{ capacity: 6 }, { capacity: 6 }] },
    ],
  },
  // Four exit banks with an alternating central divide.
  {
    id: 26, difficulty: 'hard',
    cars: [
      ...[2, 4, 6, 8, 10, 12, 14].flatMap((y) => [
        ...rowRun(y, 4, [6, 4], 'left'), ...rowRun(y, 15, [4, 6], 'right'),
      ]),
      ...column(11, 2, [4, 6, 6]), ...column(12, 4, [6, 6, 4], 'down'),
    ],
  },
  // Break through the horizontal gates to reveal the back row.
  {
    id: 27, difficulty: 'hard',
    cars: [
      ...rowRun(1, 4, [4, 6, 4], 'left'), ...rowRun(1, 13, [4, 6, 4], 'right'),
      ...[5, 7, 9, 11, 13, 15, 17, 19].flatMap((x) => [
        ...column(x, 3, [6, 4]), car(4, 'up', x, 8, undefined, true),
      ]),
      ...rowRun(12, 6, [6, 4], 'right'), ...rowRun(13, 12, [4, 6], 'left'),
    ],
  },
  // An island between two pairs of stacked garages.
  {
    id: 28, difficulty: 'super-hard',
    cars: [
      ...[7, 10, 13, 16].flatMap((x) => [...column(x, 2, [4, 6]), ...column(x, 9, [6, 4], 'down')]),
      ...rowRun(7, 7, [4, 4, 6], 'left'), ...rowRun(8, 10, [6, 4, 4], 'right'),
    ],
    tunnels: [
      { direction: 'up', x: 4, y: 3, cars: [{ capacity: 6 }, { capacity: 6 }] },
      { direction: 'down', x: 19, y: 9, cars: [{ capacity: 6 }, { capacity: 6 }] },
      { direction: 'left', x: 3, y: 8, cars: [{ capacity: 4 }, { capacity: 4 }] },
      { direction: 'right', x: 18, y: 7, cars: [{ capacity: 4 }, { capacity: 4 }] },
    ],
  },
  // Zig-zag bus depot. Adjacent lanes release from opposite ends.
  {
    id: 29, difficulty: 'hard',
    cars: [
      ...[4, 8, 12, 16].flatMap((x) => [
        ...column(x, 1, [10, 4, 6]), car(4, 'up', x, 12, undefined, true),
        car(4, 'down', x + 2, 2, undefined, true), ...column(x + 2, 5, [6, 4, 10], 'down'),
      ]),
    ],
  },
  // A pinwheel. The middle lanes have to wait for the outer spokes.
  {
    id: 30, difficulty: 'super-hard',
    cars: [
      ...[4, 6, 8].flatMap((x) => [...column(x, 2, [6, 4, 4]), ...column(23 - x, 7, [4, 4, 6], 'down')]),
      ...[1, 3, 5].flatMap((y) => [...rowRun(y, 11, [4, 6, 4], 'right'), ...rowRun(15 - y, 6, [4, 6, 4], 'left')]),
      car(4, 'up', 10, 5), car(4, 'down', 13, 9),
    ],
  },
]

export const TOTAL_LEVELS = PARKING_LEVELS.length
