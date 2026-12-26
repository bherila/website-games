import { msg } from '@/i18n/translate'

import type { Direction, EngineEvent, GameState } from './engine/types'
import type { CameraView } from './scene/cameraRig'

export const TOTAL_LEVELS = 45

export const GAME_TITLE = msg("Chick's Challenge")
export const GAME_EMOJI = '🐥'

export const PROGRESS_STORAGE_KEY = 'bwh.chicks-challenge.progress.v1'

/** Tween duration for a normal step; forced slides run faster and chain. */
export const STEP_TWEEN_MS = 110
export const SLIDE_TWEEN_MS = 70
/** Auto-repeat cadence while a key/direction is held. */
export const INPUT_REPEAT_MS = 150
/**
 * How long a press must be held before auto-repeat starts. A normal tap or
 * swipe lasts well under this, so one gesture is always exactly one step.
 */
export const INPUT_REPEAT_DELAY_MS = 400
/** Max queued intents so fast play stays responsive without skipping. */
export const INPUT_BUFFER_MAX = 2

export type GamePhase = 'select' | 'playing' | 'won' | 'dead'

/** Undo history cap per run; far beyond any level's par, small in memory. */
export const UNDO_HISTORY_MAX = 2000

/**
 * Stars from the winning run's move count vs the level's par:
 * 3 within 10% over par, 2 within 50%, otherwise 1.
 */
export function starsForMoves(moves: number, par: number): number {
  if (moves <= Math.ceil(par * 1.1)) {
    return 3
  }

  if (moves <= Math.ceil(par * 1.5)) {
    return 2
  }

  return 1
}

/**
 * Contract between ChicksGame (engine owner) and ChicksScene (renderer).
 * moveSeq increments once per accepted move; the scene consumes that move's
 * events exactly once and may accelerate playback when it falls behind.
 */
export interface SceneProps {
  /** A retry rebuilds graphics only; the parent retains the puzzle and history. */
  graphicsAttempt?: number
  onGraphicsStatus?: (status: GraphicsStatus) => void
  state: GameState
  events: readonly EngineEvent[]
  moveSeq: number
  /**
   * The latest rejected move, if any. A new `seq` plays a short nudge toward
   * `dir`, so an illegal move is visible even with the sound muted.
   */
  bump?: BumpSignal | null
  /** Changing this snaps every sprite to `state` without tweens (undo). */
  resetKey?: number
  /**
   * The scene writes what it last drew here (null while no frame is live), so
   * the UI can hit-test a tap against the chick without three.js.
   */
  renderedViewRef?: { current: RenderedView | null }
}

/** The camera and the chick as last drawn; `player` is in tile units and mid-tween while moving. */
export interface RenderedView {
  readonly camera: CameraView
  readonly player: { readonly x: number, readonly y: number }
}

export type GraphicsStatus = 'loading' | 'ready' | 'failed'

export interface BumpSignal {
  readonly seq: number
  readonly dir: Direction
}
