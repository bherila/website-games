// Badges are optional, device-local progress. If storage fills up on the winning
// move, keep the newest daily and weekly records for the campaign's retry.
const waiting = new Map<string, string>()

export function readBadge(key: string): string | null {
  return waiting.get(key) ?? localStorage.getItem(key)
}

export function saveBadge(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
    waiting.delete(key)
  } catch {
    waiting.set(key, value)
  }
}

export function retryBadge(key: string): void {
  const pending = waiting.get(key)
  if (pending !== undefined) saveBadge(key, pending)
}
