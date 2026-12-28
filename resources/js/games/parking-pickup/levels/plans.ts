import type { LevelPlan } from './generator'

type Shape = Omit<LevelPlan, 'boarding' | 'places' | 'random'>
const loop = (places: number, random: number, shape: Shape): LevelPlan => ({ boarding: 'loop', places, random, ...shape })
const twoLines = (places: number, random: number, shape: Shape): LevelPlan => ({ boarding: 'two-lines', places, random, ...shape })
const strict = (random: number, shape: Shape): LevelPlan => ({ boarding: 'strict', places: 1, random, ...shape })

/** What each campaign level should contain, and how often random tapping should beat it. */
export const LEVEL_PLANS: readonly LevelPlan[] = [
  // First shift: tapping, blocking, sizes, then a first look at the other two ways to board.
  loop(8, 1, { colors: 2, cars: 3, vans: 0, buses: 0 }),
  loop(8, 1, { colors: 3, cars: 5, vans: 0, buses: 0 }),
  loop(8, 0.9, { colors: 3, cars: 4, vans: 2, buses: 0 }),
  strict(0.7, { colors: 3, cars: 5, vans: 1, buses: 0 }),
  loop(8, 0.8, { colors: 4, cars: 5, vans: 2, buses: 1 }),
  twoLines(8, 0.75, { colors: 4, cars: 6, vans: 2, buses: 1, run: 6 }),
  loop(7, 0.6, { colors: 4, cars: 6, vans: 3, buses: 1 }),
  loop(6, 0.45, { colors: 4, cars: 7, vans: 3, buses: 1 }),
  // Red carpet: the VIP and the limo.
  loop(8, 0.7, { colors: 4, cars: 6, vans: 2, buses: 0, limo: true }),
  strict(0.4, { colors: 4, cars: 6, vans: 2, buses: 1, limo: true }),
  loop(7, 0.5, { colors: 4, cars: 7, vans: 3, buses: 1, limo: true }),
  twoLines(7, 0.45, { colors: 4, cars: 7, vans: 3, buses: 1, limo: true, run: 6 }),
  loop(6, 0.35, { colors: 5, cars: 8, vans: 3, buses: 1, limo: true }),
  strict(0.2, { colors: 4, cars: 7, vans: 3, buses: 1, limo: true }),
  twoLines(6, 0.3, { colors: 5, cars: 8, vans: 3, buses: 2, limo: true, run: 6 }),
  loop(5, 0.15, { colors: 5, cars: 8, vans: 4, buses: 2, limo: true }),
  // Taxi stand.
  loop(7, 0.5, { colors: 5, cars: 8, vans: 3, buses: 1, taxis: 1 }),
  strict(0.25, { colors: 4, cars: 7, vans: 3, buses: 1, taxis: 1 }),
  loop(6, 0.3, { colors: 5, cars: 8, vans: 4, buses: 1, taxis: 1, limo: true }),
  twoLines(6, 0.25, { colors: 5, cars: 8, vans: 4, buses: 2, taxis: 1, run: 5 }),
  loop(5, 0.2, { colors: 5, cars: 8, vans: 4, buses: 2, taxis: 1, limo: true }),
  strict(0.08, { colors: 5, cars: 8, vans: 4, buses: 1, taxis: 1, limo: true }),
  twoLines(5, 0.12, { colors: 5, cars: 9, vans: 4, buses: 2, taxis: 1, limo: true, run: 5 }),
  loop(4, 0.06, { colors: 5, cars: 9, vans: 4, buses: 2, taxis: 2, limo: true }),
  // Under wraps: tarps first, then garages.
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
]
