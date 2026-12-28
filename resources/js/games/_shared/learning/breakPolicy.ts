/**
 * When a card break is due. A game reports how its attempts go and asks before each start;
 * the break itself comes between the two, never during play.
 */

/** A restart sooner than this is part of solving the level, not the end of a try. */
export const RESTART_COUNTS_AFTER_MS = 20_000

export interface BreakClock {
  /** When the attempt now being played began; null between attempts. */
  attemptStartedAt: number | null
  /** An attempt has ended since the last break. */
  owed: boolean
  lastBreakAt: number | null
}

export const NEW_CLOCK: BreakClock = { attemptStartedAt: null, owed: false, lastBreakAt: null }

/** The attempt was won or lost. */
export function attemptEnded(clock: BreakClock): BreakClock {
  return { ...clock, attemptStartedAt: null, owed: true }
}

export function attemptStarted(clock: BreakClock, now: number): BreakClock {
  return { ...clock, attemptStartedAt: now }
}

/** Leaving an attempt to start again: a long enough try counts like a loss. */
export function attemptAbandoned(clock: BreakClock, now: number): BreakClock {
  if (clock.attemptStartedAt === null) return clock

  return { ...clock, attemptStartedAt: null, owed: clock.owed || now - clock.attemptStartedAt >= RESTART_COUNTS_AFTER_MS }
}

export function isBreakDue(clock: BreakClock, now: number, gapMinutes: number): boolean {
  return clock.owed && (clock.lastBreakAt === null || now - clock.lastBreakAt >= gapMinutes * 60_000)
}

export function breakTaken(clock: BreakClock, now: number): BreakClock {
  return { ...clock, owed: false, lastBreakAt: now }
}
