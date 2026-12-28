/**
 * Local persistence for the preview partition. Every key starts with
 * `mandarin.preview.` so preview data can never be confused with, merged into
 * or promoted to a real account's learning history.
 */
import type { PracticeEvent } from '../contracts/mandarin'
import type { RejectedEvent } from '../domain/outbox'

/** Permanently rejected events kept for inspection; the newest are kept. */
export const DEAD_LETTER_LIMIT = 200

export interface DeadLetter extends RejectedEvent {
  rejectedAt: string
}

export const PREVIEW_STORAGE_PREFIX = 'mandarin.preview.'
export const PREVIEW_KEYS = {
  progress: `${PREVIEW_STORAGE_PREFIX}progress.v1`,
  settings: `${PREVIEW_STORAGE_PREFIX}settings.v1`,
  outbox: `${PREVIEW_STORAGE_PREFIX}outbox.v1`,
  deadLetters: `${PREVIEW_STORAGE_PREFIX}outbox-dead.v1`,
  client: `${PREVIEW_STORAGE_PREFIX}client.v1`,
  units: `${PREVIEW_STORAGE_PREFIX}units.v1`,
  unitRun: `${PREVIEW_STORAGE_PREFIX}unit-run.v1`,
} as const

export interface PreviewStore {
  loadProgress(): unknown
  saveProgress(progress: unknown): void
  loadSettings(): unknown
  saveSettings(settings: unknown): void
  loadOutbox(): PracticeEvent[]
  saveOutbox(events: readonly PracticeEvent[]): void
  /** Events the server refused for good. Never resent. */
  loadDeadLetters(): DeadLetter[]
  /** False when the list could not be persisted; the caller must keep the events queued. */
  addDeadLetters(entries: readonly DeadLetter[]): boolean
  /** Unit lesson progress of the preview. A real player's is kept with their account's game data. */
  loadUnits(): unknown
  saveUnits(progress: unknown): void
  /** The unit lesson to resume on this device. */
  loadUnitRun(): unknown
  saveUnitRun(run: unknown): void
  /** Stable per-browser identifier for `clientInstanceId`. */
  clientInstanceId(create: () => string): string
  /** Removes every `mandarin.preview.*` key. */
  clearAll(): void
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>

function readJson(storage: StorageLike | null, key: string): unknown {
  if (!storage) return null
  try {
    const raw = storage.getItem(key)
    return raw === null ? null : (JSON.parse(raw) as unknown)
  } catch {
    return null
  }
}

/** Returns false when nothing was written (no storage, quota, private mode). */
function writeJson(storage: StorageLike | null, key: string, value: unknown): boolean {
  if (!storage) return false
  try {
    storage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    // Quota/private mode: the preview simply does not persist.
    return false
  }
}

/**
 * Store bound to one key prefix. Live play uses `mandarin.live.<account>.` so
 * guest, preview and each account keep separate queues and progress, and a
 * sign-in never relabels queued events.
 */
export function createLocalStore(storage: StorageLike | null, prefix: string): PreviewStore {
  const KEYS = {
    progress: `${prefix}progress.v1`,
    settings: `${prefix}settings.v1`,
    outbox: `${prefix}outbox.v1`,
    deadLetters: `${prefix}outbox-dead.v1`,
    client: `${prefix}client.v1`,
    units: `${prefix}units.v1`,
    unitRun: `${prefix}unit-run.v1`,
  }
  const loadDeadLetters = (): DeadLetter[] => {
    const value = readJson(storage, KEYS.deadLetters)
    return Array.isArray(value) ? (value as DeadLetter[]) : []
  }
  return {
    loadProgress: () => readJson(storage, KEYS.progress),
    saveProgress: (progress) => writeJson(storage, KEYS.progress, progress),
    loadSettings: () => readJson(storage, KEYS.settings),
    saveSettings: (settings) => writeJson(storage, KEYS.settings, settings),
    loadOutbox: () => {
      const value = readJson(storage, KEYS.outbox)
      return Array.isArray(value) ? (value as PracticeEvent[]) : []
    },
    saveOutbox: (events) => writeJson(storage, KEYS.outbox, events),
    loadDeadLetters,
    // One entry per event: a second tab, or an outbox write lost after the set-aside,
    // can reject the same event again, and a duplicate would inflate the count and
    // crowd distinct events out of the cap.
    addDeadLetters: (entries) => {
      const existing = loadDeadLetters()
      const seen = new Set(existing.map((entry) => entry.event.clientEventId))
      const added = entries.filter((entry) => !seen.has(entry.event.clientEventId) && seen.add(entry.event.clientEventId))
      return writeJson(storage, KEYS.deadLetters, [...existing, ...added].slice(-DEAD_LETTER_LIMIT))
    },
    loadUnits: () => readJson(storage, KEYS.units),
    saveUnits: (progress) => writeJson(storage, KEYS.units, progress),
    loadUnitRun: () => readJson(storage, KEYS.unitRun),
    saveUnitRun: (run) => writeJson(storage, KEYS.unitRun, run),
    clientInstanceId: (create) => {
      const existing = readJson(storage, KEYS.client)
      if (typeof existing === 'string' && existing.length > 0) return existing
      const created = create()
      writeJson(storage, KEYS.client, created)
      return created
    },
    clearAll: () => {
      if (!storage) return
      try {
        const keys: string[] = []
        for (let index = 0; index < storage.length; index += 1) {
          const key = storage.key(index)
          if (key && key.startsWith(prefix)) keys.push(key)
        }
        for (const key of keys) storage.removeItem(key)
      } catch {
        // ignore
      }
    },
  }
}

export function livePartitionPrefix(accountPartitionId: string | null): string {
  const partition = accountPartitionId ? accountPartitionId.replace(/[^A-Za-z0-9_-]/g, '_') : 'guest'
  return `mandarin.live.${partition}.`
}

export function createLocalPreviewStore(storage: StorageLike | null): PreviewStore {
  return createLocalStore(storage, PREVIEW_STORAGE_PREFIX)
}

export function createMemoryPreviewStore(): PreviewStore {
  const map = new Map<string, string>()
  const storage: StorageLike = {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => { map.set(key, value) },
    removeItem: (key) => { map.delete(key) },
    key: (index) => [...map.keys()][index] ?? null,
    get length() { return map.size },
  }
  return createLocalPreviewStore(storage)
}

export function safeLocalStorage(): Storage | null {
  if (typeof window === 'undefined') return null
  try {
    return window.localStorage
  } catch {
    return null
  }
}
