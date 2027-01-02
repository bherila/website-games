import { canTap, copyState, isBroken, isFree, outcome, settle, tap } from './rules'
import { type GameState, VEHICLES } from './types'

export type Random = () => number

export function seededRandom(seed: number): Random {
  let value = seed | 0
  return () => {
    value = (value + 0x6d2b79f5) | 0
    let mixed = Math.imul(value ^ (value >>> 15), 1 | value)
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
  }
}

export const pickWith = (random: Random) => (choices: number): number => Math.floor(random() * choices)

/** Plays a fixed order, letting everyone board between moves. */
export function replay(start: GameState, order: readonly number[], random?: Random): boolean {
  const state = copyState(start)
  const pick = random && pickWith(random)
  settle(state, pick)
  for (const id of order) {
    if (outcome(state) === 'won') return true
    if (!tap(state, id)) return false
    settle(state, pick)
  }
  return outcome(state) === 'won'
}

type Player = (state: GameState, choices: number[], random: Random) => number

/** Taps anything that answers, the repair truck included. */
export const randomPlayer: Player = (_, choices, random) => choices[Math.floor(random() * choices.length)]!

/** Sends whichever vehicle would fill most from the loop and the next four people. */
export const carefulPlayer: Player = (state, choices, random) => {
  const inView = [
    ...state.loop.flatMap((person) => (person === null ? [] : [state.people[person]!])),
    ...state.people.slice(state.next, state.next + 4),
  ]
  const worth = (id: number): number => {
    const vehicle = state.vehicles[id]!
    const { kind, color } = vehicle
    // A repair is worth a space while it is early, but not the last one.
    if (isBroken(vehicle)) return state.spaces.filter((_, space) => space > 0 && isFree(state, space)).length > 1 ? 0.8 : 0.01
    if (kind === 'limo') return inView.includes('vip') ? 99 : 0
    const { seats } = VEHICLES[kind]
    return inView.filter((person) => person === color).length / seats + random() * 0.01
  }
  return choices.map((id) => ({ id, value: worth(id) })).reduce((best, choice) => (choice.value > best.value ? choice : best)).id
}

/** As careful, but leaves every breakdown alone until nothing else can move. */
export const lateRepairPlayer: Player = (state, choices, random) => {
  const drivers = choices.filter((id) => !isBroken(state.vehicles[id]!))
  return drivers.length ? carefulPlayer(state, drivers, random) : choices[0]!
}

export function playOut(start: GameState, player: Player, random: Random): boolean {
  const state = copyState(start)
  settle(state)
  while (outcome(state) === 'playing') {
    tap(state, player(state, state.vehicles.flatMap((_, id) => (canTap(state, id) ? [id] : [])), random))
    settle(state)
  }
  return outcome(state) === 'won'
}

export function winRate(start: GameState, player: Player, games: number, seed = 1): number {
  const random = seededRandom(seed)
  return Array.from({ length: games }, () => playOut(start, player, random)).filter(Boolean).length / games
}
