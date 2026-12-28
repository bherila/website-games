/**
 * Looks for a way to win a deal, seeing every card. A win it finds is a proof: the moves are
 * played back through the real rules before anyone relies on them. Giving up proves nothing, so
 * a deal without an answer may still be winnable.
 */
import { type Card, isRed, KING, rankOf, RANKS, SUIT_INDEXES, type SuitIndex, suitOf } from './cards'
import {
  applyMove,
  type CardMove,
  COLUMN_INDEXES,
  columnId,
  dealTable,
  DRAW,
  type DrawCount,
  foundationId,
  isWon,
  type Move,
  type PileId,
  type Table,
} from './table'

/** Positions to try before moving on. Most winnable deals fall well inside this. */
export const DEFAULT_POSITION_LIMIT = 12_000

/** How many positions a slice of work covers, so the page stays responsive between slices. */
const POSITIONS_PER_SLICE = 100

/**
 * The same table, laid out for searching. Stock and waste are one list in drawing order, since
 * only the waste's height changes when cards are drawn.
 */
interface Position {
  columns: readonly SearchColumn[]
  foundations: readonly number[]
  /** Stock and waste in the order they are drawn. */
  talon: readonly Card[]
  /** How many talon cards are in the waste. */
  drawn: number
}

interface SearchColumn {
  cards: readonly Card[]
  /** How many of the cards, from the deepest, are face down. */
  down: number
}

interface Step {
  position: Position
  /** The move, with the talon card it plays when it comes from the waste. */
  from: PileId
  to: PileId
  count: number
  card: Card
  /** Higher is tried first. */
  priority: number
}

interface Visit {
  steps: Step[]
  next: number
}

/**
 * Yields between slices of work and returns the winning moves, or null when it gives up. The
 * caller decides how fast to run it.
 */
export function* solve(deck: readonly Card[], drawCount: DrawCount, positionLimit = DEFAULT_POSITION_LIMIT): Generator<void, Move[] | null> {
  const start = toPosition(dealTable(deck))
  const seen = new Set([positionKey(start, drawCount)])
  const path: Step[] = []
  const stack: Visit[] = [{ steps: nextSteps(start, drawCount), next: 0 }]
  let sinceYield = 0

  while (stack.length > 0 && seen.size < positionLimit) {
    const visit = stack.at(-1)!
    const step = visit.steps[visit.next++]
    if (!step) {
      stack.pop()
      path.pop()
      continue
    }
    const key = positionKey(step.position, drawCount)
    if (seen.has(key)) continue
    seen.add(key)
    path.push(step)
    if (step.position.foundations.every((height) => height === RANKS)) return playBack(deck, path, drawCount)
    stack.push({ steps: nextSteps(step.position, drawCount), next: 0 })

    if (++sinceYield >= POSITIONS_PER_SLICE) {
      sinceYield = 0
      yield
    }
  }

  return null
}

/** Turns the search's steps into real moves, drawing where needed, and checks that they win. */
function playBack(deck: readonly Card[], path: readonly Step[], drawCount: DrawCount): Move[] | null {
  const moves: Move[] = []
  let table = dealTable(deck)
  const play = (move: Move): boolean => {
    const next = applyMove(table, move, drawCount)
    if (!next) return false
    table = next
    moves.push(move)

    return true
  }

  for (const { from, to, count, card } of path) {
    if (from === 'waste') {
      // One trip to the end of the pack and one through it again reaches every card there is.
      for (let draws = 0; table.waste.at(-1) !== card; draws++) {
        if (draws > 2 * deck.length || !play(DRAW)) return null
      }
    }
    const move: CardMove = { type: 'cards', from, to, count }
    if (!play(move)) return null
  }

  return isWon(table) ? moves : null
}

function toPosition(table: Table): Position {
  return {
    columns: table.columns.map(({ down, up }) => ({ cards: [...down, ...up], down: down.length })),
    foundations: table.foundations,
    talon: [...table.waste, ...table.stock.toReversed()],
    drawn: table.waste.length,
  }
}

/** Positions that differ only in the order of the columns, or in draws that change nothing, are one. */
function positionKey({ columns, foundations, talon, drawn }: Position, drawCount: DrawCount): string {
  const piles = columns.map(({ cards, down }) => String.fromCharCode(64 + down, ...cards.map((card) => 100 + card))).sort()
  // Stopping on a multiple of the draw count, or at the end, reaches the same cards as a fresh pack.
  const offset = drawn === talon.length || drawn % drawCount === 0 ? 0 : drawn

  return `${foundations.join()}|${offset}|${String.fromCharCode(...talon.map((card) => 100 + card))}|${piles.join('|')}`
}

/** The waste heights that drawing can stop at, without and then with turning the pack over. */
function reachableHeights(size: number, drawn: number, drawCount: DrawCount): number[] {
  const heights = new Set<number>()
  if (drawn > 0) heights.add(drawn)
  for (let height = drawn; height < size;) {
    height = Math.min(size, height + drawCount)
    heights.add(height)
  }
  for (let height = 0; height < size;) {
    height = Math.min(size, height + drawCount)
    heights.add(height)
  }

  return [...heights]
}

/** Whether no card still in play could need this one to sit on. */
function isSafeOnFoundation(card: Card, foundations: readonly number[]): boolean {
  const rank = rankOf(card)

  return SUIT_INDEXES.every((suit) => isRed(suit) === isRed(card) || foundations[suit]! >= rank)
}

function stacksOn(card: Card, target: Card): boolean {
  return rankOf(target) === rankOf(card) + 1 && isRed(target) !== isRed(card)
}

function nextSteps(position: Position, drawCount: DrawCount): Step[] {
  const { columns, foundations, talon, drawn } = position
  const steps: Step[] = []

  for (const from of COLUMN_INDEXES) {
    const { cards, down } = columns[from]!
    const card = cards.at(-1)
    if (card === undefined || foundations[suitOf(card)] !== rankOf(card)) continue
    const uncovers = cards.length - down === 1 && down > 0
    const step: Step = {
      position: { columns: withoutLast(columns, from, 1), foundations: raised(foundations, suitOf(card)), talon, drawn },
      from: columnId(from), to: foundationId(suitOf(card)), count: 1, card, priority: uncovers ? 80 + down : 50,
    }
    // Nothing can be lost by playing it, so there is nothing else to consider here.
    if (isSafeOnFoundation(card, foundations)) return [step]
    steps.push(step)
  }

  const emptyColumn = COLUMN_INDEXES.find((index) => columns[index]!.cards.length === 0)

  for (const from of COLUMN_INDEXES) {
    const { cards, down } = columns[from]!
    for (let first = down; first < cards.length; first++) {
      const card = cards[first]!
      const count = cards.length - first
      const wholeRun = first === down
      // Splitting a run is only worth it to play the card it uncovers.
      if (!wholeRun) {
        const uncovered = cards[first - 1]!
        if (foundations[suitOf(uncovered)] !== rankOf(uncovered)) continue
      }
      const targets = COLUMN_INDEXES.filter((to) => {
        const target = columns[to]!.cards.at(-1)

        return to !== from && target !== undefined && stacksOn(card, target)
      })
      if (rankOf(card) === KING && emptyColumn !== undefined && first > 0) targets.push(emptyColumn)
      for (const to of targets) {
        steps.push({
          position: { columns: withCards(withoutLast(columns, from, count), to, cards.slice(first)), foundations, talon, drawn },
          from: columnId(from), to: columnId(to), count, card,
          priority: wholeRun ? (down > 0 ? 70 + down : 30) : 20,
        })
      }
    }
  }

  for (const height of reachableHeights(talon.length, drawn, drawCount)) {
    const card = talon[height - 1]!
    const rest = { talon: talon.toSpliced(height - 1, 1), drawn: height - 1 }
    if (foundations[suitOf(card)] === rankOf(card)) {
      const step: Step = {
        position: { columns, foundations: raised(foundations, suitOf(card)), ...rest },
        from: 'waste', to: foundationId(suitOf(card)), count: 1, card, priority: 60,
      }
      // Drawing three, taking a card changes which others can be reached.
      if (drawCount === 1 && isSafeOnFoundation(card, foundations)) return [step]
      steps.push(step)
    }
    for (const to of COLUMN_INDEXES) {
      const target = columns[to]!.cards.at(-1)
      if (target === undefined ? to !== emptyColumn || rankOf(card) !== KING : !stacksOn(card, target)) continue
      steps.push({
        position: { columns: withCards(columns, to, [card]), foundations, ...rest },
        from: 'waste', to: columnId(to), count: 1, card, priority: 40,
      })
    }
  }

  return steps.sort((a, b) => b.priority - a.priority)
}

function raised(foundations: readonly number[], suit: SuitIndex): number[] {
  return foundations.map((height, index) => height + Number(index === suit))
}

function withoutLast(columns: readonly SearchColumn[], index: number, count: number): SearchColumn[] {
  const { cards, down } = columns[index]!
  const left = cards.slice(0, -count)

  return columns.with(index, { cards: left, down: Math.min(down, Math.max(0, left.length - 1)) })
}

function withCards(columns: readonly SearchColumn[], index: number, cards: readonly Card[]): SearchColumn[] {
  const { cards: under, down } = columns[index]!

  return columns.with(index, { cards: [...under, ...cards], down })
}
