/**
 * What Learning Mode keeps for a player: their choices, their points and what they remember of each
 * card. Guests keep it in the browser. Signed in, it is one more entry in the account's game data,
 * so it follows the player to other devices and is written later when a break happens offline.
 */
import { useSyncExternalStore } from 'react'

import { defineGameData, definitionRowKey, type GameDataSlotInput, gameDataStorage } from '../gameDataPersistence'
import { isRecord, parseInteger } from '../progressParsers'

export const CARDS_PER_BREAK = [1, 2, 3] as const
export const GAP_MINUTES = [0, 3, 10] as const
const SUBJECTS = ['mandarin', 'geography', 'vocabulary', 'math'] as const
const PINYIN = ['after-answer', 'always'] as const

export type SubjectId = (typeof SUBJECTS)[number]

/** How far a card has come, then the minutes since 1970 when it was last due and answered, and last seen. */
export type CardMemory = readonly [box: number, reviewed: number, seen: number]

export interface LearningState {
  /** What to learn; `null` keeps the games free of breaks. */
  subject: SubjectId | null
  cardsPerBreak: (typeof CARDS_PER_BREAK)[number]
  /** The least time between two breaks. */
  gapMinutes: (typeof GAP_MINUTES)[number]
  pinyin: (typeof PINYIN)[number]
  points: number
  /** By `subject:card`. */
  cards: Readonly<Record<string, CardMemory>>
}

const STORAGE_KEY = 'bwh.learning.v1'
const DEFAULTS: LearningState = { subject: null, cardsPerBreak: 2, gapMinutes: 3, pinyin: 'after-answer', points: 0, cards: {} }

/** A row holds about 200 cards within the server's size limit, so the cards are spread over several. */
const CARD_ROWS = 8

function cardSlot(id: string): string {
  let sum = 0
  for (const character of id) sum += character.codePointAt(0)!

  return `cards-${(sum % CARD_ROWS) + 1}`
}

function oneOf<Value>(options: readonly Value[], value: unknown, fallback: Value): Value {
  return options.find((option) => option === value) ?? fallback
}

function parseCard(value: unknown): CardMemory | null {
  if (!Array.isArray(value) || value.length !== 3) return null
  const [box, reviewed, seen] = value.map((part: unknown) => parseInteger(part, 0))

  return box == null || reviewed == null || seen == null ? null : [box, reviewed, seen]
}

function parseCards(value: unknown): Record<string, CardMemory> {
  const cards: Record<string, CardMemory> = {}
  for (const [id, memory] of Object.entries(isRecord(value) ? value : {})) {
    const card = parseCard(memory)
    if (card) cards[id] = card
  }

  return cards
}

/** Anything missing or unknown falls back to its default, so an older or newer save never blocks a game. */
function parseState(value: unknown): LearningState | null {
  if (!isRecord(value)) return null

  return {
    subject: oneOf([...SUBJECTS, null], value.subject, DEFAULTS.subject),
    cardsPerBreak: oneOf(CARDS_PER_BREAK, value.cardsPerBreak, DEFAULTS.cardsPerBreak),
    gapMinutes: oneOf(GAP_MINUTES, value.gapMinutes, DEFAULTS.gapMinutes),
    pinyin: oneOf(PINYIN, value.pinyin, DEFAULTS.pinyin),
    points: parseInteger(value.points, 0) ?? 0,
    cards: parseCards(value.cards),
  }
}

/**
 * Neither kind of row is `profile/default`, so what a guest learned moves to an account that has
 * nothing yet, and never replaces what an account already holds. Points can go down, which is what
 * the `inventory` row is for.
 */
export const LEARNING_DATA = defineGameData<LearningState>({
  game: 'learning',
  localStorageKey: STORAGE_KEY,
  parse: parseState,
  encode: ({ cards, ...player }) => {
    const rows = new Map<string, Record<string, CardMemory>>()
    for (const [id, memory] of Object.entries(cards)) {
      const slot = cardSlot(id)
      rows.set(slot, { ...rows.get(slot), [id]: memory })
    }

    return [
      { scope: 'profile', slot: 'inventory', data: player },
      ...[...rows].map(([slot, data]): GameDataSlotInput => ({ scope: 'profile', slot, data })),
    ]
  },
  decode: (rows) => {
    const player = rows.get(definitionRowKey('profile', 'inventory'))?.data
    const cards = Array.from({ length: CARD_ROWS }, (_, index) => rows.get(definitionRowKey('profile', `cards-${index + 1}`))?.data)

    return player || cards.some(Boolean) ? parseState({ ...player, cards: Object.assign({}, ...cards) }) : null
  },
})

const listeners = new Set<() => void>()
let cached: { raw: string | null, state: LearningState } = { raw: null, state: DEFAULTS }
/** Holds the choices for this visit when the browser refuses to store them. */
let unsaved: LearningState | null = null

export function learningState(): LearningState {
  if (unsaved) return unsaved
  try {
    const raw = gameDataStorage()?.getItem(STORAGE_KEY) ?? null
    if (raw !== cached.raw) cached = { raw, state: (raw !== null && parseState(JSON.parse(raw))) || DEFAULTS }
  } catch {
    cached = { raw: null, state: DEFAULTS }
  }

  return cached.state
}

export function updateLearning(change: Partial<LearningState>): void {
  const next = { ...learningState(), ...change }
  unsaved = null
  try {
    gameDataStorage()!.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    unsaved = next
  }
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)

  return () => listeners.delete(listener)
}

export const useLearningState = (): LearningState => useSyncExternalStore(subscribe, learningState)

/** Cards still known after a night's sleep. */
export const cardsLearned = ({ cards }: LearningState): number => Object.values(cards).filter(([box]) => box >= 2).length
