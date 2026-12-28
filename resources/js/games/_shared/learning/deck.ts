/** One side of a card. The tag gives fonts and screen readers the right language. */
export interface CardText {
  text: string
  /** BCP 47. */
  lang: string
}

/**
 * Something to learn. A subject is a list of these, and needs no code of its own. Every card has to
 * work in silence: sound may be offered after the answer, never needed for it.
 */
export interface DeckItem {
  id: string
  term: CardText
  /** How the term is said, written down. */
  reading?: CardText
  meaning: CardText
}
