import { EXTRA_DECKS } from '../extraDecks'
import { nextCards } from '../schedule'

it.each(Object.entries(EXTRA_DECKS))('offers three distinct choices for every %s prompt', (subject, deck) => {
  expect(new Set(deck.map(({ id }) => id)).size).toBe(24)
  for (const item of deck) {
    expect(item.id.startsWith(subject + ':')).toBe(true)
    const [card] = nextCards(deck, { [item.id]: [3, 0, 0] }, 1, 1_000_000, () => 0.9)
    if (card?.kind !== 'choice') throw new Error(item.id)
    expect(new Set(card.options.map((option) => option.text)).size).toBe(3)
    expect(card.options[card.correct]).toEqual(item[card.ask])
    if (subject === 'math') expect(card.ask).toBe('meaning')
  }
})
