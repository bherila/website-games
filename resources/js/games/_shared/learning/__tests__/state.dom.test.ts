import { definitionRowKey, type GameDataSlotInput } from '../../gameDataPersistence'
import { type CardMemory, LEARNING_DATA, type LearningState, learningState, updateLearning } from '../state'

type Rows = Parameters<typeof LEARNING_DATA.decode>[0]

const asRows = (slots: readonly GameDataSlotInput[]): Rows => new Map(slots.map((slot) => [
  definitionRowKey(slot.scope, slot.slot), { ...slot, game: 'learning' as const, revision: 1, updatedAt: null },
]))

const STATE: LearningState = {
  subject: 'mandarin', cardsPerBreak: 3, gapMinutes: 10, pinyin: 'always', points: 12,
  cards: Object.fromEntries(Array.from({ length: 600 }, (_, index): [string, CardMemory] => [`mandarin:some-word-${index}`, [6, 30_959_420, 30_959_420]])),
}

beforeEach(() => window.localStorage.clear())

it('spreads the cards over rows the server accepts, and reads them back', () => {
  const slots = LEARNING_DATA.encode(STATE)

  for (const { data, scope, slot } of slots) {
    expect(`${scope}/${slot}`).toMatch(/^profile\/(inventory|cards-[1-8])$/)
    expect(JSON.stringify(data).length).toBeLessThanOrEqual(8_192)
  }
  expect(LEARNING_DATA.decode(asRows(slots))).toEqual(STATE)
  expect(LEARNING_DATA.decode(new Map())).toBeNull()
})

it('falls back to a default for anything it does not know', () => {
  expect(LEARNING_DATA.parse({ subject: 'klingon', cardsPerBreak: 9, points: -4, cards: { a: [1, 2], b: [1, 2, 3], c: 'x' } })).toEqual({
    subject: null, cardsPerBreak: 2, gapMinutes: 3, pinyin: 'after-answer', points: 0, cards: { b: [1, 2, 3] },
  })
  window.localStorage.setItem('bwh.learning.v1', '{broken')
  expect(learningState().subject).toBeNull()
})

it('remembers a choice for the visit when storage is full', () => {
  const setItem = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('full') })
  updateLearning({ subject: 'mandarin' })
  expect(learningState().subject).toBe('mandarin')
  setItem.mockRestore()
  updateLearning({ subject: null })
  expect(JSON.parse(window.localStorage.getItem('bwh.learning.v1')!)).toMatchObject({ subject: null })
})
