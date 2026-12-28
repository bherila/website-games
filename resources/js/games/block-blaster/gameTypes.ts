import type { LevelStarsProgress } from '../_shared/levelStarsProgress'
import type { BlockRun } from './deviceRun'
import { LEVELS } from './levels/levels'
import type { LevelDef, StarThresholds } from './levels/levelTypes'

export const TOTAL_LEVELS = LEVELS.length

export const BLOCK_BLASTER_PROGRESS_STORAGE_KEY = 'bwh.block-blaster.progress.v1'

export type GameStatus = 'select' | 'playing' | 'won' | 'lost'

export type SavedProgress = LevelStarsProgress

export interface HintScreenPosition {
  x: number
  y: number
}

/**
 * Contract between the React shell (BlockBlasterGame) and the three.js/cannon-es scene
 * (BlockBlasterScene). The shell owns balls/status/progress state; the scene owns the
 * simulation and reports events. Remounting the scene (React `key`) restarts the level.
 */
export interface SceneProps {
  resume?: BlockRun | undefined
  checkpoint?: { current: (() => unknown) | null }
  level: LevelDef
  ballsRemaining: number
  status: 'playing' | 'won' | 'lost'
  /** True until the player fires the first shot of a hinted tutorial level. */
  hintVisible: boolean
  /** Startup failures retry graphics without beginning a new level attempt. */
  onGraphicsUnavailable?: (unavailable: boolean) => void
  onReturnToMenu: () => void
  onShotFired: () => void
  onBlocksCleared: (cleared: number, total: number) => void
  onWin: () => void
  onLose: () => void
  /** Screen-space position of the hinted block (CSS px within the canvas), null when hidden. */
  onHintPosition?: (position: HintScreenPosition | null) => void
}

export function computeStars(ballsRemaining: number, thresholds: StarThresholds): 1 | 2 | 3 {
  if (ballsRemaining >= thresholds.threeStar) {
    return 3
  }
  if (ballsRemaining >= thresholds.twoStar) {
    return 2
  }
  return 1
}

/** Learning Mode grants an extra shot, but the original shot targets still apply. */
export function starsForAttempt(level: LevelDef, ballsRemaining: number): 1 | 2 | 3 {
  const shots = level.balls - ballsRemaining
  const budget = LEVELS[level.id - 1]?.balls ?? level.balls
  return computeStars(budget - shots, level.starThresholds)
}
