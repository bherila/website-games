/**
 * The rules of Klondike: the table, which moves are legal, and what each one does. Pure and
 * immutable; the screen, the saved game and the solver's proof all go through `applyMove`.
 */
import { type Card, DECK_SIZE, isRed, KING, rankOf, RANKS, type SuitIndex, suitOf } from './cards'

export type DrawCount = 1 | 3
export const DRAW_COUNTS: readonly DrawCount[] = [1, 3]

export type ColumnIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6
export const COLUMN_INDEXES: readonly ColumnIndex[] = [0, 1, 2, 3, 4, 5, 6]

export type FoundationId = `f${SuitIndex}`
export type ColumnId = `c${ColumnIndex}`
/** A pile a card can be moved from or to. The stock is only ever drawn from. */
export type PileId = 'waste' | FoundationId | ColumnId

export interface Column {
  /** Face-down cards, deepest first. */
  down: readonly Card[]
  /** Face-up cards, the one nearest the player last. */
  up: readonly Card[]
}

export interface Table {
  /** Face down; the last card is drawn next. */
  stock: readonly Card[]
  /** Face up; the last card is the one in play. */
  waste: readonly Card[]
  /** How many cards each suit has built up from its ace. */
  foundations: readonly number[]
  columns: readonly Column[]
}

/** Turning cards from the stock, or turning the finished waste back over into a new stock. */
export interface DrawMove {
  type: 'draw'
}

/** Moving the last `count` cards of one pile onto another. */
export interface CardMove {
  type: 'cards'
  from: PileId
  to: PileId
  count: number
}

export type Move = DrawMove | CardMove

export const DRAW: DrawMove = { type: 'draw' }

/** Deals a shuffled pack: one card to the first column up to seven to the last, the rest to the stock. */
export function dealTable(deck: readonly Card[]): Table {
  let next = 0
  const columns = COLUMN_INDEXES.map((index): Column => {
    const down = deck.slice(next, next + index)
    const up = deck.slice(next + index, next + index + 1)
    next += index + 1

    return { down, up }
  })

  return { stock: deck.slice(next), waste: [], foundations: [0, 0, 0, 0], columns }
}

export function isWon(table: Table): boolean {
  return table.foundations.every((height) => height === RANKS)
}

export function foundationId(suit: SuitIndex): FoundationId {
  return `f${suit}`
}

export function columnId(index: ColumnIndex): ColumnId {
  return `c${index}`
}

/** The index inside a pile name, or null for the waste. */
function pileIndex(pile: PileId): number | null {
  return pile === 'waste' ? null : Number(pile.slice(1))
}

export function isFoundation(pile: PileId): pile is FoundationId {
  return pile.startsWith('f')
}

export function isColumn(pile: PileId): pile is ColumnId {
  return pile.startsWith('c')
}

export function columnOf(table: Table, pile: ColumnId): Column {
  return table.columns[pileIndex(pile)!]!
}

/** The card a foundation shows, or null before its ace. */
export function foundationTop(table: Table, suit: SuitIndex): Card | null {
  const height = table.foundations[suit]!

  return height === 0 ? null : (height - 1) * 4 + suit
}

/** The cards a move would pick up, top of the run first; empty when they can't be picked up. */
export function cardsToMove(table: Table, from: PileId, count: number): readonly Card[] {
  if (isColumn(from)) {
    const { up } = columnOf(table, from)

    return count >= 1 && count <= up.length ? up.slice(-count) : []
  }
  if (count !== 1) return []
  if (from === 'waste') return table.waste.slice(-1)
  const top = foundationTop(table, pileIndex(from) as SuitIndex)

  return top === null ? [] : [top]
}

function accepts(table: Table, to: PileId, cards: readonly Card[]): boolean {
  const card = cards[0]!
  if (to === 'waste') return false
  if (isFoundation(to)) {
    const suit = pileIndex(to)

    return cards.length === 1 && suitOf(card) === suit && rankOf(card) === table.foundations[suit]
  }
  const target = columnOf(table, to).up.at(-1)

  return target === undefined
    ? rankOf(card) === KING
    : rankOf(target) === rankOf(card) + 1 && isRed(target) !== isRed(card)
}

export function isLegal(table: Table, move: Move): boolean {
  if (move.type === 'draw') return table.stock.length + table.waste.length > 0
  if (move.from === move.to) return false
  const cards = cardsToMove(table, move.from, move.count)

  return cards.length > 0 && accepts(table, move.to, cards)
}

/** The table after a move, or null when the rules don't allow it. */
export function applyMove(table: Table, move: Move, drawCount: DrawCount): Table | null {
  if (!isLegal(table, move)) return null
  if (move.type === 'draw') return draw(table, drawCount)

  const cards = cardsToMove(table, move.from, move.count)
  const foundations = [...table.foundations]
  const columns = [...table.columns]
  let waste = table.waste

  if (move.from === 'waste') {
    waste = waste.slice(0, -1)
  } else {
    const from = pileIndex(move.from)!
    if (isFoundation(move.from)) {
      foundations[from]!--
    } else {
      const { down, up } = columns[from]!
      const left = up.slice(0, -move.count)
      // A face-down card turns over as soon as nothing covers it.
      columns[from] = left.length > 0 ? { down, up: left } : { down: down.slice(0, -1), up: down.slice(-1) }
    }
  }

  const to = pileIndex(move.to)!
  if (isFoundation(move.to)) {
    foundations[to]!++
  } else {
    const target = columns[to]!
    columns[to] = { down: target.down, up: [...target.up, ...cards] }
  }

  return { stock: table.stock, waste, foundations, columns }
}

function draw(table: Table, drawCount: DrawCount): Table {
  if (table.stock.length === 0) {
    return { ...table, stock: table.waste.toReversed(), waste: [] }
  }

  return {
    ...table,
    stock: table.stock.slice(0, -drawCount),
    waste: [...table.waste, ...table.stock.slice(-drawCount).toReversed()],
  }
}

/** Where a face-up card is, with the number of cards that move along with it; null when it can't move. */
export function locateCard(table: Table, card: Card): { from: PileId, count: number } | null {
  if (table.waste.at(-1) === card) return { from: 'waste', count: 1 }
  const suit = suitOf(card)
  if (foundationTop(table, suit) === card) return { from: foundationId(suit), count: 1 }
  for (const index of COLUMN_INDEXES) {
    const { up } = table.columns[index]!
    const position = up.indexOf(card)
    if (position !== -1) return { from: columnId(index), count: up.length - position }
  }

  return null
}

/**
 * Where a tapped card goes: its foundation when it can, then a column with cards, then an empty
 * column if that frees something. A foundation card stays put; it has to be dragged back.
 */
export function bestMove(table: Table, card: Card): CardMove | null {
  const place = locateCard(table, card)
  if (!place || isFoundation(place.from)) return null
  const columns = COLUMN_INDEXES.toSorted((a, b) => Number(table.columns[a]!.up.length === 0) - Number(table.columns[b]!.up.length === 0))

  for (const to of [foundationId(suitOf(card)), ...columns.map(columnId)]) {
    const move: CardMove = { type: 'cards', ...place, to }
    if (isLegal(table, move) && !isPointless(table, move)) return move
  }

  return null
}

/** Moving a whole column that starts with a king into another empty column changes nothing. */
function isPointless(table: Table, { from, to, count }: CardMove): boolean {
  if (!isColumn(from) || !isColumn(to)) return false
  const source = columnOf(table, from)

  return source.down.length === 0 && source.up.length === count && columnOf(table, to).up.length === 0
}

/**
 * The moves that finish a game with nothing left to decide, or null while there is. Every card
 * has to be face up, and playing each card to its foundation as it comes has to win.
 */
export function finishingMoves(table: Table, drawCount: DrawCount): Move[] | null {
  if (isWon(table) || table.columns.some(({ down }) => down.length > 0)) return null
  const moves: Move[] = []
  let current = table
  let drawsWithoutPlay = 0

  while (!isWon(current)) {
    const from = (['waste', ...COLUMN_INDEXES.map(columnId)] as PileId[]).find((pile) => {
      const card = cardsToMove(current, pile, 1)[0]

      return card !== undefined && rankOf(card) === current.foundations[suitOf(card)]
    })
    const move: Move = from === undefined
      ? DRAW
      : { type: 'cards', from, to: foundationId(suitOf(cardsToMove(current, from, 1)[0]!)), count: 1 }
    // Two full trips through the pack without a play means none is coming.
    drawsWithoutPlay = from === undefined ? drawsWithoutPlay + 1 : 0
    const next = drawsWithoutPlay > 2 * DECK_SIZE ? null : applyMove(current, move, drawCount)
    if (!next) return null
    moves.push(move)
    current = next
  }

  return moves
}

/** A move as short text for the saved game: `d`, or `from>to` with a card count above one. */
export function encodeMove(move: Move): string {
  if (move.type === 'draw') return 'd'
  const from = move.from === 'waste' ? 'w' : move.from

  return `${from}>${move.to}${move.count > 1 ? `*${move.count}` : ''}`
}

export function decodeMove(text: string): Move | null {
  if (text === 'd') return DRAW
  const match = /^(w|f[0-3]|c[0-6])>(f[0-3]|c[0-6])(?:\*(\d{1,2}))?$/.exec(text)
  if (!match) return null

  return {
    type: 'cards',
    from: match[1] === 'w' ? 'waste' : match[1] as PileId,
    to: match[2] as PileId,
    count: match[3] === undefined ? 1 : Number(match[3]),
  }
}
