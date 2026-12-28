import { definitionRowKey } from '../../_shared/gameDataPersistence'
import { EMPTY_UNIT_PROGRESS, MANDARIN_UNITS_DATA, parseUnitProgress, recordFinished, recordMet, recordRight, toggleCaught, weekOfLanterns, wordStrength } from '../domain/unitProgress'
import { askAgain, parseRun, skipWord, startLesson, startWarmUp, WARM_UP } from '../domain/unitRun'

const monday = new Date(2026, 11, 28, 9)
const tuesday = new Date(2026, 11, 29, 9)

describe('unit progress', () => {
  it('makes a word strong only after right answers on two different days', () => {
    let progress = recordMet(EMPTY_UNIT_PROGRESS, 'you')
    expect(wordStrength(progress.words.you)).toBe(1)
    for (let count = 0; count < 9; count += 1) progress = recordRight(progress, ['you'], monday)
    expect(wordStrength(progress.words.you)).toBe(2)
    expect(wordStrength(recordRight(progress, ['you'], tuesday).words.you)).toBe(3)
  })

  it('lights the days played this week and none from the week before', () => {
    const progress = recordFinished(recordFinished(EMPTY_UNIT_PROGRESS, 'u1-l1', monday), null, tuesday)
    expect(progress.lessons).toEqual({ 'u1-l1': '2026-12-28' })
    expect(weekOfLanterns(progress, tuesday).map((day) => day.lit)).toEqual([true, true, false, false, false, false, false])
    expect(weekOfLanterns(progress, new Date(2027, 0, 5)).some((day) => day.lit)).toBe(false)
  })

  it('survives the trip through the account, and never sends an empty map', () => {
    let progress = recordRight(recordMet(EMPTY_UNIT_PROGRESS, 'you'), ['i'], monday)
    progress = toggleCaught(recordFinished(progress, 'u1-l1', monday), 'short-video', 'you')
    const rows = MANDARIN_UNITS_DATA.encode(progress)
    expect(rows.map((row) => `${row.scope}/${row.slot}`)).toEqual(['level/1', 'profile/default'])
    const stored = new Map(rows.map((row) => [definitionRowKey(row.scope, row.slot), { ...row, game: 'mandarin' as const, revision: 1, updatedAt: null }]))
    expect(MANDARIN_UNITS_DATA.decode(stored)).toEqual(progress)
    expect(MANDARIN_UNITS_DATA.encode(EMPTY_UNIT_PROGRESS)).toEqual([])
    expect(MANDARIN_UNITS_DATA.decode(new Map())).toBeNull()
  })

  it('drops what it cannot read, and words that are no longer taught', () => {
    expect(parseUnitProgress({ words: { you: { right: -1 }, gone: { right: 4 }, i: 'x' }, lessons: [], days: { mon: 3 } }))
      .toEqual({ ...EMPTY_UNIT_PROGRESS, words: { you: { right: 0, first: null, last: null } } })
    expect(parseUnitProgress('nonsense')).toBeNull()
  })
})

describe('a unit lesson run', () => {
  it('asks a missed question again three questions later, also at the end', () => {
    const run = { ...startLesson('u1-l1', 'seed'), at: 1 }
    const again = askAgain(run)
    expect(again.steps[5]).toEqual(run.steps[1])
    expect(again.steps).toHaveLength(run.steps.length + 1)
    const last = { ...run, at: run.steps.length - 1 }
    expect(askAgain(last).steps.at(-1)).toEqual(last.steps[last.at])
  })

  it('skips the question about a word the player already knows', () => {
    expect(skipWord(startLesson('u1-l1', 'seed')).at).toBe(2)
  })

  it('resumes a saved run, but not a finished or outdated one', () => {
    const run = { ...startLesson('u1-l2', 'seed'), at: 4 }
    expect(parseRun(JSON.parse(JSON.stringify(run)))).toEqual(run)
    expect(parseRun({ ...run, at: run.steps.length })).toBeNull()
    expect(parseRun({ ...run, lessonId: 'gone' })).toBeNull()
    expect(parseRun({ ...run, steps: [{ kind: 'meet', word: 'gone' }] })).toBeNull()
    expect(parseRun(null)).toBeNull()
  })

  it('warms up the weakest words first, then lines from finished lessons', () => {
    let progress = EMPTY_UNIT_PROGRESS
    for (const id of ['you', 'good', 'hello', 'i', 'group', 'we', 'you-all']) progress = recordMet(progress, id)
    for (let count = 0; count < 4; count += 1) progress = recordRight(progress, ['you'], monday)
    progress = recordFinished(progress, 'u1-l1', monday)
    const run = startWarmUp(progress, 'seed')
    expect(run.lessonId).toBe(WARM_UP)
    expect(run.steps.filter((step) => 'word' in step)).toHaveLength(6)
    expect(run.steps).not.toContainEqual(expect.objectContaining({ word: 'you' }))
    expect(run.steps.at(-1)).toEqual({ kind: 'subtitle', line: 'line-hello-all', ms: 1500 })
  })
})
