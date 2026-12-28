/** Where everything sits on the table, for a playfield of any size. All values are pixels. */
import { type Card, DECK_SIZE, SUIT_INDEXES } from '../engine/cards'
import { COLUMN_INDEXES, columnId, type DrawCount, foundationId, isColumn, type PileId, type Table } from '../engine/table'

export interface Size {
  width: number
  height: number
}

export interface Rect extends Size {
  x: number
  y: number
}

export type SlotId = PileId | 'stock'

export interface CardPlace {
  slot: SlotId
  x: number
  y: number
  /** Paint order; higher covers lower. */
  z: number
  faceUp: boolean
}

export interface BoardLayout {
  card: Size
  /** By card. */
  places: readonly CardPlace[]
  /** The empty outline of each pile. */
  slots: Record<SlotId, Rect>
}

const CARD_ASPECT = 1.4
const MAX_CARD_WIDTH = 124
/** Card heights a playfield should have room for, so a short window gets smaller cards. */
const MIN_CARD_ROWS = 3.5
/** How much of a covered card shows, as a share of its height: more on a tall table, such as a phone's. */
const COMPACT_STEPS = { up: 0.28, down: 0.13 }
const ROOMY_STEPS = { up: 0.36, down: 0.16 }
/** Card heights that let the longest column, six cards face down under a full run, use the roomy steps. */
const ROOMY_ROWS = 6.4
/** Drawn cards that stay visible side by side. */
const VISIBLE_WASTE = 3

export function layoutBoard(table: Table, field: Size, drawCount: DrawCount): BoardLayout {
  const gap = Math.max(3, Math.min(14, field.width * 0.012))
  const width = Math.max(20, Math.min(MAX_CARD_WIDTH, (field.width - 6 * gap) / 7, field.height / MIN_CARD_ROWS / CARD_ASPECT))
  const card = { width, height: width * CARD_ASPECT }
  const left = (field.width - 7 * width - 6 * gap) / 2
  const columnTop = card.height + Math.max(10, gap * 2)
  const at = (column: number, y: number): Rect => ({ x: left + column * (width + gap), y, ...card })

  const slots = { stock: at(0, 0), waste: at(1, 0) } as Record<SlotId, Rect>
  for (const suit of SUIT_INDEXES) slots[foundationId(suit)] = at(3 + suit, 0)
  for (const column of COLUMN_INDEXES) slots[columnId(column)] = at(column, columnTop)

  const places = Array.from<CardPlace>({ length: DECK_SIZE })
  const place = (cardId: Card, slot: SlotId, z: number, faceUp: boolean, dx = 0, dy = 0): void => {
    places[cardId] = { slot, x: slots[slot].x + dx, y: slots[slot].y + dy, z, faceUp }
  }

  table.stock.forEach((cardId, index) => place(cardId, 'stock', index, false))

  // The fan of drawn cards has to end before the first foundation.
  const visible = drawCount === 1 ? 1 : Math.min(VISIBLE_WASTE, table.waste.length)
  const wasteStep = (width + gap) / (VISIBLE_WASTE - 1) - gap / 2
  table.waste.forEach((cardId, index) => {
    place(cardId, 'waste', index, true, Math.max(0, index - (table.waste.length - visible)) * wasteStep)
  })

  for (const suit of SUIT_INDEXES) {
    for (let rank = 0; rank < table.foundations[suit]!; rank++) place(rank * 4 + suit, foundationId(suit), rank, true)
  }

  const columnHeight = field.height - columnTop
  const steps = columnHeight >= ROOMY_ROWS * card.height ? ROOMY_STEPS : COMPACT_STEPS
  for (const index of COLUMN_INDEXES) {
    const { down, up } = table.columns[index]!
    const wanted = (down.length * steps.down + Math.max(0, up.length - 1) * steps.up) * card.height
    // A long column closes up rather than running off the table.
    const squeeze = Math.min(1, Math.max(0, columnHeight - card.height) / Math.max(1, wanted))
    const downStep = steps.down * card.height * squeeze
    const upStep = steps.up * card.height * squeeze
    down.forEach((cardId, depth) => place(cardId, columnId(index), depth, false, 0, depth * downStep))
    up.forEach((cardId, depth) => place(cardId, columnId(index), down.length + depth, true, 0, down.length * downStep + depth * upStep))
  }

  return { card, places, slots }
}

/** The pile under a dragged card: the one it covers most, out of those that would take it. */
export function dropTarget(layout: BoardLayout, dragged: Rect, candidates: readonly PileId[]): PileId | null {
  let best: PileId | null = null
  let bestArea = 0
  for (const pile of candidates) {
    const slot = layout.slots[pile]
    const lowest = isColumn(pile)
      ? Math.max(slot.y, ...layout.places.filter((place) => place.slot === pile).map((place) => place.y))
      : slot.y
    const width = Math.min(dragged.x + dragged.width, slot.x + slot.width) - Math.max(dragged.x, slot.x)
    const height = Math.min(dragged.y + dragged.height, lowest + slot.height) - Math.max(dragged.y, slot.y)
    if (width > 0 && height > 0 && width * height > bestArea) {
      best = pile
      bestArea = width * height
    }
  }

  return best
}
