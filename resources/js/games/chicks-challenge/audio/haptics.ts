import type { EngineEvent } from '../engine/types'

/**
 * Short vibrations for the two moments a phone player most needs to feel:
 * a rejected move (bump) and a death. Android honours `navigator.vibrate`; iOS
 * Safari does not implement it, so there the call is skipped. Muting the game
 * silences these too — mute is the game's one "be quiet" switch.
 */

/** A bump is a tick, not a buzz: held input repeats it every INPUT_REPEAT_MS. */
export const BUMP_VIBRATION_MS = 12
/** Death: two pulses, distinct from a bump even with the sound off. */
export const DEATH_VIBRATION_PATTERN: readonly number[] = [60, 50, 90]

/** The vibration for one move's events, or null when the move is silent to the touch. */
export function hapticPatternForEvents(events: readonly EngineEvent[]): number | readonly number[] | null {
  if (events.some((event) => event.type === 'died')) {
    return DEATH_VIBRATION_PATTERN
  }
  if (events.some((event) => event.type === 'bumped')) {
    return BUMP_VIBRATION_MS
  }

  return null
}

interface VibratingNavigator {
  vibrate?: (pattern: number | number[]) => boolean
}

/** Plays a pattern where the platform supports it; never throws. */
export function vibrate(pattern: number | readonly number[], target: VibratingNavigator | undefined = typeof navigator === 'undefined' ? undefined : navigator): void {
  if (typeof target?.vibrate !== 'function') {
    return
  }
  try {
    target.vibrate(typeof pattern === 'number' ? pattern : [...pattern])
  } catch {
    // Some browsers throw when the page lacks user activation; a missed buzz is harmless.
  }
}
