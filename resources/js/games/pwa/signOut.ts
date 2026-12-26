import { withDeadline } from '../_shared/connection'
import { flushGameDataWrites } from '../_shared/gameDataPersistence'
import { clearGamePwaSession } from './cacheCleanup'

/** A captive portal can answer with HTML even while navigator.onLine is true.
 * Verify the same session that rendered the form before removing offline data. */
export async function signOut(form: HTMLFormElement): Promise<void> {
  if (form.hasAttribute('aria-busy')) return
  form.setAttribute('aria-busy', 'true')
  const message = form.querySelector<HTMLElement>('[role="alert"]')
  if (message) message.hidden = true
  let submitted = false
  try {
    const token = form.querySelector<HTMLInputElement>('[name="_token"]')?.value
    if (!token || navigator.onLine === false) return
    const connected = await withDeadline(4_000, async (signal) => {
      const response = await fetch('/api/games/data?include_saves=0', {
        cache: 'no-store', credentials: 'same-origin', redirect: 'error', signal,
        headers: { Accept: 'application/json' },
      })
      return response.ok && !response.redirected && response.headers.get('X-CSRF-TOKEN') === token
        && response.headers.get('Content-Type')?.includes('application/json')
        && Array.isArray((await response.json() as { data?: unknown }).data)
    })
    if (!connected) return
    await flushGameDataWrites()
    if (!navigator.onLine) return
    await clearGamePwaSession()
    form.submit()
    submitted = true
  } catch {
    // Keep the account shadow and cached games available to retry.
  } finally {
    if (!submitted) {
      form.removeAttribute('aria-busy')
      if (message) message.hidden = false
    }
  }
}
