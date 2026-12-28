import { shuffledDeck } from '../engine/cards'
import { findDeal } from '../engine/findDeal'
import { solve } from '../engine/solver'
import { applyMove, dealTable, type DrawCount, isWon, type Move } from '../engine/table'
import { cards, seededRandom } from './testCards'

function solution(deck: readonly number[], drawCount: DrawCount, limit?: number): Move[] | null {
  const search = solve(deck, drawCount, limit)
  for (;;) {
    const step = search.next()
    if (step.done) return step.value
  }
}

function wins(deck: readonly number[], moves: readonly Move[], drawCount: DrawCount): boolean {
  let table = dealTable(deck)
  for (const move of moves) {
    const next = applyMove(table, move, drawCount)
    if (!next) return false
    table = next
  }

  return isWon(table)
}

describe.each([1, 3] as const)('solving draw %i', (drawCount) => {
  it('only claims a win it can play out by the rules, and finds plenty', () => {
    const random = seededRandom(52)
    let solved = 0
    for (let deal = 0; deal < 40; deal++) {
      const deck = shuffledDeck(random)
      const moves = solution(deck, drawCount, 4_000)
      if (!moves) continue
      solved++
      expect(wins(deck, moves, drawCount)).toBe(true)
    }
    expect(solved).toBeGreaterThan(12)
  })

  it('deals a winnable game when asked to', async () => {
    const random = seededRandom(7)
    for (let deal = 0; deal < 5; deal++) {
      const deck = await findDeal({ drawCount, winnable: true }, random, new AbortController().signal)
      expect(new Set(deck).size).toBe(52)
      expect(wins(deck, solution(deck, drawCount) ?? [], drawCount)).toBe(true)
    }
  })
})

/** The aces, sevens and queens are all face down, and nothing in sight can move without one. */
const DEAD_DEAL = cards([
  '8S', 'AS 8H', 'AH AC 8C', 'AD 7S 7H 8D', '7C 7D QS QH KS', 'QC QD 2S 2H 2C KC', '2D 3S 3H 3C 3D 4S KH',
  '4H 4C 4D 5S 5H 5C 5D 6S 6H 6C 6D 9S 9H 9C 9D 10S 10H 10C 10D JS JH JC JD KD',
].join(' '))

/** Random numbers that make every shuffle come out as this deck. */
function alwaysShuffles(deck: readonly number[]): () => number {
  const current = Array.from({ length: 52 }, (_, card) => card)
  const numbers: number[] = []
  for (let last = 51; last > 0; last--) {
    const pick = current.indexOf(deck[last]!)
    numbers.push((pick + 0.5) / (last + 1))
    ;[current[last], current[pick]] = [current[pick]!, current[last]!]
  }
  let next = 0

  return () => numbers[next++ % numbers.length]!
}

it('gives up on a deal it cannot win', () => {
  expect(new Set(DEAD_DEAL).size).toBe(52)
  expect(solution(DEAD_DEAL, 1)).toBeNull()
  expect(solution(DEAD_DEAL, 3)).toBeNull()
  expect(shuffledDeck(alwaysShuffles(DEAD_DEAL))).toEqual(DEAD_DEAL)
})

describe('with the guarantee off', () => {
  it('deals the first shuffle, whatever it is', async () => {
    const deck = await findDeal({ drawCount: 1, winnable: false }, seededRandom(3), new AbortController().signal)

    expect(deck).toEqual(shuffledDeck(seededRandom(3)))
  })
})

it('stops looking when the deal is no longer wanted', async () => {
  const search = new AbortController()
  // The solver gives up on this deal every time, so only the abort can end the search.
  const looking = findDeal({ drawCount: 3, winnable: true }, alwaysShuffles(DEAD_DEAL), search.signal)
  search.abort()

  await expect(looking).rejects.toThrow()
})
