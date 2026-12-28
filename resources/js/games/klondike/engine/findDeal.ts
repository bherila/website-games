import type { DealOptions } from '../gameTypes'
import { type Card, shuffledDeck } from './cards'
import { solve } from './solver'

/** Time given to the search before the page gets a turn, in milliseconds. */
const SLICE_MS = 12

/**
 * Shuffles a deal. With `winnable` on, shuffles until the solver has won one; that needs no
 * network and usually takes a fraction of a second, in slices so the page keeps responding.
 */
export async function findDeal({ drawCount, winnable }: DealOptions, random: () => number, signal: AbortSignal): Promise<Card[]> {
  let sliceStart = performance.now()
  const breathe = async (): Promise<void> => {
    if (performance.now() - sliceStart <= SLICE_MS) return
    await new Promise((resolve) => { setTimeout(resolve, 0) })
    signal.throwIfAborted()
    sliceStart = performance.now()
  }

  for (;;) {
    const deck = shuffledDeck(random)
    if (!winnable) return deck

    const search = solve(deck, drawCount)
    let step = search.next()
    while (!step.done) {
      await breathe()
      step = search.next()
    }
    if (step.value) return deck
    await breathe()
  }
}
