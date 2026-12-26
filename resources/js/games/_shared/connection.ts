/** A Wi-Fi association can survive a captive portal or a lost uplink.
 * Keep the deadline through body consumption, including a stalled JSON body. */
export async function withDeadline<T>(ms: number, request: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), ms)
  try {
    return await request(controller.signal)
  } finally {
    clearTimeout(timer)
  }
}
