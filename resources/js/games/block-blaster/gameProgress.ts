import { commitGameData } from '../_shared/gameDataPersistence'
import { defineLevelStarsProgress } from '../_shared/levelStarsProgress'
import { BLOCK_BLASTER_PROGRESS_STORAGE_KEY, type SavedProgress, TOTAL_LEVELS } from './gameTypes'

const progress = defineLevelStarsProgress({
  game: 'block-blaster',
  storageKey: BLOCK_BLASTER_PROGRESS_STORAGE_KEY,
  totalLevels: TOTAL_LEVELS,
})

export const BLOCK_BLASTER_GAME_DATA = progress.gameData
export const { createInitialProgress, loadProgress, parseSavedProgress, recordWin } = progress

/** Keep unsaved wins across attempts, including any newer stars from another tab. */
export function latestProgress(unsaved?: SavedProgress): SavedProgress {
  const latest = loadProgress()
  if (unsaved) {
    latest.unlockedLevel = Math.max(latest.unlockedLevel, unsaved.unlockedLevel)
    for (const [level, stars] of Object.entries(unsaved.stars)) {
      const id = Number(level)
      latest.stars[id] = Math.max(latest.stars[id] ?? 0, stars)
    }
  }
  return latest
}

export function saveProgress(value: SavedProgress): boolean {
  return commitGameData('block-blaster', { [BLOCK_BLASTER_PROGRESS_STORAGE_KEY]: JSON.stringify(value) })
}
