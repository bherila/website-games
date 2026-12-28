import { msg, t } from '@/i18n/translate'

import { type Card, rankOf, suitOf } from './engine/cards'

const RANK_NAMES = [msg('Ace'), '2', '3', '4', '5', '6', '7', '8', '9', '10', msg('Jack'), msg('Queen'), msg('King')]
/** In the order of `SUITS`. */
const SUIT_NAMES = [msg('spades'), msg('hearts'), msg('clubs'), msg('diamonds')]

export function suitName(suit: number): string {
  return t(SUIT_NAMES[suit]!)
}

export function cardName(card: Card): string {
  return t(':rank of :suit', { rank: t(RANK_NAMES[rankOf(card)]!), suit: suitName(suitOf(card)) })
}
