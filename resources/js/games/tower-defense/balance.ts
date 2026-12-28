import { z } from 'zod'

import { withDeadline } from '../_shared/connection'
import { readAuthenticationContext } from '../_shared/gameDataPersistence'
import { LAST_AUTHENTICATED_USER_KEY } from '../pwa/serviceWorkerPolicy'
import type { GameState } from './gameTypes'

// Results never enter the cloud save queue. A bad connection, full device or
// interrupted upload must not delay a save, sign-out or the next level.
const result = z.object({
  receipt: z.uuidv4(),
  level: z.int().min(1).max(30),
  hard: z.boolean(),
  waves: z.int().min(8).max(30),
  wave: z.int().min(1).max(30),
  lives: z.int().min(0).max(20),
  half_minutes: z.int().min(0).max(1440),
})
type Result = z.infer<typeof result>
const LIMIT = 20
const WEEK = 7 * 24 * 60 * 60 * 1000
const pendingResult = z.object({ expires: z.number(), result })
type Pending = z.infer<typeof pendingResult>

function key(account: string): string {
  return `bwh.tower-defense.results.v1.${account}`
}

function pending(account: string): Pending[] {
  try {
    const entries = z.array(pendingResult).max(LIMIT).parse(JSON.parse(localStorage.getItem(key(account)) ?? '[]'))
    return entries.filter((entry) => entry.expires > Date.now())
  } catch {
    return []
  }
}

function store(account: string, entries: Pending[]): void {
  if (entries.length) localStorage.setItem(key(account), JSON.stringify(entries.slice(-LIMIT)))
  else localStorage.removeItem(key(account))
}

let sending = false

export async function sendResults(): Promise<void> {
  if (sending) return
  sending = true
  try {
    const account = localStorage.getItem(LAST_AUTHENTICATED_USER_KEY)
    if (!account || navigator.onLine === false) return
    const token = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content
    if (!token) return
    for (let count = 0; count < LIMIT; count++) {
      if (localStorage.getItem(LAST_AUTHENTICATED_USER_KEY) !== account) return
      const next = pending(account)[0]
      if (!next) {
        store(account, [])
        return
      }
      const response = await withDeadline(4000, (signal) => fetch('/api/games/tower-defense/results', {
        method: 'POST', credentials: 'same-origin', redirect: 'error', keepalive: true, signal,
        headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-CSRF-TOKEN': token },
        body: JSON.stringify({ result: next.result }),
      }))
      if (response.status !== 204 && response.status !== 422) return
      store(account, pending(account).filter(({ result }) => result.receipt !== next.result.receipt))
    }
  } catch { /* Try again after reconnect or on the next visit. */ }
  finally { sending = false }
}

export function recordResult(state: GameState): void {
  if (state.status !== 'won' && state.status !== 'lost') return
  try {
    const { accountId } = readAuthenticationContext()
    if (!accountId || accountId === 'authenticated') return
    const summary: Result = {
      receipt: crypto.randomUUID(),
      level: state.level.id, hard: state.level.hard ?? false,
      waves: state.waves.length, wave: state.waveNumber, lives: state.lives,
      half_minutes: Math.min(1440, Math.round(state.clock / 30)),
    }
    store(accountId, [...pending(accountId), { result: summary, expires: Date.now() + WEEK }])
    void sendResults()
  } catch { /* Optional measurements never block gameplay. */ }
}

export function retryResultsOnReconnect(): () => void {
  const retry = () => { if (!document.hidden) void sendResults() }
  retry()
  window.addEventListener('online', retry)
  document.addEventListener('visibilitychange', retry)
  // The account data request can restore the CSRF token after the online event.
  const timer = window.setInterval(retry, 60_000)
  return () => {
    window.removeEventListener('online', retry)
    document.removeEventListener('visibilitychange', retry)
    window.clearInterval(timer)
  }
}
