import { Cj, Ck, Cq, Dj, Dk, Dq, Hj, Hk, Hq, Sj, Sk, Sq } from '@letele/playing-cards'
import { memo, type ReactElement } from 'react'

import { ACE, type Card, isRed, rankOf, type SuitIndex, suitOf } from '../engine/cards'
import { SUIT_PATHS } from './suitPaths'

const RANK_LABELS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']

/** Jack, queen and king pictures for each suit, in the order of `SUITS`. */
const COURT_ART = [[Sj, Sq, Sk], [Hj, Hq, Hk], [Cj, Cq, Ck], [Dj, Dq, Dk]] as const
/** The framed picture inside the artwork, without its small corner labels. */
const COURT_VIEW_BOX = '-86 -134 172 268'
const TEN = 9
const JACK = 10

interface PipProps {
  suit: SuitIndex
  x: number
  y: number
  size: number
}

function Pip({ suit, x, y, size }: PipProps): ReactElement {
  return <path d={SUIT_PATHS[suit]} transform={`translate(${x - size / 2} ${y - size / 2}) scale(${size / 24})`} />
}

/**
 * A card in a 100 by 140 box. The rank and suit fill the strip that still shows when another card
 * is laid over it, big enough to read in a column on a phone.
 */
export const CardFace = memo(function CardFace({ card }: { card: Card }): ReactElement {
  const suit = suitOf(card)
  const rank = rankOf(card)
  const Court = COURT_ART[suit]![rank - JACK]

  return (
    <svg aria-hidden="true" className="size-full" fill={isRed(card) ? '#c8102e' : '#16181d'} viewBox="0 0 100 140">
      <text
        fontFamily="var(--font-hyperlegible)"
        fontSize="40"
        fontWeight="700"
        letterSpacing={rank === TEN ? -3 : 0}
        x={rank === TEN ? 4 : 7}
        y="33"
      >
        {RANK_LABELS[rank]}
      </text>
      <Pip size={27} suit={suit} x={79} y={20} />
      {Court
        ? <Court height="98" viewBox={COURT_VIEW_BOX} width="86" x="7" y="38" />
        : <Pip size={rank === ACE ? 78 : 60} suit={suit} x={50} y={88} />}
    </svg>
  )
})
