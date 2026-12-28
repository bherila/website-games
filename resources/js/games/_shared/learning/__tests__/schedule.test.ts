import type { DeckItem } from '../deck'
import { MANDARIN_DECK } from '../mandarinDeck'
import { type LearningCard, nextCards, remember } from '../schedule'
import type { CardMemory } from '../state'

const HOUR = 60
const DAY = 24 * HOUR

const deck: readonly DeckItem[] = Array.from({ length: 12 }, (_, index) => ({
  id: `w${index}`,
  term: { text: String.fromCharCode(0x4e00 + index), lang: 'zh-Hans' },
  reading: { text: `r${index}`, lang: 'zh-Latn-pinyin' },
  meaning: { text: `m${index}`, lang: 'en' },
}))

const summary = (cards: readonly LearningCard[]): string[] => cards.map(({ item, kind }) => `${kind} ${item.id}`)

describe('nextCards', () => {
  it('starts with new cards in deck order', () => {
    expect(summary(nextCards(deck, {}, 2, 0))).toEqual(['meet w0', 'meet w1'])
  })

  it('asks what is due first and keeps one place for something new', () => {
    const memories: Record<string, CardMemory> = { w0: [1, 0, 0], w1: [0, 5, 5], w2: [0, 3, 3] }

    expect(summary(nextCards(deck, memories, 3, DAY))).toEqual(['choice w2', 'choice w1', 'meet w3'])
    expect(summary(nextCards(deck, memories, 1, DAY))).toEqual(['choice w2'])
  })

  it('holds new cards back while six are still being learned', () => {
    const memories = Object.fromEntries(deck.slice(0, 6).map(({ id }, index): [string, CardMemory] => [id, [1, 0, index]]))

    expect(summary(nextCards(deck, memories, 2, HOUR))).toEqual(['choice w0', 'choice w1'])
  })

  it('keeps practising what was seen longest ago once nothing is due or new', () => {
    const memories = Object.fromEntries(deck.map(({ id }, index): [string, CardMemory] => [id, [6, 0, 100 - index]]))

    expect(summary(nextCards(deck, memories, 2, HOUR))).toEqual(['choice w11', 'choice w10'])
  })
})

describe('remember', () => {
  it('waits longer after each right answer that was due', () => {
    const met = remember(undefined, 'seen', 0)
    const first = remember(met, 'correct', 10)
    const second = remember(first, 'correct', 10 + DAY)

    expect([met, first, second]).toEqual([[0, 0, 0], [1, 10, 10], [2, 10 + DAY, 10 + DAY]])
  })

  it('does not count extra practice towards the next step', () => {
    expect(remember([2, 0, 0], 'correct', HOUR)).toEqual([2, 0, HOUR])
  })

  it.each(['wrong', 'unknown'] as const)('starts over after %s, also in extra practice', (answer) => {
    expect(remember([4, 0, 0], answer, HOUR)).toEqual([0, HOUR, HOUR])
  })
})

describe('the Mandarin deck', () => {
  it('gives every card two different wrong answers, either way round', () => {
    for (const item of MANDARIN_DECK) {
      for (const random of [() => 0.1, () => 0.9]) {
        const [card] = nextCards(MANDARIN_DECK, { [item.id]: [1, 0, 0] }, 1, 2 * DAY, random)
        if (card?.kind !== 'choice') throw new Error(`${item.id} was not asked`)
        expect(new Set(card.options.map(({ text }) => text)).size).toBe(3)
        expect(card.options[card.correct]).toEqual(item[card.ask])
      }
    }
  })

  it('has labels short enough for a button', () => {
    for (const { id, meaning } of MANDARIN_DECK) expect([id, meaning.text.length <= 40 && meaning.text.length > 0]).toEqual([id, true])
  })
})
