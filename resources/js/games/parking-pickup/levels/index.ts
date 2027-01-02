import type { Level } from '../engine/types'
import levels from './levels.json'
import { type LevelText, readLevel } from './levelText'

/** Built by `scripts/parking-pickup/generate-levels.mjs` from `plans.ts`. */
export const LEVELS: readonly Level[] = (levels as LevelText[]).map(readLevel)

/** The first levels teach one idea each, with extra help on screen. */
export const LESSONS = 7
