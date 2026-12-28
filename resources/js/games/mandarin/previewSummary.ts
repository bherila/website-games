/**
 * Read-only summaries of Mandarin progress for the game-select card.
 *
 * Supports both live progress (partitioned into guest and per-account stores,
 * resolved via the current authentication context) and the mock preview
 * partition for preview mode. Reads local storage only; never touches or
 * relabels queued events.
 */
import { readAuthenticationContext } from '../_shared/gameDataPersistence'
import {
  createLocalPreviewStore,
  createLocalStore,
  livePartitionPrefix,
  safeLocalStorage,
} from './adapters/previewStore'
import { loadCourse } from './domain/course'
import { parseStoredProgress,type PreviewProgress } from './domain/progress'
import { accountUnitProgress, EMPTY_UNIT_PROGRESS, parseUnitProgress, type UnitProgress } from './domain/unitProgress'
import { UNIT_WORDS } from './domain/units'

export interface MandarinSummary {
  started: boolean
  scenesCompleted: number
  totalScenes: number
  nodesCompleted: number
  totalNodes: number
  /** Characters and words met in the unit lessons. */
  wordsMet: number
  totalWords: number
}

export type MandarinPreviewSummary = MandarinSummary

function summarize(progress: PreviewProgress | null, units: UnitProgress): MandarinSummary {
  const course = loadCourse()
  const wordsMet = Object.keys(units.words).length
  return {
    started: wordsMet > 0 || (!!progress && (progress.onboardingComplete || progress.completedNodeIds.length > 0)),
    scenesCompleted: progress?.completedSceneIds.length ?? 0,
    totalScenes: course.scenes.length,
    nodesCompleted: progress?.completedNodeIds.length ?? 0,
    totalNodes: course.nodes.length,
    wordsMet,
    totalWords: UNIT_WORDS.length,
  }
}

/**
 * Resolves the account partition identifier from the current authentication context.
 * Returns `'user:' + accountId` when signed in, or `null` for a guest.
 */
export function resolveMandarinAccountPartitionId(storage: Storage | null = safeLocalStorage()): string | null {
  const auth = readAuthenticationContext(storage)
  if (!auth.authenticated || !auth.accountId) {
    return null
  }
  return auth.accountId.startsWith('user:') ? auth.accountId : `user:${auth.accountId}`
}

/**
 * Summarizes the mock preview partition (`mandarin.preview.*`). Retained for
 * scenarios where preview mode is intentionally used.
 */
export function summarizeMandarinPreview(storage: Storage | null = safeLocalStorage()): MandarinPreviewSummary {
  const store = createLocalPreviewStore(storage)
  const progress = parseStoredProgress(store.loadProgress(), loadCourse())
  return summarize(progress, parseUnitProgress(store.loadUnits()) ?? EMPTY_UNIT_PROGRESS)
}

/**
 * Summarizes live-course progress for the active identity (guest or authenticated account).
 * An optional explicit `accountPartitionId` can be passed (e.g. `'user:42'` or `null`)
 * to query a specific partition directly.
 */
export function summarizeMandarinLive(
  storage: Storage | null = safeLocalStorage(),
  accountPartitionId?: string | null,
): MandarinSummary {
  const partitionId = accountPartitionId !== undefined
    ? accountPartitionId
    : resolveMandarinAccountPartitionId(storage)
  const progress = parseStoredProgress(createLocalStore(storage, livePartitionPrefix(partitionId)).loadProgress(), loadCourse())
  return summarize(progress, accountUnitProgress.load())
}
