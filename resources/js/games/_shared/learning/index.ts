/**
 * Learning Mode for games, shaped like an ad SDK. A game reports that an attempt ended, and asks
 * for a break before the next one starts:
 *
 *   learning.attemptEnded()                          // won or lost
 *   learning.breakThen(() => startLevel(next))       // next level, retry, restart, level select
 *
 * This module decides whether a break is due. The cards, their settings, the points and the saving
 * live in their own layer over the page, so a game renders nothing and knows nothing about them.
 * The code for the cards is only loaded for players who use them. When it is not there, play goes on.
 */
import { safeLocalStorage } from '../progressParsers'
import { BOOST_PRICE } from './rewards'
import type { showBreak as ShowBreak } from './showBreak'
import { learningState, updateLearning } from './state'

/** Giving up on a level this soon is a second try at the same moment, not an attempt that ended. */
const RESTART_COUNTS_AFTER_MS = 20_000
/** Kept in the browser, so moving to another game does not bring the next break forward. */
const LAST_BREAK_KEY = 'bwh.learning.last-break'

let showBreak: typeof ShowBreak | null = null
let startedAt: number | null = null
let ended = false
let open = false

function lastBreakAt(): number {
  try {
    return Number(safeLocalStorage()?.getItem(LAST_BREAK_KEY) ?? 0)
  } catch {
    return 0
  }
}

function saveLastBreak(): void {
  try {
    safeLocalStorage()?.setItem(LAST_BREAK_KEY, String(Date.now()))
  } catch {
    // Without storage every break counts as the first.
  }
}

function isBreakDue(): boolean {
  const now = Date.now()
  const { gapMinutes, subject } = learningState()
  const attempted = ended || (startedAt !== null && now - startedAt >= RESTART_COUNTS_AFTER_MS)
  const sinceLast = now - lastBreakAt()

  // A clock that was set back must not hold breaks off until it catches up.
  return subject !== null && attempted && (sinceLast < 0 || sinceLast >= gapMinutes * 60_000)
}

/** Fetches the cards ahead of time, because a break has to open at once. */
export async function prepareLearning(): Promise<void> {
  if (showBreak || learningState().subject === null) return
  try {
    ({ showBreak } = await import('./showBreak'))
  } catch {
    // Offline before the cards were cached. The next attempt asks again.
  }
}

export const learning = {
  /** For a game that opens straight into play, so that restarting its first round counts too. */
  attemptStarted(): void {
    startedAt = Date.now()
  },

  /** The attempt was won or lost. */
  attemptEnded(): void {
    ended = true
    void prepareLearning()
  },

  /**
   * Starts the next attempt, after a break when one is due. `start` runs within the player's tap
   * either way, so it may unlock sound. `boost` names what the player can buy for the attempt with
   * their points, such as "1 extra ball". `start` is told whether they did.
   */
  breakThen(start: (boosted: boolean) => boolean | void, boost?: string): void {
    if (open) return
    const begin = (boosted: boolean): void => {
      open = false
      ended = false
      startedAt = Date.now()
      // A replacement run can fail to save. Charge only after the game accepts it.
      const spend = boosted && learningState().points >= BOOST_PRICE
      if (start(spend) !== false && spend) updateLearning({ points: learningState().points - BOOST_PRICE })
    }
    if (!showBreak || !isBreakDue()) {
      begin(false)

      return
    }
    open = true
    showBreak(boost, (boosted) => {
      saveLastBreak()
      begin(boosted)
    })
  },
}
