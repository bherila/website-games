/**
 * The unit lessons: single characters, the words they build, and short lines read at subtitle
 * speed. They are bundled with the game and are not part of the course revision, so adding one
 * never needs a new revision and a line without a recording never blocks a deploy.
 */
import { z } from 'zod'

import unitsJson from '../../../../data/mandarin/units.v1.json'

const id = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/)

/** English that sounds close to it, and a picture that ties that sound to the meaning. */
const soundSchema = z.object({ like: z.string(), trick: z.string() }).strict()

const wordSchema = z.object({
  id, zh: z.string(), pinyin: z.string(), en: z.string(), tip: z.string(),
  /** The words this one is assembled from, in order. */
  parts: z.array(id).min(2).optional(),
  sound: soundSchema.optional(),
}).strict()

const lineSchema = z.object({
  id, zh: z.string(), pinyin: z.string(), en: z.string(),
  /** Two meanings that are not this line's. */
  wrong: z.array(z.string()).length(2).optional(),
  note: z.string().optional(),
  /** The line cut into pieces, in order, for putting back together. */
  tiles: z.array(z.string()).min(2).optional(),
  sound: soundSchema.optional(),
}).strict()

export const unitStepSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('meet'), word: id }).strict(),
  z.object({ kind: z.literal('guess'), word: id, wrong: z.array(z.string()).length(2) }).strict(),
  z.object({ kind: z.literal('make'), word: id }).strict(),
  z.object({ kind: z.literal('meaning'), word: id }).strict(),
  z.object({ kind: z.literal('find'), word: id }).strict(),
  z.object({ kind: z.literal('read'), line: id }).strict(),
  z.object({ kind: z.literal('order'), line: id }).strict(),
  z.object({ kind: z.literal('subtitle'), line: id, ms: z.number().int().min(800) }).strict(),
  z.object({ kind: z.literal('spot'), line: id, words: z.array(id).min(1) }).strict(),
])

const lessonSchema = z.object({
  id, title: z.string(), scene: z.enum(['cake', 'door', 'plate']),
  /** The words this lesson introduces. */
  words: z.array(id),
  steps: z.array(unitStepSchema),
  story: z.array(z.object({ speaker: z.string(), line: id }).strict()),
  /** Extra words and phrases the lesson gives away for how they sound. They are never asked. */
  tricks: z.array(id),
  ending: z.string(),
}).strict()

const unitsSchema = z.object({
  schemaVersion: z.literal(1),
  words: z.array(wordSchema),
  lines: z.array(lineSchema),
  units: z.array(z.object({ id, order: z.number().int().min(1), title: z.string(), lessons: z.array(lessonSchema) }).strict()),
  goals: z.array(z.object({
    id, afterUnit: z.number().int().min(1), title: z.string(), detail: z.string(),
    /** Words to listen and look out for while watching. */
    words: z.array(id), url: z.url().optional(),
  }).strict()),
}).strict()

export type SoundAlike = z.infer<typeof soundSchema>
export type UnitWord = z.infer<typeof wordSchema>
export type UnitLine = z.infer<typeof lineSchema>
export type UnitStep = z.infer<typeof unitStepSchema>
export type UnitLesson = z.infer<typeof lessonSchema>
export type WatchGoal = z.infer<typeof unitsSchema>['goals'][number]
export type StageScene = UnitLesson['scene']

const data = unitsSchema.parse(unitsJson)

export const UNITS = data.units
export const UNIT_WORDS = data.words
export const WATCH_GOALS = data.goals
export const UNIT_LESSONS: readonly UnitLesson[] = UNITS.flatMap((unit) => unit.lessons)

const wordById = new Map(data.words.map((word) => [word.id, word]))
const lineById = new Map(data.lines.map((line) => [line.id, line]))
const longestFirst = [...data.words].sort((a, b) => b.zh.length - a.zh.length)

export function unitWord(wordId: string): UnitWord {
  const word = wordById.get(wordId)
  if (!word) throw new Error(`Unknown unit word ${wordId}`)
  return word
}

export function unitLine(lineId: string): UnitLine {
  const line = lineById.get(lineId)
  if (!line) throw new Error(`Unknown unit line ${lineId}`)
  return line
}

/** The word or line a `unit` audio source speaks. */
export function unitSpeech(sourceId: string): UnitWord | UnitLine | null {
  return wordById.get(sourceId) ?? lineById.get(sourceId) ?? null
}

/** The words a line is made of. The longest match wins, so 不能 is not also counted as 不. */
export function wordsInLine(zh: string): string[] {
  const found: string[] = []
  let rest = zh
  for (const word of longestFirst) {
    if (!rest.includes(word.zh)) continue
    found.push(word.id)
    rest = rest.split(word.zh).join('|')
  }
  return found
}

/** Whether every word and line a step names still exists, for steps read back from storage. */
export function isKnownStep(step: UnitStep): boolean {
  return 'word' in step ? wordById.has(step.word) : lineById.has(step.line)
}
