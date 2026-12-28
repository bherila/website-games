import { RotateCcw } from 'lucide-react'
import { type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactElement, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'

import { t, tn } from '@/i18n/translate'
import { cn } from '@/lib/utils'

import { cardName, suitName } from '../cardNames'
import { type Card, SUIT_INDEXES, suitOf } from '../engine/cards'
import {
  bestMove,
  type CardMove,
  cardsToMove,
  COLUMN_INDEXES,
  columnId,
  type DrawCount,
  foundationId,
  isColumn,
  isLegal,
  locateCard,
  type PileId,
  type Table,
} from '../engine/table'
import { cardElementId, CardView } from './CardView'
import { type FocusTarget, focusTargets, nextFocus, topOf } from './keyboard'
import { type BoardLayout, dropTarget, layoutBoard, type Size, type SlotId } from './layout'
import { SuitIcon } from './SuitIcon'

const STOCK_ELEMENT_ID = 'klondike-stock'
/** Pointer travel that turns a tap into a drag. */
const DRAG_THRESHOLD_PX = 6
/** Cards on the move are painted over everything else for as long as their transition runs. */
const MOVING_Z = 100
const DRAG_Z = 200
const MOVE_MS = 220
const DEAL_STAGGER_MS = 22
const PILES: readonly PileId[] = [...SUIT_INDEXES.map(foundationId), ...COLUMN_INDEXES.map(columnId)]

interface Drag {
  pointerId: number
  card: Card
  from: PileId
  count: number
  startX: number
  startY: number
  dx: number
  dy: number
}

interface BoardViewProps {
  table: Table
  drawCount: DrawCount
  /** Plays the deal: the cards fly out from the stock. */
  dealing: boolean
  /** Ignores play, for example while the game finishes itself. */
  locked: boolean
  onDraw: () => void
  onMove: (move: CardMove) => void
  /** A tapped card had nowhere to go. */
  onBlocked: () => void
}

/**
 * The table. Tapping a card plays it to the best place; dragging puts it, and the cards on it,
 * on a chosen pile. From the keyboard the table is one Tab stop: arrows move around it, Enter
 * plays, 1–7 choose a column and 0 the foundation.
 */
export function BoardView({ table, drawCount, dealing, locked, onDraw, onMove, onBlocked }: BoardViewProps): ReactElement {
  const fieldRef = useRef<HTMLDivElement | null>(null)
  const pressRef = useRef<Drag | null>(null)
  const draggedRef = useRef(false)
  /** The pile a keyboard move left, which gets the focus next. */
  const refocusRef = useRef<PileId | null>(null)
  const [field, setField] = useState<Size>({ width: 720, height: 720 })
  const [drag, setDrag] = useState<Drag | null>(null)
  const [focus, setFocus] = useState<FocusTarget>('stock')
  const [moving, setMoving] = useState<{ table: Table, cards: ReadonlySet<Card> }>({ table, cards: new Set() })

  const layout = useMemo(() => layoutBoard(table, field, drawCount), [drawCount, field, table])

  if (moving.table !== table) {
    setMoving({ table, cards: changedCards(moving.table, table) })
  }

  useEffect(() => {
    if (moving.cards.size === 0) return
    const timer = window.setTimeout(() => setMoving((current) => ({ ...current, cards: new Set() })), MOVE_MS)

    return () => window.clearTimeout(timer)
  }, [moving.cards])

  useLayoutEffect(() => {
    const element = fieldRef.current
    if (!element || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => {
      const { clientWidth: width, clientHeight: height } = element
      if (width > 0 && height > 0) setField({ width, height })
    })
    observer.observe(element)

    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (refocusRef.current === null) return
    const target = topOf(table, refocusRef.current) ?? 'stock'
    refocusRef.current = null
    focusElement(target)
  }, [table])

  const targets = focusTargets(table)
  const tabStop = targets.has(focus) ? focus : 'stock'

  const handleActivate = useCallback((card: Card, event: MouseEvent): void => {
    // The click that ends a drag, and the second half of a double click, which would otherwise
    // play whatever card the first half uncovered.
    if ((draggedRef.current && event.detail > 0) || event.detail === 2 || locked) return
    const move = bestMove(table, card)
    if (!move) {
      onBlocked()

      return
    }
    if (event.detail === 0) refocusRef.current = move.from
    onMove(move)
  }, [locked, onBlocked, onMove, table])

  const handlePointerDown = (event: PointerEvent): void => {
    draggedRef.current = false
    if (locked || pressRef.current || event.button !== 0) return
    const element = (event.target as Element).closest<HTMLElement>('[data-card]')
    const card = Number(element?.dataset.card)
    const place = element && locateCard(table, card)
    if (!place) return
    pressRef.current = { pointerId: event.pointerId, card, ...place, startX: event.clientX, startY: event.clientY, dx: 0, dy: 0 }
  }

  const handlePointerMove = (event: PointerEvent): void => {
    const press = pressRef.current
    if (press?.pointerId !== event.pointerId) return
    const dx = event.clientX - press.startX
    const dy = event.clientY - press.startY
    if (!draggedRef.current) {
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return
      draggedRef.current = true
      fieldRef.current?.setPointerCapture?.(event.pointerId)
    }
    setDrag({ ...press, dx, dy })
  }

  const handlePointerEnd = (event: PointerEvent): void => {
    const press = pressRef.current
    if (press?.pointerId !== event.pointerId) return
    pressRef.current = null
    setDrag(null)
    if (!draggedRef.current || event.type === 'pointercancel' || locked) return
    const { from, count } = press
    const start = layout.places[press.card]!
    const to = dropTarget(
      layout,
      { x: start.x + event.clientX - press.startX, y: start.y + event.clientY - press.startY, ...layout.card },
      PILES.filter((pile) => isLegal(table, { type: 'cards', from, to: pile, count })),
    )
    if (to) onMove({ type: 'cards', from, to, count })
  }

  const handleKeyDown = (event: KeyboardEvent): void => {
    if (event.metaKey || event.ctrlKey || event.altKey) return
    const target = nextFocus(table, tabStop, event.key)
    if (target !== null) {
      focusElement(target)
    } else if (/^[0-7]$/.test(event.key) && tabStop !== 'stock') {
      const place = locateCard(table, tabStop)
      const to = event.key === '0' ? foundationId(suitOf(tabStop)) : columnId(COLUMN_INDEXES[Number(event.key) - 1]!)
      if (place && !locked && isLegal(table, { type: 'cards', ...place, to })) {
        refocusRef.current = place.from
        onMove({ type: 'cards', ...place, to })
      } else {
        onBlocked()
      }
    } else if (!event.key.startsWith('Arrow')) {
      return
    }
    event.preventDefault()
  }

  const dragged = drag ? cardsToMove(table, drag.from, drag.count) : []

  return (
    <div
      aria-label={t('Solitaire table')}
      className="relative h-full w-full touch-none"
      data-testid="klondike-table"
      ref={fieldRef}
      role="group"
      style={{ '--klondike-stock-x': `${layout.slots.stock.x}px` } as CSSProperties}
      onKeyDown={handleKeyDown}
      onPointerCancel={handlePointerEnd}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
    >
      {PILES.map((pile) => (
        <Slot key={pile} layout={layout} pile={pile} table={table} />
      ))}
      <button
        aria-label={stockLabel(table)}
        className="absolute left-0 top-0 grid cursor-pointer place-items-center rounded-[7%/5%] border-2 border-white/35 text-white/80 outline-none focus-visible:ring-4 focus-visible:ring-amber-300 disabled:cursor-default"
        data-testid="stock"
        disabled={table.stock.length + table.waste.length === 0}
        id={STOCK_ELEMENT_ID}
        style={slotStyle(layout, 'stock')}
        tabIndex={tabStop === 'stock' ? 0 : -1}
        type="button"
        onClick={() => { if (!locked) onDraw() }}
        onFocus={() => setFocus('stock')}
      >
        {table.waste.length > 0 && <RotateCcw aria-hidden="true" className="size-2/5" />}
      </button>
      {layout.places.map((place, card) => {
        const depth = dragged.indexOf(card)
        const playable = place.faceUp && targets.has(card)

        return (
          <CardView
            card={card}
            dealDelay={dealing && isColumn(place.slot as PileId) ? dealOrder(table, place.slot, place.z) * DEAL_STAGGER_MS : null}
            dragging={depth !== -1}
            faceUp={place.faceUp}
            // eslint-disable-next-line react/no-array-index-key -- the index is the card itself
            key={card}
            label={playable ? cardLabel(card, place.slot) : null}
            shadow={isColumn(place.slot as PileId) || place.z === 0}
            tabStop={tabStop === card}
            width={layout.card.width}
            x={place.x + (depth === -1 ? 0 : drag!.dx)}
            y={place.y + (depth === -1 ? 0 : drag!.dy)}
            z={place.z + 1 + (depth !== -1 ? DRAG_Z : moving.cards.has(card) ? MOVING_Z : 0)}
            onActivate={handleActivate}
            onFocus={setFocus}
          />
        )
      })}
    </div>
  )
}

interface SlotProps {
  pile: PileId
  layout: BoardLayout
  table: Table
}

/** A pile's outline. It also groups the pile's cards, in order, for screen readers. */
function Slot({ pile, layout, table }: SlotProps): ReactElement {
  const index = Number(pile.slice(1))
  const cards = isColumn(pile) ? table.columns[index]!.up : cardsToMove(table, pile, 1)

  return (
    <div
      aria-label={isColumn(pile) ? t('Column :column', { column: index + 1 }) : t('Foundation of :suit', { suit: suitName(index) })}
      aria-owns={cards.length > 0 ? cards.map(cardElementId).join(' ') : undefined}
      className={cn('absolute left-0 top-0 grid place-items-center rounded-[7%/5%] border-2', isColumn(pile) ? 'border-white/15' : 'border-white/35')}
      data-testid={`pile-${pile}`}
      role="group"
      style={slotStyle(layout, pile)}
    >
      {!isColumn(pile) && <SuitIcon className="size-1/2 fill-white/30" suit={SUIT_INDEXES[index]!} />}
    </div>
  )
}

function slotStyle({ slots }: BoardLayout, slot: SlotId): { width: number, height: number, transform: string } {
  const { x, y, width, height } = slots[slot]

  return { width, height, transform: `translate(${x}px, ${y}px)` }
}

function stockLabel(table: Table): string {
  if (table.stock.length > 0) return tn('Draw from the stock, :count card left|Draw from the stock, :count cards left', table.stock.length)

  return table.waste.length > 0 ? t('Turn the drawn cards back over') : t('The stock is empty')
}

function cardLabel(card: Card, slot: SlotId): string {
  if (slot === 'waste') return t(':card, drawn', { card: cardName(card) })
  if (slot === 'stock' || !isColumn(slot)) return t(':card, on its foundation', { card: cardName(card) })

  return t(':card, column :column', { card: cardName(card), column: Number(slot.slice(1)) + 1 })
}

/** Cards are dealt a row at a time, left to right. */
function dealOrder(table: Table, slot: SlotId, row: number): number {
  const column = Number(slot.slice(1))
  let order = column - row
  for (let above = 0; above < row; above++) order += table.columns.length - above

  return order
}

/** The cards that are in a different pile than before. */
function changedCards(before: Table, after: Table): Set<Card> {
  const [from, to] = [before, after].map(({ stock, waste, foundations, columns }) => {
    const slots = new Map<Card, SlotId>()
    for (const card of stock) slots.set(card, 'stock')
    for (const card of waste) slots.set(card, 'waste')
    columns.forEach(({ up }, index) => { for (const card of up) slots.set(card, columnId(COLUMN_INDEXES[index]!)) })
    for (const suit of SUIT_INDEXES) {
      for (let rank = 0; rank < foundations[suit]!; rank++) slots.set(rank * 4 + suit, foundationId(suit))
    }

    return slots
  }) as [Map<Card, SlotId>, Map<Card, SlotId>]

  return new Set([...to.keys()].filter((card) => from.has(card) && from.get(card) !== to.get(card)))
}

function focusElement(target: FocusTarget): void {
  document.getElementById(target === 'stock' ? STOCK_ELEMENT_ID : cardElementId(target))?.focus({ preventScroll: true })
}
