import { generateCards } from '../cards'

const list = Array.from({ length: 25 }, (_, i) => String(i)).join('\n')

test('duplicate and blank lines do not count toward the 25 items', () => {
  expect(() => generateCards('item\n  item \n\n'.repeat(26), 2, false)).toThrow('25 different')
  expect(new Set(generateCards(list, 1, false)[0]?.flat()).size).toBe(25)
})

test('returns distinct arrangements with an optional free center', () => {
  const cards = generateCards(list, 10, true)
  expect(new Set(cards.map(card => JSON.stringify(card))).size).toBe(10)
  for (const card of cards) {
    expect(card[2]?.[2]).toBe('Free space')
    expect(new Set(card.flat()).size).toBe(25)
  }
})

test('limits retries when the random source repeats', () => {
  jest.spyOn(Math, 'random').mockReturnValue(0)
  try {
    expect(() => generateCards(list, 2, false)).toThrow('unique cards')
  } finally {
    jest.restoreAllMocks()
  }
})

test.each([0, -1, 1.5, 1001, NaN])('rejects an invalid card count of %s', (count) => {
  expect(() => generateCards(list, count, false)).toThrow('1,000')
})
