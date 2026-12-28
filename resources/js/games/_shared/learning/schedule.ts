/**
 * Which cards come next, and what an answer does to a card. Each card sits in a box: a right answer
 * moves it one box up, where it waits longer, and a miss brings it back to the first. Everything
 * here is pure; times are minutes since 1970.
 */
import type { CardText, DeckItem } from './deck'
import type { CardMemory, LearningState } from './state'

/** Short of 24 hours, so someone who plays at about the same time each day finds the card waiting. */
const DAY = 20 * 60
/** Days until a card in each box is due again. */
const BOX_DAYS = [0, 1, 3, 7, 16, 35, 90] as const
/** New cards wait until fewer than this many are still in the first two boxes. */
const STILL_LEARNING = 6

export type CardAnswer = 'seen' | 'correct' | 'wrong' | 'unknown'

/** A new item, shown with its answer. Nothing is asked. */
export interface MeetCard {
  kind: 'meet'
  item: DeckItem
}

export interface ChoiceCard {
  kind: 'choice'
  item: DeckItem
  /** Which side of the item to find. */
  ask: 'meaning' | 'term'
  options: readonly CardText[]
  correct: number
}

export type LearningCard = MeetCard | ChoiceCard

const dueAt = ([box, reviewed]: CardMemory): number => reviewed + (BOX_DAYS[box] ?? BOX_DAYS.at(-1)!) * DAY

export function remember(memory: CardMemory | undefined, answer: CardAnswer, now: number): CardMemory {
  if (!memory || answer !== 'correct') return [0, now, now]
  // Right before it was due is good practice, but no proof that it would have lasted until then.
  if (now < dueAt(memory)) return [memory[0], memory[1], now]

  return [Math.min(memory[0] + 1, BOX_DAYS.length - 1), now, now]
}

function shuffled<Item>(items: readonly Item[], random: () => number): Item[] {
  return items.map((item) => ({ item, order: random() })).sort((a, b) => a.order - b.order).map(({ item }) => item)
}

function choiceCard(deck: readonly DeckItem[], item: DeckItem, box: number, random: () => number): ChoiceCard {
  // The first check is always the easier way round.
  const ask = item.id.startsWith('math:') || box === 0 || random() < 0.5 ? 'meaning' : 'term'
  const at = deck.indexOf(item)
  const overlaps = (a: string, b: string): boolean => a.includes(b) || b.includes(a)
  // Words taught close together make fair wrong answers, unless one is part of the other.
  const others = deck.slice(Math.max(0, at - 5), at + 6).filter((other) => (
    !overlaps(other.term.text, item.term.text) && other.meaning.text !== item.meaning.text
  ))
  const options = shuffled([item, ...shuffled(others, random).slice(0, 2)], random)

  return { kind: 'choice', item, ask, options: options.map((option) => option[ask]), correct: options.indexOf(item) }
}

/**
 * The cards for one break: what is due, the longest overdue first, then something new, then more
 * practice with whatever was seen longest ago. A player who has learned the whole deck keeps
 * getting cards, because the repetition is worth having.
 */
export function nextCards(
  deck: readonly DeckItem[],
  memories: LearningState['cards'],
  count: number,
  now: number,
  random: () => number = Math.random,
): LearningCard[] {
  const known = deck.flatMap((item) => {
    const memory = memories[item.id]

    return memory ? [{ item, memory }] : []
  })
  const due = known.filter(({ memory }) => dueAt(memory) <= now).sort((a, b) => dueAt(a.memory) - dueAt(b.memory))
  const practice = known.filter(({ memory }) => dueAt(memory) > now).sort((a, b) => a.memory[2] - b.memory[2])
  const room = STILL_LEARNING - known.filter(({ memory }) => memory[0] <= 1).length
  const fresh = deck.filter(({ id }) => !memories[id]).slice(0, Math.max(0, room))

  // A longer break keeps one place for something new.
  const reviews = due.slice(0, fresh.length > 0 && count > 1 ? count - 1 : count)
  const meets = fresh.slice(0, count - reviews.length)

  return [
    ...reviews.map(({ item, memory }) => choiceCard(deck, item, memory[0], random)),
    ...meets.map((item): MeetCard => ({ kind: 'meet', item })),
    ...practice.slice(0, count - reviews.length - meets.length).map(({ item, memory }) => choiceCard(deck, item, memory[0], random)),
  ]
}
