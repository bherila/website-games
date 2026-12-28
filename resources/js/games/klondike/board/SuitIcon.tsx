import type { ReactElement } from 'react'

import type { SuitIndex } from '../engine/cards'
import { SUIT_PATHS } from './suitPaths'

export function SuitIcon({ suit, className }: { suit: SuitIndex, className?: string }): ReactElement {
  return <svg aria-hidden="true" className={className} viewBox="0 0 24 24"><path d={SUIT_PATHS[suit]} /></svg>
}
