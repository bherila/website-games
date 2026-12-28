import { nextRandom } from '../../2048/engine/rng'
import type { Card } from '../engine/cards'

const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']

/** Cards by name: `cards('10H AS')`. */
export function cards(names: string): Card[] {
  return names.split(' ').filter(Boolean).map((name) => RANKS.indexOf(name.slice(0, -1)) * 4 + 'SHCD'.indexOf(name.slice(-1)))
}

export function seededRandom(seed: number): () => number {
  let state = seed

  return () => {
    const draw = nextRandom(state)
    state = draw.seed

    return draw.value
  }
}
