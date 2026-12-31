/** The unit lessons as content: nothing is asked before it has been taught, and every question has one answer. */
import { EMPTY_UNIT_PROGRESS, recordMet } from '../domain/unitProgress'
import { optionsFor, startLesson, tilesFor } from '../domain/unitRun'
import { UNIT_LESSONS, UNIT_WORDS, unitLine, unitWord, WATCH_GOALS, wordsInLine } from '../domain/units'

const withoutPunctuation = (zh: string): string => zh.replace(/\P{Script=Han}/gu, '')

describe('unit lessons', () => {
  it('builds every word from words that were taught before it', () => {
    const order = UNIT_LESSONS.flatMap((lesson) => lesson.words)
    expect(new Set(order)).toEqual(new Set(UNIT_WORDS.map((word) => word.id)))
    for (const word of UNIT_WORDS) {
      if (!word.parts) continue
      expect(word.parts.map((id) => unitWord(id).zh).join('')).toBe(word.zh)
      for (const part of word.parts) expect(order.indexOf(part)).toBeLessThan(order.indexOf(word.id))
    }
  })

  it('introduces each word before a step or a story line uses it', () => {
    const taught = new Set<string>()
    for (const lesson of UNIT_LESSONS) {
      for (const step of lesson.steps) {
        if (step.kind === 'meet' || step.kind === 'guess') taught.add(step.word)
        // A word built from known parts may be built before it is ever shown.
        else if (step.kind === 'make') {
          for (const part of unitWord(step.word).parts!) expect(taught).toContain(part)
          taught.add(step.word)
        } else if ('word' in step) expect(taught).toContain(step.word)
        else if (step.kind === 'spot') for (const id of step.words) expect(taught).toContain(id)
        else for (const id of wordsInLine(unitLine(step.line).zh)) expect(taught).toContain(id)
      }
      for (const id of lesson.words) expect(taught).toContain(id)
      for (const { line } of lesson.story) {
        const words = wordsInLine(unitLine(line).zh)
        for (const id of words) expect(taught).toContain(id)
        const left = words.reduce((rest, id) => rest.split(unitWord(id).zh).join(''), unitLine(line).zh)
        expect(withoutPunctuation(left)).toBe('')
      }
    }
  })

  it('gives every question different answers with exactly one right', () => {
    let progress = EMPTY_UNIT_PROGRESS
    for (const lesson of UNIT_LESSONS) {
      let run = startLesson(lesson.id, 'seed')
      for (const step of lesson.steps) {
        const options = optionsFor(run, progress)
        if (['meaning', 'find', 'guess', 'read', 'subtitle'].includes(step.kind)) {
          expect(options.length).toBeGreaterThanOrEqual(2)
          expect(options.filter((option) => option.correct)).toHaveLength(1)
          expect(new Set(options.map((option) => option.label)).size).toBe(options.length)
        } else expect(options).toEqual([])
        if (step.kind === 'make' || step.kind === 'order') {
          const { tiles, answer } = tilesFor(run, progress)
          expect(tiles.map((tile) => tile.id)).toEqual(expect.arrayContaining(answer))
          expect(tiles.map((tile) => tile.id)).not.toEqual(answer)
        }
        if (step.kind === 'order') expect(unitLine(step.line).tiles!.join('')).toBe(withoutPunctuation(unitLine(step.line).zh))
        if (step.kind === 'spot') for (const id of step.words) expect(unitLine(step.line).zh).toContain(unitWord(id).zh)
        if ('word' in step) progress = recordMet(progress, step.word)
        run = { ...run, at: run.at + 1 }
      }
    }
  })

  it('counts the longest word in a line, not the ones inside it', () => {
    expect(wordsInLine('我不能说。').sort()).toEqual(['cannot', 'i', 'say'])
    expect(wordsInLine('我知道是谁。').sort()).toEqual(['be', 'i', 'know', 'who'])
  })

  it('gives every new character a sound-alike, and never a sound-alike without its meaning', () => {
    for (const word of UNIT_WORDS) if (!word.parts) expect(word.sound).toBeDefined()
    const extras = UNIT_LESSONS.flatMap((lesson) => lesson.tricks)
    expect(new Set(extras).size).toBe(extras.length)
    for (const id of extras) {
      expect(unitLine(id).en).not.toBe('')
      expect(unitLine(id).sound).toBeDefined()
    }
    // The fruit is a different word, and the card has to say so.
    expect(unitLine('trick-watermelon')).toMatchObject({ zh: '我的美人', en: 'my beauty', note: expect.stringContaining('西瓜') })
  })

  it('links only to secure pages, and only asks for words that are taught', () => {
    for (const goal of WATCH_GOALS) {
      if (goal.url) expect(goal.url).toMatch(/^https:/)
      for (const id of goal.words) expect(unitWord(id).id).toBe(id)
    }
  })
})
