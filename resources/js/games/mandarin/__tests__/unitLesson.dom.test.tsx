/** The unit lessons on screen: played through with no sound, resumed, and forgiving of a wrong answer. */
import { act, fireEvent, render, screen, within } from '@testing-library/react'

import { findPreviewScenario } from '../adapters/previewScenarios'
import { createMemoryPreviewStore, type PreviewStore } from '../adapters/previewStore'
import { NULL_SFX_PLAYER } from '../audio/sfxRecipes'
import { parseUnitProgress } from '../domain/unitProgress'
import { parseRun } from '../domain/unitRun'
import { UNIT_LESSONS, unitLine, unitWord } from '../domain/units'
import { MandarinGame } from '../MandarinGame'
import { createPreviewRuntime } from '../runtime/previewRuntime'

jest.mock('../scene/webglSupport', () => ({ probeWebGl: () => false }))

async function open(store: PreviewStore): Promise<() => void> {
  const runtime = createPreviewRuntime({ scenario: findPreviewScenario('fresh'), store, speechSynthesis: null, sfx: NULL_SFX_PLAYER })
  const view = render(<MandarinGame runtime={runtime} />)
  await act(() => jest.advanceTimersByTimeAsync(10))
  return () => {
    view.unmount()
    runtime.dispose()
  }
}

const tap = (testId: string): void => { fireEvent.click(screen.getByTestId(testId)) }
const wait = (ms: number): Promise<void> => act(() => jest.advanceTimersByTimeAsync(ms))

/** Answers whatever is on screen correctly, and moves on. */
async function answerStep(store: PreviewStore): Promise<void> {
  const run = parseRun(store.loadUnitRun())!
  const step = run.steps[run.at]!
  if (step.kind === 'subtitle') {
    tap('unit-roll')
    expect(screen.getByTestId('unit-subtitle')).toHaveTextContent(unitLine(step.line).zh)
    expect(screen.queryByTestId('unit-option')).toBeNull()
    await wait(step.ms)
    expect(screen.getByTestId('unit-subtitle')).toBeEmptyDOMElement()
  }
  if (step.kind === 'make' || step.kind === 'order') {
    const pieces = step.kind === 'make' ? unitWord(step.word).parts!.map((id) => unitWord(id).zh) : unitLine(step.line).tiles!
    for (const zh of pieces) fireEvent.click(within(screen.getByTestId('unit-tiles')).getByRole('button', { name: zh }))
  }
  if (step.kind === 'spot') for (const id of step.words) fireEvent.click(screen.getByRole('button', { name: unitWord(id).zh }))
  const right = screen.queryAllByTestId('unit-option').find((option) => option.dataset.correct === 'true')
  if (right) fireEvent.click(right)
  if (screen.queryByTestId('unit-next')) tap('unit-next')
  else await wait(1300)
}

describe('a unit lesson', () => {
  beforeEach(() => jest.useFakeTimers({ now: new Date(2026, 11, 28, 9) }))
  afterEach(() => jest.useRealTimers())

  it('plays both units without a sound, and opens something to watch', async () => {
    const store = createMemoryPreviewStore()
    const close = await open(store)
    expect(screen.queryByTestId('unit-words')).toBeNull()
    tap('unit-main')
    for (const [index, lesson] of UNIT_LESSONS.entries()) {
      expect(screen.getByTestId('unit-lesson')).toHaveAttribute('data-lesson-id', lesson.id)
      expect(screen.queryByTestId('unit-hear')).toBeNull()
      for (let count = 0; count < lesson.steps.length; count += 1) await answerStep(store)
      for (const part of lesson.story) {
        expect(screen.getByTestId('unit-story')).toHaveTextContent(unitLine(part.line).zh)
        tap('unit-next')
      }
      const done = screen.getByTestId('unit-lesson-done')
      expect(done).toHaveTextContent(lesson.ending)
      expect(within(done).getAllByTestId('unit-trick')).toHaveLength(lesson.tricks.length)
      if (lesson.id === 'u1-l3') expect(within(done).getByRole('link', { name: /Watch on YouTube/ })).toHaveAttribute('rel', 'noopener noreferrer')
      if (index < UNIT_LESSONS.length - 1) tap('unit-next-lesson')
    }
    tap('unit-back-home')
    expect(screen.getByTestId('unit-main')).toHaveTextContent('Warm up your words')
    expect(screen.getAllByTestId('unit-word')).toHaveLength(31)
    expect(screen.getByTestId('unit-tricks')).toHaveTextContent('16 of 16 collected')
    expect(screen.getByTestId('unit-week').querySelectorAll('[data-lit="true"]')).toHaveLength(1)
    // One long day of right answers is learning, not yet strong.
    expect(screen.getAllByTestId('unit-word').every((word) => word.dataset.strength !== '3')).toBe(true)

    tap('unit-main')
    for (let count = 0; count < 9; count += 1) await answerStep(store)
    expect(screen.getByTestId('unit-warm-up-done')).toBeInTheDocument()
    close()
  })

  it('brings a missed question back, and carries on where the player stopped', async () => {
    const store = createMemoryPreviewStore()
    let close = await open(store)
    tap('unit-main')
    expect(screen.getByTestId('unit-sound-trick')).toHaveTextContent('Sounds a little like “knee”')
    await answerStep(store)
    // The reminder gives the sound and leaves the meaning to the player.
    tap('unit-hint-button')
    expect(screen.getByTestId('unit-hint')).toHaveTextContent(/^Sounds a little like “knee”$/)
    fireEvent.click(screen.getAllByTestId('unit-option').find((option) => option.dataset.correct === 'false')!)
    expect(screen.getByTestId('unit-feedback')).toHaveTextContent('It will come back in a moment.')
    expect(screen.getByTestId('unit-sound-trick')).toHaveTextContent('tap their knee: you')
    // A miss waits for the player.
    await wait(5000)
    tap('unit-next')
    expect(parseRun(store.loadUnitRun())!.steps[5]).toEqual({ kind: 'meaning', word: 'you' })
    expect(parseUnitProgress(store.loadUnits())!.words.you!.right).toBe(0)
    tap('unit-leave')
    close()

    close = await open(store)
    expect(screen.getByTestId('unit-main')).toHaveTextContent('Continue: Four characters, three free words')
    tap('unit-main')
    expect(screen.getByTestId('unit-lesson')).toHaveAttribute('data-step', '2')
    close()
  })

  it('lets a wrongly placed piece be taken back', async () => {
    const store = createMemoryPreviewStore()
    const close = await open(store)
    tap('unit-main')
    const make = UNIT_LESSONS[0]!.steps.findIndex((step) => step.kind === 'make')
    for (let count = 0; count < make; count += 1) await answerStep(store)
    const piece = (zh: string): void => { fireEvent.click(within(screen.getByTestId('unit-tiles')).getByRole('button', { name: zh })) }
    piece('好')
    piece('你')
    expect(screen.getByTestId('unit-feedback')).toHaveTextContent('It starts with 你 (you).')
    fireEvent.click(within(screen.getByTestId('unit-answer')).getByRole('button', { name: '好' }))
    piece('好')
    expect(screen.getByTestId('unit-subtitle')).toHaveTextContent('你好hello')
    close()
  })
})
