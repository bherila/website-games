/**
 * Cards are the numbers 0–51: `card >> 2` is the rank (0 is the ace, 12 the king) and
 * `card & 3` the suit, ordered so that odd suits are red.
 */
export type Card = number

export const DECK_SIZE = 52
export const RANKS = 13
export const SUITS = ['spades', 'hearts', 'clubs', 'diamonds'] as const
export type Suit = (typeof SUITS)[number]
export type SuitIndex = 0 | 1 | 2 | 3
export const SUIT_INDEXES: readonly SuitIndex[] = [0, 1, 2, 3]

export const ACE = 0
export const KING = 12

export function rankOf(card: Card): number {
  return card >> 2
}

export function suitOf(card: Card): SuitIndex {
  return (card & 3) as SuitIndex
}

export function isRed(card: Card): boolean {
  return (card & 1) === 1
}

/** A fair (Fisher–Yates) shuffle of a full pack. */
export function shuffledDeck(random: () => number): Card[] {
  const deck = Array.from({ length: DECK_SIZE }, (_, card) => card)
  for (let last = deck.length - 1; last > 0; last--) {
    const pick = Math.min(last, Math.floor(random() * (last + 1)))
    const swapped = deck[last]!
    deck[last] = deck[pick]!
    deck[pick] = swapped
  }

  return deck
}

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'

/** A pack as 52 letters, one per card, for the saved game. */
export function encodeDeck(deck: readonly Card[]): string {
  return deck.map((card) => LETTERS[card]).join('')
}

/** Null unless the text holds every card exactly once. */
export function decodeDeck(text: string): Card[] | null {
  const deck = Array.from(text, (letter) => LETTERS.indexOf(letter))

  return deck.length === DECK_SIZE && !deck.includes(-1) && new Set(deck).size === DECK_SIZE ? deck : null
}
