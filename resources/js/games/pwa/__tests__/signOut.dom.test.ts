import { flushGameDataWrites } from '../../_shared/gameDataPersistence'
import { clearGamePwaSession } from '../cacheCleanup'
import { signOut } from '../signOut'

jest.mock('../../_shared/gameDataPersistence', () => ({ flushGameDataWrites: jest.fn() }))
jest.mock('../cacheCleanup', () => ({ clearGamePwaSession: jest.fn() }))

const nativeFetch = globalThis.fetch
const request = jest.fn()
let form: HTMLFormElement

beforeEach(() => {
  jest.clearAllMocks()
  form = document.createElement('form')
  form.innerHTML = '<input name="_token" value="current"><p role="alert" hidden></p>'
  form.submit = jest.fn()
  globalThis.fetch = request
  request.mockResolvedValue({
    ok: true, headers: new Headers({ 'X-CSRF-TOKEN': 'current', 'Content-Type': 'application/json' }),
    json: async () => ({ data: [] }),
  })
})

afterEach(() => {
  globalThis.fetch = nativeFetch
  jest.useRealTimers()
})

it('keeps the local games and allows another attempt after a portal response', async () => {
  request.mockResolvedValueOnce({ ok: true, headers: new Headers({ 'Content-Type': 'text/html' }) })
  await signOut(form)
  expect(form.submit).not.toHaveBeenCalled()
  expect(clearGamePwaSession).not.toHaveBeenCalled()
  expect(form.querySelector('[role=alert]')?.hasAttribute('hidden')).toBe(false)
  await signOut(form)
  expect(flushGameDataWrites).toHaveBeenCalledTimes(1)
  expect(clearGamePwaSession).toHaveBeenCalledTimes(1)
  expect(form.submit).toHaveBeenCalledTimes(1)
})

it('blocks stale sessions, failed uploads and duplicate submits', async () => {
  request.mockResolvedValueOnce({ ok: true, headers: new Headers({ 'X-CSRF-TOKEN': 'another' }) })
  await signOut(form)
  expect(flushGameDataWrites).not.toHaveBeenCalled()
  jest.mocked(flushGameDataWrites).mockRejectedValueOnce(new Error('Offline'))
  await Promise.all([signOut(form), signOut(form)])
  expect(request).toHaveBeenCalledTimes(2)
  expect(clearGamePwaSession).not.toHaveBeenCalled()
  expect(form.submit).not.toHaveBeenCalled()
})

it('times out without removing the caches', async () => {
  jest.useFakeTimers()
  request.mockImplementationOnce((_url: string, { signal }: RequestInit) => new Promise((_resolve, reject) => {
    signal?.addEventListener('abort', () => reject(new Error('Timeout')))
  }))
  const attempt = signOut(form)
  await jest.advanceTimersByTimeAsync(4_000)
  await attempt
  expect(form.hasAttribute('aria-busy')).toBe(false)
  expect(clearGamePwaSession).not.toHaveBeenCalled()
  expect(form.submit).not.toHaveBeenCalled()
})
