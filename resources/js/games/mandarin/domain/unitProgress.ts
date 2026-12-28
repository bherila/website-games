/**
 * What a player has done in the unit lessons. Signed in, it is one more game in the account's
 * game data (slug `mandarin`), so it follows the player to other devices and is sent later when a
 * lesson happens offline. Guests keep it in the browser.
 *
 * The shapes merge on the server without losing either device's work: `clears`, the count of right
 * answers, keeps its highest value, and everything else is keyed so that two devices add up.
 */
import { defineGameData, definitionRowKey, type GameDataSlotInput, gameDataStorage } from '../../_shared/gameDataPersistence'
import { isRecord, parseInteger, parseString } from '../../_shared/progressParsers'
import { UNIT_WORDS, UNITS, WATCH_GOALS } from './units'

const STORAGE_KEY = 'bwh.mandarin-units.v1'
const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const

export interface WordRecord {
  right: number
  /** The first and the latest day with a right answer. */
  first: string | null
  last: string | null
}

export interface UnitProgress {
  /** Lesson id to the day it was last finished. */
  lessons: Readonly<Record<string, string>>
  words: Readonly<Record<string, WordRecord>>
  /** The latest day played on each weekday, which is all the week of lanterns needs. */
  days: Readonly<Record<string, string>>
  /** Goal id to the words caught while watching. */
  caught: Readonly<Record<string, Readonly<Record<string, boolean>>>>
}

export const EMPTY_UNIT_PROGRESS: UnitProgress = { lessons: {}, words: {}, days: {}, caught: {} }

/** Where unit progress is kept. The preview runtime keeps it apart from a real player's. */
export interface UnitProgressStore {
  load(): UnitProgress
  save(progress: UnitProgress): void
}

/** The player's own calendar day. */
export function dayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function recordRight(progress: UnitProgress, wordIds: readonly string[], now: Date, count = 1): UnitProgress {
  const today = dayKey(now)
  const words = { ...progress.words }
  for (const id of wordIds) {
    const word = words[id]
    words[id] = { right: (word?.right ?? 0) + count, first: word?.first ?? today, last: today }
  }
  return { ...progress, words }
}

export function recordMet(progress: UnitProgress, wordId: string): UnitProgress {
  return progress.words[wordId] ? progress : { ...progress, words: { ...progress.words, [wordId]: { right: 0, first: null, last: null } } }
}

/** Lights today's lantern, and marks the lesson finished when there is one. */
export function recordFinished(progress: UnitProgress, lessonId: string | null, now: Date): UnitProgress {
  const today = dayKey(now)
  return {
    ...progress,
    days: { ...progress.days, [WEEKDAYS[now.getDay()]!]: today },
    lessons: lessonId ? { ...progress.lessons, [lessonId]: today } : progress.lessons,
  }
}

export function toggleCaught(progress: UnitProgress, goalId: string, wordId: string): UnitProgress {
  const goal = progress.caught[goalId] ?? {}
  return { ...progress, caught: { ...progress.caught, [goalId]: { ...goal, [wordId]: !goal[wordId] } } }
}

/** 0 not met, 1 met, 2 learning, 3 strong: right more than three times, and on two different days. */
export function wordStrength(word: WordRecord | undefined): 0 | 1 | 2 | 3 {
  if (!word) return 0
  if (word.right > 3 && word.first !== word.last) return 3
  return word.right > 2 ? 2 : 1
}

/** Monday to Sunday of the current week, and whether the player finished something on each day. */
export function weekOfLanterns(progress: UnitProgress, now: Date): { date: Date; lit: boolean }[] {
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7) + index)
    return { date, lit: progress.days[WEEKDAYS[date.getDay()]!] === dayKey(date) }
  })
}

function mapValues<T>(value: unknown, parse: (entry: unknown) => T | null): Record<string, T> {
  const parsed: Record<string, T> = {}
  for (const [key, entry] of Object.entries(isRecord(value) ? value : {})) {
    const next = parse(entry)
    if (next !== null) parsed[key] = next
  }
  return parsed
}

function parseWord(value: unknown): WordRecord | null {
  if (!isRecord(value)) return null
  return { right: parseInteger(value.right, 0) ?? 0, first: parseString(value.first), last: parseString(value.last) }
}

export function parseUnitProgress(value: unknown): UnitProgress | null {
  if (!isRecord(value)) return null
  const words = mapValues(value.words, parseWord)
  return {
    lessons: mapValues(value.lessons, parseString),
    // In teaching order, and without a word that has since left the lessons.
    words: Object.fromEntries(pick(words, UNIT_WORDS.map((word) => word.id))),
    days: mapValues(value.days, parseString),
    caught: mapValues(value.caught, (goal) => isRecord(goal) ? mapValues(goal, (caught) => typeof caught === 'boolean' ? caught : null) : null),
  }
}

/** Only maps with something in them: PHP reads an empty one as a list, which would replace the saved one. */
function filled(maps: Record<string, Record<string, unknown>>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(maps).filter(([, map]) => Object.keys(map).length > 0))
}

function pick<T>(map: Readonly<Record<string, T>>, keys: readonly string[]): [string, T][] {
  return keys.flatMap((key) => map[key] === undefined ? [] : [[key, map[key]] as [string, T]])
}

/** One `level` row for each unit, so that a long course stays inside the size limit of a row. */
export const MANDARIN_UNITS_DATA = defineGameData<UnitProgress>({
  game: 'mandarin',
  localStorageKey: STORAGE_KEY,
  parse: parseUnitProgress,
  encode: (progress) => {
    const rows: GameDataSlotInput[] = UNITS.map((unit) => ({
      scope: 'level',
      slot: String(unit.order),
      data: filled({
        lessons: Object.fromEntries(pick(progress.lessons, unit.lessons.map((lesson) => lesson.id))),
        words: Object.fromEntries(pick(progress.words, unit.lessons.flatMap((lesson) => lesson.words))
          .map(([id, word]) => [id, { clears: word.right, ...(word.first && word.last ? { first: word.first, last: word.last } : {}) }])),
      }),
    }))
    const goals = pick(progress.caught, WATCH_GOALS.map((goal) => goal.id)).filter(([, words]) => Object.keys(words).length > 0)
    rows.push({ scope: 'profile', slot: 'default', data: filled({ days: progress.days, caught: Object.fromEntries(goals) }) })
    return rows.filter((row) => Object.keys(row.data).length > 0)
  },
  decode: (rows) => {
    const profile = rows.get(definitionRowKey('profile', 'default'))?.data
    const units = UNITS.flatMap((unit) => {
      const row = rows.get(definitionRowKey('level', String(unit.order)))
      return row ? [row.data] : []
    })
    if (!profile && units.length === 0) return null
    return parseUnitProgress({
      ...profile,
      lessons: Object.assign({}, ...units.map((unit) => unit.lessons)),
      words: mapValues(Object.assign({}, ...units.map((unit) => unit.words)), (word) => isRecord(word) ? { ...word, right: word.clears } : null),
    })
  },
})

/** Needs `MANDARIN_UNITS_DATA` to have been loaded by `initializeGameDataPersistence`. */
export const accountUnitProgress: UnitProgressStore = {
  load() {
    try {
      return parseUnitProgress(JSON.parse(gameDataStorage()?.getItem(STORAGE_KEY) ?? 'null')) ?? EMPTY_UNIT_PROGRESS
    } catch {
      return EMPTY_UNIT_PROGRESS
    }
  },
  save(progress) {
    try {
      gameDataStorage()?.setItem(STORAGE_KEY, JSON.stringify(progress))
    } catch {
      // Storage is full or blocked: the lesson goes on, unsaved.
    }
  },
}
