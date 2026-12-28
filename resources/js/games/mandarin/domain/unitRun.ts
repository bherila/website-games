/** One pass through a unit lesson, or a warm-up: which step is next, and what a miss does. */
import { z } from 'zod'

import { seededShuffle } from './random'
import { type UnitProgress, wordStrength } from './unitProgress'
import { isKnownStep, UNIT_LESSONS, unitLine, type UnitStep, unitStepSchema, unitWord } from './units'

export const WARM_UP = 'warm-up'
const WARM_UP_WORDS = 6
const WARM_UP_LINE_MS = 1500
/** A missed question comes back after this many others. */
const RETRY_AFTER = 3

const runSchema = z.object({
  lessonId: z.string(),
  /** Keeps the order of the answers the same when a lesson is resumed. */
  seed: z.string(),
  steps: z.array(unitStepSchema).min(1),
  at: z.number().int().min(0),
})

export type UnitRun = z.infer<typeof runSchema>

export function startLesson(lessonId: string, seed: string): UnitRun {
  const lesson = UNIT_LESSONS.find((entry) => entry.id === lessonId)
  if (!lesson) throw new Error(`Unknown unit lesson ${lessonId}`)
  return { lessonId, seed, steps: lesson.steps, at: 0 }
}

/** The weakest words first, then lines the player has read before. */
export function startWarmUp(progress: UnitProgress, seed: string): UnitRun {
  const words = seededShuffle(Object.keys(progress.words), seed)
    .sort((a, b) => wordStrength(progress.words[a]) - wordStrength(progress.words[b]))
    .slice(0, WARM_UP_WORDS)
    .map((word, index): UnitStep => ({ kind: index % 2 ? 'find' : 'meaning', word }))
  const read = UNIT_LESSONS.filter((lesson) => progress.lessons[lesson.id])
    .flatMap((lesson) => lesson.steps.flatMap((step) => step.kind === 'read' ? [step.line] : []))
  const lines = seededShuffle(read, seed).slice(0, 3).map((line): UnitStep => ({ kind: 'subtitle', line, ms: WARM_UP_LINE_MS }))
  return { lessonId: WARM_UP, seed, steps: [...words, ...lines], at: 0 }
}

/** A saved run with questions left, unless the lesson has changed since in a way that no longer fits it. */
export function parseRun(value: unknown): UnitRun | null {
  const run = runSchema.safeParse(value)
  if (!run.success || run.data.at >= run.data.steps.length || !run.data.steps.every(isKnownStep)) return null
  return run.data.lessonId === WARM_UP || UNIT_LESSONS.some((lesson) => lesson.id === run.data.lessonId) ? run.data : null
}

export function nextStep(run: UnitRun): UnitRun {
  return { ...run, at: run.at + 1 }
}

/** Puts the current question back a few steps on, so a miss is always followed by another go. */
export function askAgain(run: UnitRun): UnitRun {
  const steps = [...run.steps]
  steps.splice(Math.min(run.at + 1 + RETRY_AFTER, steps.length), 0, run.steps[run.at]!)
  return { ...run, steps }
}

/** "I know this one": also drops the question about it that would come straight after. */
export function skipWord(run: UnitRun): UnitRun {
  const [step, following] = [run.steps[run.at], run.steps[run.at + 1]]
  const repeats = step?.kind === 'meet' && following?.kind === 'meaning' && following.word === step.word
  return { ...run, at: run.at + (repeats ? 2 : 1) }
}

export interface UnitOption { id: string; label: string; correct: boolean }

/** The answers to choose from. A word's first question has two, later ones have three. */
export function optionsFor(run: UnitRun, progress: UnitProgress): UnitOption[] {
  const step = run.steps[run.at]!
  const seed = `${run.seed}:${run.at}`
  const written = (right: string, wrong: readonly string[]): UnitOption[] => seededShuffle(
    [right, ...wrong].map((label, index) => ({ id: label, label, correct: index === 0 })), seed)
  switch (step.kind) {
    case 'guess': return written(unitWord(step.word).en, step.wrong)
    case 'read':
    case 'subtitle': {
      const line = unitLine(step.line)
      return written(line.en, line.wrong ?? [])
    }
    case 'meaning':
    case 'find': {
      const met = Object.keys(progress.words).filter((id) => id !== step.word)
      // Only the very first question of all has nothing met to choose from.
      const pool = met.length > 0 ? met : [UNIT_LESSONS[0]!.words.find((id) => id !== step.word)!]
      const wrong = seededShuffle(pool, seed).slice(0, (progress.words[step.word]?.right ?? 0) > 0 ? 2 : 1)
      return seededShuffle([step.word, ...wrong], seed).map((id) => ({
        id, label: step.kind === 'find' ? unitWord(id).zh : unitWord(id).en, correct: id === step.word,
      }))
    }
    default: return []
  }
}

export interface UnitTile { id: string; zh: string }

/** The pieces to assemble: a word's parts and one that does not belong, or a line's words. */
export function tilesFor(run: UnitRun, progress: UnitProgress): { tiles: UnitTile[]; answer: string[] } {
  const step = run.steps[run.at]!
  const seed = `${run.seed}:${run.at}`
  if (step.kind === 'make') {
    const parts = unitWord(step.word).parts ?? []
    const spare = seededShuffle(Object.keys(progress.words).filter((id) => !unitWord(id).parts && !parts.includes(id)), seed).slice(0, 1)
    return { tiles: seededShuffle([...parts, ...spare], seed).map((id) => ({ id, zh: unitWord(id).zh })), answer: parts }
  }
  if (step.kind !== 'order') return { tiles: [], answer: [] }
  const tiles = (unitLine(step.line).tiles ?? []).map((zh, index) => ({ id: String(index), zh }))
  const answer = tiles.map((tile) => tile.id)
  const shuffled = seededShuffle(tiles, seed)
  return { tiles: shuffled.every((tile, index) => tile.id === answer[index]) ? shuffled.reverse() : shuffled, answer }
}
