import { useEffect, useRef, useState } from 'react'

import { type DatabaseGameSlug, readAuthenticationContext } from './gameDataPersistence'

/** Short-lived device checkpoints for games without an account autosave slot. */
function storageKey(game: DatabaseGameSlug): string {
  return `bwh.run.v1.${game}.${readAuthenticationContext().accountId ?? 'guest'}`
}

export function readRun<T>(game: DatabaseGameSlug, restore: (data: unknown) => T | null): T | null {
  try {
    const raw = localStorage.getItem(storageKey(game))
    if (!raw || raw.length > 250_000) return null
    return restore(JSON.parse(raw))
  } catch {
    return null
  }
}

/** Capture the latest committed state on suspension. Active simulations also checkpoint periodically. */
export function useDeviceRun(game: DatabaseGameSlug, active: boolean, snapshot: () => unknown, enabled = true): void {
  const [key] = useState(() => storageKey(game))
  const captureRef = useRef(snapshot)
  useEffect(() => { captureRef.current = snapshot }, [snapshot])
  useEffect(() => {
    if (!enabled) return
    const capture = () => {
      try {
        const data = active ? captureRef.current() : null
        if (data === null) localStorage.removeItem(key)
        else if (data !== undefined) localStorage.setItem(key, JSON.stringify(data))
      } catch { /* Private mode or quota pressure must never block play. */ }
    }
    if (!active) {
      capture()
      return
    }
    const suspend = () => { if (document.hidden) capture() }
    const interval = window.setInterval(() => { if (!document.hidden) capture() }, 5000)
    document.addEventListener('visibilitychange', suspend)
    window.addEventListener('pagehide', capture)
    return () => {
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', suspend)
      window.removeEventListener('pagehide', capture)
    }
  }, [active, enabled, key])
}
