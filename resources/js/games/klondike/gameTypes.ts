import type { DrawCount, Table } from './engine/table'

export const KLONDIKE_PROGRESS_STORAGE_KEY = 'bwh.klondike.progress.v1'
export const KLONDIKE_SAVE_STORAGE_KEY = 'bwh.klondike.save.v1'
export const KLONDIKE_OPTIONS_STORAGE_KEY = 'bwh.klondike.options.v1'
export const KLONDIKE_MUTED_STORAGE_KEY = 'bwh.klondike.muted.v1'
export const KLONDIKE_ROTATE_HINT_STORAGE_KEY = 'bwh.klondike.rotate-hint.v1'

/** What the player picks before a deal. Changing either one needs a new deal. */
export interface DealOptions {
  drawCount: DrawCount
  /** Deal only cards the solver has already played through to a win. */
  winnable: boolean
}

export const DEFAULT_OPTIONS: DealOptions = { drawCount: 1, winnable: true }

/** One deal being played. `tables` holds every position since the deal, so undo has no limit. */
export interface GameRun {
  options: DealOptions
  /** The dealt pack as `encodeDeck` writes it. */
  deck: string
  /** The moves played, as `encodeMove` writes them. */
  moves: readonly string[]
  /** The deal, then the table after each move; the last one is on screen. */
  tables: readonly [Table, ...Table[]]
  elapsedSeconds: number
  /** This deal is already in the games-played count. */
  counted: boolean
}

export interface DrawStats {
  gamesPlayed: number
  gamesWon: number
  bestSeconds: number | null
  bestMoves: number | null
}

export interface SavedProgress {
  version: 1
  draws: Record<DrawCount, DrawStats>
}
