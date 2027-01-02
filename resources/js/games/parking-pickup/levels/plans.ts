import type { LevelPlan } from './generator'

/** A level laid out by hand in `levels.json`, so the generator leaves it alone. */
export type Lesson = Pick<LevelPlan, 'boarding' | 'places' | 'random'> & { teaches: string }

type Shape = Omit<LevelPlan, 'boarding' | 'places' | 'random'>
const loop = (places: number, random: number, shape: Shape): LevelPlan => ({ boarding: 'loop', places, random, ...shape })
const twoLines = (places: number, random: number, shape: Shape): LevelPlan => ({ boarding: 'two-lines', places, random, ...shape })
const lesson = (boarding: LevelPlan['boarding'], places: number, random: number, teaches: string): Lesson => ({ boarding, places, random, teaches })
const strict = (random: number, shape: Shape): LevelPlan => ({ boarding: 'strict', places: 1, random, ...shape })

/** What each campaign level should contain, and how often random tapping should beat it. */
export const LEVEL_PLANS: readonly (LevelPlan | Lesson)[] = [
  // First shift: one idea each, laid out as shapes, then a first real test.
  lesson('loop', 8, 1, 'Two cars in a V: tap one, and its color boards.'),
  lesson('loop', 8, 1, 'A star: vehicles follow their arrows, and the middle one waits for the point in front of it.'),
  lesson('loop', 5, 0.7, 'A fan: four spaces run out, and a bus holds one longer.'),
  lesson('strict', 1, 0.55, 'A cross: only the front person boards, and the colors take turns.'),
  lesson('two-lines', 4, 0.7, 'Wings: each line brings its own colors.'),
  lesson('loop', 4, 0.5, 'A sun: the garage in the middle holds two more cars.'),
  lesson('loop', 4, 0.5, 'A snowflake: the limo is stuck in the middle while the VIP fills a place in the loop.'),
  loop(6, 0.45, { colors: 4, cars: 7, vans: 3, buses: 1 }),
  // Red carpet: the VIP and the limo, with a garage now and then.
  loop(8, 0.7, { colors: 4, cars: 6, vans: 2, buses: 0, limo: true }),
  strict(0.4, { colors: 4, cars: 6, vans: 2, buses: 1, limo: true }),
  loop(7, 0.5, { colors: 4, cars: 5, vans: 3, buses: 1, limo: true, garages: [2] }),
  twoLines(7, 0.45, { colors: 4, cars: 7, vans: 3, buses: 1, limo: true, run: 6 }),
  loop(6, 0.35, { colors: 5, cars: 8, vans: 3, buses: 1, limo: true }),
  strict(0.2, { colors: 4, cars: 7, vans: 3, buses: 1, limo: true }),
  twoLines(6, 0.3, { colors: 5, cars: 5, vans: 3, buses: 2, limo: true, garages: [3], run: 6 }),
  loop(5, 0.15, { colors: 5, cars: 8, vans: 4, buses: 2, limo: true }),
  // Taxi stand.
  loop(7, 0.5, { colors: 5, cars: 8, vans: 3, buses: 1, taxis: 1 }),
  strict(0.25, { colors: 4, cars: 7, vans: 3, buses: 1, taxis: 1 }),
  loop(6, 0.3, { colors: 5, cars: 5, vans: 4, buses: 1, taxis: 1, limo: true, garages: [3] }),
  twoLines(6, 0.25, { colors: 5, cars: 8, vans: 4, buses: 2, taxis: 1, run: 5 }),
  loop(5, 0.2, { colors: 5, cars: 8, vans: 4, buses: 2, taxis: 1, limo: true }),
  strict(0.08, { colors: 5, cars: 8, vans: 4, buses: 1, taxis: 1, limo: true }),
  twoLines(5, 0.12, { colors: 5, cars: 6, vans: 4, buses: 2, taxis: 1, limo: true, garages: [3], run: 5 }),
  loop(4, 0.06, { colors: 5, cars: 9, vans: 4, buses: 2, taxis: 2, limo: true }),
  // Under wraps: tarps first, then garages that matter more.
  loop(6, 0.35, { colors: 5, cars: 8, vans: 4, buses: 1, tarps: 3 }),
  twoLines(6, 0.25, { colors: 5, cars: 8, vans: 4, buses: 2, tarps: 3, run: 5 }),
  strict(0.12, { colors: 5, cars: 8, vans: 4, buses: 1, tarps: 3, taxis: 1 }),
  loop(6, 0.25, { colors: 5, cars: 7, vans: 3, buses: 1, garages: [3] }),
  twoLines(5, 0.15, { colors: 5, cars: 7, vans: 3, buses: 2, garages: [3], limo: true, run: 5 }),
  loop(5, 0.12, { colors: 5, cars: 6, vans: 4, buses: 2, garages: [3, 2], tarps: 2 }),
  strict(0.04, { colors: 5, cars: 7, vans: 4, buses: 1, garages: [3], limo: true }),
  loop(4, 0.03, { colors: 6, cars: 7, vans: 4, buses: 2, garages: [3, 3], tarps: 3, taxis: 1 }),
  // Convoy: chained pairs that need two spaces at once.
  loop(6, 0.25, { colors: 5, cars: 7, vans: 3, buses: 1, convoys: 1 }),
  strict(0.06, { colors: 5, cars: 6, vans: 3, buses: 1, convoys: 1, taxis: 1 }),
  twoLines(6, 0.12, { colors: 5, cars: 6, vans: 3, buses: 2, convoys: 2, run: 5 }),
  loop(5, 0.08, { colors: 5, cars: 6, vans: 4, buses: 2, convoys: 2, limo: true }),
  twoLines(5, 0.05, { colors: 6, cars: 6, vans: 4, buses: 2, convoys: 1, garages: [3], taxis: 1, run: 5 }),
  strict(0.02, { colors: 6, cars: 6, vans: 4, buses: 1, convoys: 2, limo: true, tarps: 2 }),
  twoLines(4, 0.02, { colors: 6, cars: 7, vans: 4, buses: 2, convoys: 2, limo: true, tarps: 3, run: 5 }),
  loop(4, 0, { colors: 6, cars: 6, vans: 4, buses: 2, convoys: 2, garages: [3], limo: true, taxis: 1, tarps: 3 }),
  // Breakdowns: some stand still from the start, others give a few moves of warning. Teal arrives at 45, white at 49.
  loop(6, 0.35, { colors: 5, cars: 6, vans: 3, buses: 1, broken: 1 }),
  loop(6, 0.3, { colors: 5, cars: 7, vans: 3, buses: 1, warned: 1 }),
  strict(0.25, { colors: 4, cars: 7, vans: 3, buses: 1, broken: 1 }),
  twoLines(6, 0.25, { colors: 5, cars: 7, vans: 3, buses: 2, broken: 1, warned: 1, run: 5 }),
  loop(7, 0.18, { colors: 7, cars: 9, vans: 4, buses: 1, warned: 1 }),
  loop(6, 0.1, { colors: 7, cars: 7, vans: 4, buses: 1, broken: 1, garages: [3], tarps: 2 }),
  strict(0.1, { colors: 6, cars: 8, vans: 4, buses: 1, warned: 2, limo: true }),
  twoLines(6, 0.12, { colors: 7, cars: 7, vans: 4, buses: 2, broken: 2, taxis: 1, run: 5 }),
  loop(6, 0.1, { colors: 8, cars: 9, vans: 4, buses: 2, warned: 2, tarps: 3 }),
  loop(5, 0.03, { colors: 8, cars: 9, vans: 4, buses: 2, broken: 1, warned: 2, limo: true, taxis: 1 }),
]
