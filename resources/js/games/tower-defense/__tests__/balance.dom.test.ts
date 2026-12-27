import { LAST_AUTHENTICATED_USER_KEY } from '../../pwa/serviceWorkerPolicy'
import { recordResult, sendResults } from '../balance'
import { createGameState } from '../gameEngine'
import { levelById } from '../levels'

const original = globalThis.fetch
const post = jest.fn()
beforeEach(() => {
  localStorage.clear()
  document.head.innerHTML = '<meta name="csrf-token" content="test">'
  document.body.innerHTML = '<script id="app-initial-data" type="application/json">{"authenticated":true,"currentUser":{"id":7}}</script>'
  globalThis.fetch = post
  post.mockReset()
})
afterEach(() => {
  globalThis.fetch = original
  jest.restoreAllMocks()
})

it('ignores guests and rounds that can still be resumed', () => {
  const state = createGameState(levelById(1)!)
  recordResult(state)
  document.body.innerHTML = ''
  state.status = 'won'
  recordResult(state)
  expect(post).not.toHaveBeenCalled()
  expect(localStorage.length).toBe(0)
})

it('keeps an offline result through a portal, isolates accounts and retries the same receipt exactly until acknowledged', async () => {
  const online = jest.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  const state = createGameState(levelById(8, true)!)
  Object.assign(state, { waveNumber: 16, lives: 0, status: 'lost', clock: 602 })
  recordResult(state)
  expect(post).not.toHaveBeenCalled()
  online.mockReturnValue(true)
  localStorage.setItem(LAST_AUTHENTICATED_USER_KEY, '8')
  await sendResults()
  expect(post).not.toHaveBeenCalled()
  localStorage.setItem(LAST_AUTHENTICATED_USER_KEY, '7')
  post.mockResolvedValueOnce({ status: 200 }).mockResolvedValueOnce({ status: 204 })
  await sendResults()
  await sendResults()
  await sendResults()
  expect(post).toHaveBeenCalledTimes(2)
  const first = post.mock.calls[0]![1] as RequestInit
  expect(first.body).toEqual((post.mock.calls[1]![1] as RequestInit).body)
  if (typeof first.body !== 'string') throw new Error('Missing result body')
  expect(JSON.parse(first.body)).toEqual({ result: {
    receipt: expect.any(String), hard: true, level: 8, waves: state.waves.length, wave: 16, lives: 0, half_minutes: 20,
  } })
})
