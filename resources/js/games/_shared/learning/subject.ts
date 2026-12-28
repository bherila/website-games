/**
 * What a card break needs from a subject. Mandarin is the first; another subject supplies the
 * same three things and no game changes. A card must be answerable in silence: sound may be
 * offered after the answer, never needed for it.
 */
export interface CardText {
  text: string
  /** BCP 47 tag, so fonts and screen readers get the right language. */
  lang: string
}

export interface CardBack {
  term: CardText
  /** How it is said, written down. */
  reading: CardText | null
  meaning: CardText
}

/** A new item, shown with its answer. Nothing is asked. */
export interface MeetCard extends CardBack {
  kind: 'meet'
  id: string
}

export interface ChoiceCard extends CardBack {
  kind: 'choice'
  id: string
  /** Which side of the item is the question. */
  ask: 'meaning' | 'term'
  options: readonly CardText[]
  correct: number
}

export type LearningCard = MeetCard | ChoiceCard

export type CardAnswer = 'seen' | 'correct' | 'wrong' | 'unknown'

export interface LearningSubject {
  /** Up to `count` cards, reviews first. Empty when today's work is done, so no break happens. */
  nextCards: (count: number) => readonly LearningCard[]
  answer: (card: LearningCard, answer: CardAnswer) => void
  /** Nothing is left for today, so the player can be told that breaks are over. */
  isDone: () => boolean
}
