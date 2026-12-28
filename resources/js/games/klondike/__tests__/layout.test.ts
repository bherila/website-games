import { type BoardLayout, dropTarget, layoutBoard, type Size } from '../board/layout'
import { DECK_SIZE } from '../engine/cards'
import { applyMove, dealTable, DRAW, type Table } from '../engine/table'

const DECK = Array.from({ length: DECK_SIZE }, (_, card) => card)
const PORTRAIT_PHONE = { width: 359, height: 660 }
/** An iPhone's playfield beside its toolbar, in full screen, in Safari, and on the smallest one. */
const SIDEWAYS_PHONES = [{ width: 638, height: 361 }, { width: 638, height: 300 }, { width: 440, height: 280 }]

function drawn(times: number, drawCount: 1 | 3): Table {
  let table = dealTable(DECK)
  for (let draw = 0; draw < times; draw++) table = applyMove(table, DRAW, drawCount)!

  return table
}

function expectInside({ card, places, slots }: BoardLayout, field: Size): void {
  for (const { x, y } of [...places, ...Object.values(slots)]) {
    expect(x).toBeGreaterThanOrEqual(-0.01)
    expect(y).toBeGreaterThanOrEqual(0)
    expect(x + card.width).toBeLessThanOrEqual(field.width + 0.01)
    expect(y + card.height).toBeLessThanOrEqual(field.height + 0.01)
  }
}

it('keeps the piles over the columns on an upright phone and on a desktop', () => {
  for (const field of [PORTRAIT_PHONE, { width: 1008, height: 740 }]) {
    const { card, slots } = layoutBoard(dealTable(DECK), field, 1)
    expect(slots.f3.y).toBe(slots.stock.y)
    expect(slots.c0.y).toBeGreaterThan(slots.stock.y + card.height)
  }
})

it.each(SIDEWAYS_PHONES)('puts the piles beside the columns on a phone held sideways ($width×$height)', (field) => {
  const layout = layoutBoard(drawn(2, 3), field, 3)
  const { card, slots } = layout
  expectInside(layout, field)
  expect(slots.c0.y).toBe(0)
  expect(slots.stock.x + card.width).toBeLessThan(slots.c0.x)
  expect(slots.c6.x + card.width).toBeLessThan(slots.f0.x)
  expect(slots.f0.y + card.height).toBeLessThan(slots.f1.y)
})

it('gives a phone held sideways bigger cards', () => {
  const upright = layoutBoard(dealTable(DECK), PORTRAIT_PHONE, 1)
  const sideways = layoutBoard(dealTable(DECK), SIDEWAYS_PHONES[0]!, 1)
  expect(sideways.card.width).toBeGreaterThan(upright.card.width * 1.25)
})

it('finds the foundation a card is dropped on at the side', () => {
  const layout = layoutBoard(dealTable(DECK), SIDEWAYS_PHONES[0]!, 1)
  const { x, y } = layout.slots.f2
  expect(dropTarget(layout, { x: x - 20, y: y + 8, ...layout.card }, ['f1', 'f2', 'c6'])).toBe('f2')
})
