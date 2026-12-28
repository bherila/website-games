import { defineGameData, definitionRowKey, gameDataStorage, isSaveSlotBlocked } from '../_shared/gameDataPersistence'
import { isRecord, parseInteger, parseString, safeLocalStorage } from '../_shared/progressParsers'
import { replayRun } from './engine/run'
import { DRAW_COUNTS, type DrawCount } from './engine/table'
import {
  type DealOptions,
  DEFAULT_OPTIONS,
  type DrawStats,
  type GameRun,
  KLONDIKE_OPTIONS_STORAGE_KEY,
  KLONDIKE_PROGRESS_STORAGE_KEY,
  KLONDIKE_ROTATE_HINT_STORAGE_KEY,
  KLONDIKE_SAVE_STORAGE_KEY,
  type SavedProgress,
} from './gameTypes'

type ReadStorage = Pick<Storage, 'getItem'>
type WriteStorage = Pick<Storage, 'setItem'>

function emptyStats(): DrawStats {
  return { gamesPlayed: 0, gamesWon: 0, bestSeconds: null, bestMoves: null }
}

export function createInitialProgress(): SavedProgress {
  return { version: 1, draws: { 1: emptyStats(), 3: emptyStats() } }
}

/**
 * `profile/default`: stats for each draw count, under `draw_1` and `draw_3`. `GameDataMerger`
 * settles two devices by metric name: the counts keep the higher value and `best_seconds` and
 * `best_moves` the lower one. A best is left out until there is one.
 */
export const KLONDIKE_GAME_DATA = defineGameData<SavedProgress>({
  game: 'klondike',
  localStorageKey: KLONDIKE_PROGRESS_STORAGE_KEY,
  parse: parseSavedProgress,
  encode: (progress) => [{
    scope: 'profile',
    slot: 'default',
    data: {
      version: 1,
      draws: Object.fromEntries(DRAW_COUNTS.map((draw) => {
        const stats = progress.draws[draw]

        return [`draw_${draw}`, {
          games_played: stats.gamesPlayed,
          games_won: stats.gamesWon,
          ...(stats.bestSeconds !== null && { best_seconds: stats.bestSeconds }),
          ...(stats.bestMoves !== null && { best_moves: stats.bestMoves }),
        }]
      })),
    },
  }],
  decode: (rows) => {
    const row = rows.get(definitionRowKey('profile', 'default'))
    if (row?.data.version !== 1) return null

    const draws = isRecord(row.data.draws) ? row.data.draws : {}
    const stats = (draw: DrawCount): DrawStats => {
      const entry = draws[`draw_${draw}`]

      return isRecord(entry)
        ? parseStats({ gamesPlayed: entry.games_played, gamesWon: entry.games_won, bestSeconds: entry.best_seconds, bestMoves: entry.best_moves })
        : emptyStats()
    }

    return { version: 1, draws: { 1: stats(1), 3: stats(3) } }
  },
})

/** `save/autosave`: the deal and the moves played, which rebuild the table and its whole undo history. */
export const KLONDIKE_SAVE_DATA = defineGameData<SavedRun>({
  game: 'klondike',
  localStorageKey: KLONDIKE_SAVE_STORAGE_KEY,
  parse: parseSavedRun,
  encode: (run) => [{
    scope: 'save',
    slot: 'autosave',
    data: {
      version: 1,
      draw_count: run.drawCount,
      winnable: run.winnable,
      deck: run.deck,
      moves: run.moves,
      elapsed_seconds: run.elapsedSeconds,
      counted: run.counted,
    },
  }],
  decode: (rows) => {
    const row = rows.get(definitionRowKey('save', 'autosave'))

    return !row || row.isDeleted
      ? null
      : parseSavedRun({ ...row.data, drawCount: row.data.draw_count, elapsedSeconds: row.data.elapsed_seconds })
  },
  clearSlots: [{ scope: 'save', slot: 'autosave' }],
})

interface SavedRun extends DealOptions {
  version: 1
  deck: string
  /** Encoded moves separated by spaces. */
  moves: string
  elapsedSeconds: number
  counted: boolean
}

export function loadProgress(storage: ReadStorage | null = gameDataStorage()): SavedProgress {
  return readJson(storage, KLONDIKE_PROGRESS_STORAGE_KEY, parseSavedProgress) ?? createInitialProgress()
}

export function saveProgress(progress: SavedProgress, storage: WriteStorage | null = gameDataStorage()): void {
  writeJson(storage, KLONDIKE_PROGRESS_STORAGE_KEY, progress)
}

export function recordGamePlayed(progress: SavedProgress, draw: DrawCount): SavedProgress {
  const stats = progress.draws[draw]

  return withStats(progress, draw, { ...stats, gamesPlayed: stats.gamesPlayed + 1 })
}

export function recordWin(progress: SavedProgress, draw: DrawCount, seconds: number, moves: number): SavedProgress {
  const stats = progress.draws[draw]

  return withStats(progress, draw, {
    ...stats,
    gamesWon: stats.gamesWon + 1,
    bestSeconds: Math.max(1, Math.min(seconds, stats.bestSeconds ?? Infinity)),
    bestMoves: Math.min(moves, stats.bestMoves ?? Infinity),
  })
}

function withStats(progress: SavedProgress, draw: DrawCount, stats: DrawStats): SavedProgress {
  return { ...progress, draws: { ...progress.draws, [draw]: stats } }
}

/** Both draw counts together, for the home page card. */
export function loadStatsSummary(storage: ReadStorage | null = gameDataStorage()): DrawStats {
  const all = Object.values(loadProgress(storage).draws)
  const lowest = (values: (number | null)[]): number | null => {
    const known = values.filter((value) => value !== null)

    return known.length > 0 ? Math.min(...known) : null
  }

  return {
    gamesPlayed: all.reduce((sum, stats) => sum + stats.gamesPlayed, 0),
    gamesWon: all.reduce((sum, stats) => sum + stats.gamesWon, 0),
    bestSeconds: lowest(all.map((stats) => stats.bestSeconds)),
    bestMoves: lowest(all.map((stats) => stats.bestMoves)),
  }
}

export function loadSavedRun(storage: ReadStorage | null = gameDataStorage()): GameRun | null {
  const saved = readJson(storage, KLONDIKE_SAVE_STORAGE_KEY, parseSavedRun)

  return saved && toRun(saved)
}

export function saveRun(run: GameRun, elapsedSeconds: number, storage: WriteStorage | null = gameDataStorage()): void {
  if (isSaveSlotBlocked('klondike', 'autosave')) return
  const saved: SavedRun = {
    version: 1,
    ...run.options,
    deck: run.deck,
    moves: run.moves.join(' '),
    elapsedSeconds,
    counted: run.counted,
  }
  writeJson(storage, KLONDIKE_SAVE_STORAGE_KEY, saved)
}

export function clearSavedRun(storage: Pick<Storage, 'removeItem'> | null = gameDataStorage()): void {
  if (isSaveSlotBlocked('klondike', 'autosave')) return
  try {
    storage?.removeItem(KLONDIKE_SAVE_STORAGE_KEY)
  } catch {
    // The next deal replaces it.
  }
}

/** The last choices made on this device; like mute, they are not part of the account. */
export function loadOptions(storage: ReadStorage | null = safeLocalStorage()): DealOptions {
  return readJson(storage, KLONDIKE_OPTIONS_STORAGE_KEY, parseOptions) ?? DEFAULT_OPTIONS
}

export function saveOptions(options: DealOptions, storage: WriteStorage | null = safeLocalStorage()): void {
  writeJson(storage, KLONDIKE_OPTIONS_STORAGE_KEY, options)
}

/** Whether this device still gets the suggestion to turn the phone sideways. */
export function wantsRotateHint(storage: ReadStorage | null = safeLocalStorage()): boolean {
  return readJson(storage, KLONDIKE_ROTATE_HINT_STORAGE_KEY, (value) => value === 'done') !== true
}

export function dismissRotateHint(storage: WriteStorage | null = safeLocalStorage()): void {
  writeJson(storage, KLONDIKE_ROTATE_HINT_STORAGE_KEY, 'done')
}

function readJson<T>(storage: ReadStorage | null, key: string, parse: (value: unknown) => T | null): T | null {
  try {
    const raw = storage?.getItem(key)

    return raw ? parse(JSON.parse(raw)) : null
  } catch {
    return null
  }
}

function writeJson(storage: WriteStorage | null, key: string, value: unknown): void {
  try {
    storage?.setItem(key, JSON.stringify(value))
  } catch {
    // A full or blocked storage must never interrupt play.
  }
}

function parseOptions(value: unknown): DealOptions | null {
  if (!isRecord(value) || typeof value.winnable !== 'boolean') return null
  const drawCount = DRAW_COUNTS.find((draw) => draw === value.drawCount)

  return drawCount === undefined ? null : { drawCount, winnable: value.winnable }
}

function parseStats(value: Record<string, unknown>): DrawStats {
  return {
    gamesPlayed: parseInteger(value.gamesPlayed, 0) ?? 0,
    gamesWon: parseInteger(value.gamesWon, 0) ?? 0,
    bestSeconds: parseInteger(value.bestSeconds, 1),
    bestMoves: parseInteger(value.bestMoves, 1),
  }
}

function parseSavedProgress(value: unknown): SavedProgress | null {
  if (!isRecord(value) || value.version !== 1 || !isRecord(value.draws)) return null
  const { draws } = value
  const stats = (draw: DrawCount): DrawStats => {
    const entry = draws[draw]

    return isRecord(entry) ? parseStats(entry) : emptyStats()
  }

  return { version: 1, draws: { 1: stats(1), 3: stats(3) } }
}

/** Accepts only a save whose moves are all legal from its deal, so a damaged one is never shown. */
function parseSavedRun(value: unknown): SavedRun | null {
  const options = parseOptions(value)
  if (!options || !isRecord(value) || value.version !== 1) return null
  const deck = parseString(value.deck)
  const moves = parseString(value.moves)
  const elapsedSeconds = parseInteger(value.elapsedSeconds, 0)
  if (deck === null || moves === null || elapsedSeconds === null) return null
  const saved: SavedRun = { version: 1, ...options, deck, moves, elapsedSeconds, counted: value.counted === true }

  return toRun(saved) && saved
}

function toRun({ drawCount, winnable, deck, moves, elapsedSeconds, counted }: SavedRun): GameRun | null {
  return replayRun({ options: { drawCount, winnable }, deck, moves: moves === '' ? [] : moves.split(' '), elapsedSeconds, counted })
}
