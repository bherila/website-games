import '@testing-library/jest-dom'

import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import * as React from 'react'
import * as ReactDomClient from 'react-dom/client'

import { learning as Learning } from '../index'
import type * as State from '../state'

const MINUTE = 60_000

/** A fresh page: the module's own memory is gone, the browser's storage stays. */
async function openGame(): Promise<{ learning: typeof Learning, state: typeof State }> {
  jest.resetModules()
  // One React for the page and for `act`.
  jest.doMock('react', () => React)
  jest.doMock('react-dom/client', () => ReactDomClient)
  const { learning, prepareLearning } = await import('../index')
  const state = await import('../state')
  await prepareLearning()

  return { learning, state }
}

const tap = (name: string | RegExp): void => { act(() => { fireEvent.click(screen.getByRole('button', { name })) }) }
const breakThen = (learning: typeof Learning, start: (boosted: boolean) => void, boost?: string): void => act(() => learning.breakThen(start, boost))

let now = Date.UTC(2026, 11, 28)

beforeEach(() => {
  window.localStorage.clear()
  now = Date.UTC(2026, 11, 28)
  jest.spyOn(Date, 'now').mockImplementation(() => now)
  // jsdom has no modal dialogs.
  HTMLDialogElement.prototype.showModal = function showModal() { this.open = true }
  HTMLDialogElement.prototype.close = function close() { this.open = false }
})

afterEach(() => {
  document.body.replaceChildren()
  jest.restoreAllMocks()
})

it('never holds up a player who has not chosen anything to learn', async () => {
  const { learning } = await openGame()
  const start = jest.fn()
  learning.attemptEnded()
  breakThen(learning, start)

  expect(start).toHaveBeenCalledWith(false)
  expect(screen.queryByTestId('card-break')).not.toBeInTheDocument()
})

it('shows the chosen number of cards after an attempt, then starts the next one in the same tap', async () => {
  const { learning, state } = await openGame()
  state.updateLearning({ subject: 'mandarin', cardsPerBreak: 2 })
  const { prepareLearning } = await import('../index')
  await prepareLearning()

  const start = jest.fn()
  breakThen(learning, start)
  expect(start).toHaveBeenCalledTimes(1)

  learning.attemptEnded()
  breakThen(learning, start)
  expect(start).toHaveBeenCalledTimes(1)
  expect(screen.getByText('你好')).toBeInTheDocument()

  tap('Next card')
  tap('Keep playing')
  expect(start).toHaveBeenCalledTimes(2)
  expect(screen.queryByTestId('card-break')).not.toBeInTheDocument()
  expect(state.learningState().points).toBe(2)
  expect(Object.keys(state.learningState().cards)).toEqual(['mandarin:hello', 'mandarin:i'])
})

it('waits the chosen time between breaks, also in another game, and ignores a quick restart', async () => {
  const first = await openGame()
  first.state.updateLearning({ subject: 'mandarin', cardsPerBreak: 1, gapMinutes: 3 })
  const game = await openGame()
  const start = jest.fn()
  game.learning.attemptEnded()
  breakThen(game.learning, start)
  tap('Keep playing')

  now += 2 * MINUTE
  const other = await openGame()
  other.learning.attemptEnded()
  breakThen(other.learning, start)
  expect(start).toHaveBeenCalledTimes(2)

  now += 2 * MINUTE
  breakThen(other.learning, start)
  expect(screen.getByTestId('card-break')).toBeInTheDocument()
  tap('I don’t know')
  tap('Keep playing')
  now += 10 * MINUTE
  other.learning.attemptStarted()
  now += 5_000
  breakThen(other.learning, start)
  expect(start).toHaveBeenCalledTimes(4)
})

it('pays for every answer, more for a right one, and sells a boost', async () => {
  const first = await openGame()
  first.state.updateLearning({
    subject: 'mandarin', cardsPerBreak: 2, points: 3, cards: { 'mandarin:hello': [0, 0, 0], 'mandarin:who': [0, 1, 1], ...Object.fromEntries(['i', 'you', 'be', 'he'].map((id) => [`mandarin:${id}`, [1, 29_000_000, 0]] as const)) },
  })
  const { learning, state } = await openGame()
  const start = jest.fn()
  const inGame = jest.fn()
  window.addEventListener('keydown', inGame)
  learning.attemptEnded()
  breakThen(learning, start, '1 extra ball')

  const options = (): HTMLElement[] => [1, 2, 3].map((choice) => document.querySelector<HTMLElement>(`[data-choice="${choice}"]`)!)
  const right = options().findIndex(({ textContent }) => textContent === 'Hello')
  act(() => { fireEvent.keyDown(document.body, { key: String(right + 1) }) })
  expect(inGame).not.toHaveBeenCalled()
  expect(state.learningState().points).toBe(5)

  tap('Next card')
  act(() => options().find(({ textContent }) => textContent !== 'who')!.click())
  expect(state.learningState().points).toBe(6)
  expect(state.learningState().cards['mandarin:who']?.[0]).toBe(0)
  expect(screen.getByText('Not quite')).toHaveFocus()

  tap('Use 6 points: 1 extra ball')
  expect(start).toHaveBeenCalledWith(true)
  expect(state.learningState().points).toBe(0)
  window.removeEventListener('keydown', inGame)
})

it('keeps an answer while the settings are open, and plays on when the mode is turned off there', async () => {
  const first = await openGame()
  first.state.updateLearning({ subject: 'mandarin', cardsPerBreak: 1, cards: { 'mandarin:hello': [0, 0, 0] } })
  const { learning, state } = await openGame()
  const start = jest.fn()
  learning.attemptEnded()
  breakThen(learning, start)
  tap('I don’t know')
  tap('Learning Mode settings')
  tap('Done')
  expect(screen.getByText('Now you know')).toBeInTheDocument()

  tap('Learning Mode settings')
  act(() => { fireEvent.click(screen.getByRole('radio', { name: 'Nothing' })) })
  tap('Play without cards')
  expect(start).toHaveBeenCalledWith(false)
  expect(state.learningState()).toMatchObject({ subject: null, points: 1 })
})

it('starts the game when the browser closes the cards', async () => {
  const first = await openGame()
  first.state.updateLearning({ subject: 'mandarin' })
  const { learning } = await openGame()
  const start = jest.fn()
  learning.attemptEnded()
  breakThen(learning, start)
  act(() => { fireEvent(screen.getByTestId('card-break'), new Event('close')) })

  await waitFor(() => expect(start).toHaveBeenCalledTimes(1))
})

it('keeps the earned points if the game refuses a replacement run', async () => {
  const first = await openGame()
  first.state.updateLearning({ subject: 'mandarin', cardsPerBreak: 1, points: 5 })
  const { learning } = await openGame()
  learning.attemptEnded()
  breakThen(learning, () => false, '40 extra gold')
  tap('Use 6 points: 40 extra gold')
  expect((await openGame()).state.learningState().points).toBe(6)
})
