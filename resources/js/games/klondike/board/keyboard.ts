/** Moving the keyboard focus around the table with the arrow keys. */
import type { Card } from '../engine/cards'
import { cardsToMove, COLUMN_INDEXES, columnId, foundationId, type PileId, type Table } from '../engine/table'

export type FocusTarget = Card | 'stock'

/** The top row, by the column each pile stands over. */
const TOP_ROW: readonly (PileId | 'stock' | null)[] = ['stock', 'waste', null, foundationId(0), foundationId(1), foundationId(2), foundationId(3)]

export function topOf(table: Table, pile: PileId | 'stock' | null): FocusTarget | null {
  if (pile === null) return null

  return pile === 'stock' ? 'stock' : cardsToMove(table, pile, 1)[0] ?? null
}

/** Every place the focus can be: the stock, the top of each pile, and all face-up column cards. */
export function focusTargets(table: Table): Set<FocusTarget> {
  const tops = TOP_ROW.map((pile) => topOf(table, pile)).filter((target) => target !== null)

  return new Set([...tops, ...table.columns.flatMap(({ up }) => up)])
}

export function nextFocus(table: Table, current: FocusTarget, key: string): FocusTarget | null {
  const topRow = TOP_ROW.map((pile) => topOf(table, pile))
  const columnTops = COLUMN_INDEXES.map((index) => topOf(table, columnId(index)))
  const column = table.columns.findIndex(({ up }) => up.includes(current as Card))
  const inColumn = column !== -1
  const row = inColumn ? columnTops : topRow
  const position = inColumn ? column : topRow.indexOf(current)

  if (key === 'ArrowLeft') return row.slice(0, position).findLast((target) => target !== null) ?? null
  if (key === 'ArrowRight') return row.slice(position + 1).find((target) => target !== null) ?? null
  if (key === 'ArrowUp' && inColumn) {
    const { up } = table.columns[column]!
    const depth = up.indexOf(current as Card)

    return depth > 0 ? up[depth - 1]! : nearest(topRow, column)
  }
  if (key === 'ArrowDown') {
    if (!inColumn) {
      return nearest(table.columns.map(({ up }) => up[0] ?? null), position)
    }
    const { up } = table.columns[column]!

    return up[up.indexOf(current as Card) + 1] ?? null
  }

  return null
}

function nearest(row: readonly (FocusTarget | null)[], position: number): FocusTarget | null {
  const places = row.map((_, index) => index).toSorted((a, b) => Math.abs(a - position) - Math.abs(b - position))

  return row[places.find((index) => row[index] !== null) ?? -1] ?? null
}
