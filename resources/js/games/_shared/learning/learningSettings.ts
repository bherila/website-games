/** The player's Learning Mode choices, shared by every game on this device. */
import { useSyncExternalStore } from 'react'

export const CARDS_PER_BREAK = [1, 2, 3] as const
export const GAP_MINUTES = [0, 3, 10] as const

export interface LearningSettings {
  /** What the player is learning; null turns card breaks off. */
  subject: 'mandarin' | null
  cardsPerBreak: (typeof CARDS_PER_BREAK)[number]
  /** The least time between breaks; 0 is after every level. */
  gapMinutes: (typeof GAP_MINUTES)[number]
  pinyin: 'after-answer' | 'always'
}

const STORAGE_KEY = 'bwh.learning.v1'
const DEFAULTS: LearningSettings = { subject: null, cardsPerBreak: 2, gapMinutes: 3, pinyin: 'after-answer' }

const listeners = new Set<() => void>()
let current: LearningSettings = load()

function load(): LearningSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as Partial<LearningSettings> | null
    if (!saved) return DEFAULTS

    return {
      subject: saved.subject === 'mandarin' ? 'mandarin' : null,
      cardsPerBreak: CARDS_PER_BREAK.find((count) => count === saved.cardsPerBreak) ?? DEFAULTS.cardsPerBreak,
      gapMinutes: GAP_MINUTES.find((gap) => gap === saved.gapMinutes) ?? DEFAULTS.gapMinutes,
      pinyin: saved.pinyin === 'always' ? 'always' : 'after-answer',
    }
  } catch {
    return DEFAULTS
  }
}

export function learningSettings(): LearningSettings {
  return current
}

export function updateLearningSettings(patch: Partial<LearningSettings>): void {
  current = { ...current, ...patch }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(current))
  } catch { /* The choice still holds until the page closes. */ }
  listeners.forEach((listener) => listener())
}

export function useLearningSettings(): LearningSettings {
  return useSyncExternalStore((listener) => {
    listeners.add(listener)

    return () => listeners.delete(listener)
  }, learningSettings)
}
