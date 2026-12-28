import { type CSSProperties, memo, type MouseEvent, type ReactElement } from 'react'

import { cn } from '@/lib/utils'

import type { Card } from '../engine/cards'
import { CardFace } from './CardFace'

interface CardViewProps {
  card: Card
  x: number
  y: number
  z: number
  width: number
  faceUp: boolean
  /** The spoken name when the card can be played, or null when it is only scenery. */
  label: string | null
  /** The one card, or the stock, that Tab stops at. */
  tabStop: boolean
  dragging: boolean
  /** Only the lowest card of a squared-up pile casts one, or the shadows add up to a black edge. */
  shadow: boolean
  /** Milliseconds to wait before flying in from the stock on a new deal; null otherwise. */
  dealDelay: number | null
  onActivate: (card: Card, event: MouseEvent) => void
  onFocus: (card: Card) => void
}

export function cardElementId(card: Card): string {
  return `klondike-card-${card}`
}

/**
 * One card. It keeps its element for the whole deal and only its transform changes, so a CSS
 * transition carries it from pile to pile.
 */
export const CardView = memo(function CardView({ card, x, y, z, width, faceUp, label, tabStop, dragging, shadow, dealDelay, onActivate, onFocus }: CardViewProps): ReactElement {
  const style: CSSProperties = {
    width,
    height: width * 1.4,
    zIndex: z,
    transform: `translate3d(${x}px, ${y}px, 0)`,
    ...(dealDelay !== null && { animationDelay: `${dealDelay}ms` }),
  }

  return (
    <button
      aria-hidden={label === null ? true : undefined}
      aria-label={label ?? undefined}
      className={cn(
        'klondike-card absolute left-0 top-0 rounded-[7%/5%] outline-none select-none focus-visible:ring-4 focus-visible:ring-amber-300',
        label === null ? 'pointer-events-none' : 'cursor-grab',
        dragging && 'cursor-grabbing transition-none',
        dealDelay !== null && 'klondike-card-dealt',
      )}
      data-card={card}
      data-face-up={faceUp}
      data-testid={`card-${card}`}
      id={cardElementId(card)}
      style={style}
      tabIndex={tabStop ? 0 : -1}
      type="button"
      onClick={(event) => onActivate(card, event)}
      onFocus={() => onFocus(card)}
    >
      <span className={cn('klondike-card-turn block size-full', !faceUp && 'klondike-card-down')}>
        <span className={cn('klondike-card-side rounded-[7%/5%] border border-slate-400/70 bg-white', dragging ? 'shadow-xl shadow-black/40' : shadow && 'shadow-sm shadow-black/30')}>
          <CardFace card={card} />
        </span>
        <span className={cn('klondike-card-side klondike-card-back rounded-[7%/5%] border border-white/80', shadow && 'shadow-sm shadow-black/30')} />
      </span>
    </button>
  )
})
