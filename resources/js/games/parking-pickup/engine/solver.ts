import { canSend, copyState, outcome, send, settle } from './rules'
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
    if (!send(state, id)) return false
    settle(state, pick)
  }
  return outcome(state) === 'won'
}

type Player = (state: GameState, choices: number[], random: Random) => number

/** Taps any vehicle that can go. */
export const randomPlayer: Player = (_, choices, random) => choices[Math.floor(random() * choices.length)]!

/** Sends whichever vehicle would fill most from the loop and the next four people. */
export const carefulPlayer: Player = (state, choices, random) => {
  const inView = [
    ...state.loop.flatMap((person) => (person === null ? [] : [state.people[person]!])),
    ...state.people.slice(state.next, state.next + 4),
  ]
  const worth = (id: number): number => {
    const { kind, color } = state.vehicles[id]!
    if (kind === 'limo') return inView.includes('vip') ? 99 : 0
    const { seats } = VEHICLES[kind]
    return inView.filter((person) => person === color).length / seats + random() * 0.01
  }
  return choices.map((id) => ({ id, value: worth(id) })).reduce((best, choice) => (choice.value > best.value ? choice : best)).id
}

export function playOut(start: GameState, player: Player, random: Random): boolean {
  const state = copyState(start)
  settle(state)
  while (outcome(state) === 'playing') {
    send(state, player(state, state.vehicles.flatMap((_, id) => (canSend(state, id) ? [id] : [])), random))
    settle(state)
  }
  return outcome(state) === 'won'
}

export function winRate(start: GameState, player: Player, games: number, seed = 1): number {
  const random = seededRandom(seed)
  return Array.from({ length: games }, () => playOut(start, player, random)).filter(Boolean).length / games
}
