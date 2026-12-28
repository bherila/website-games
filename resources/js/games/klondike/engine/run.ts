import type { DealOptions, GameRun } from '../gameTypes'
import { type Card, decodeDeck, encodeDeck } from './cards'
import { applyMove, dealTable, decodeMove, encodeMove, isWon, type Move, type Table } from './table'

export function startRun(deck: readonly Card[], options: DealOptions): GameRun {
  return { options, deck: encodeDeck(deck), moves: [], tables: [dealTable(deck)], elapsedSeconds: 0, counted: false }
}

export function currentTable(run: GameRun): Table {
  return run.tables.at(-1)!
}

/** The run after a move, or null when the rules don't allow it. */
export function playMove(run: GameRun, move: Move): GameRun | null {
  const table = applyMove(currentTable(run), move, run.options.drawCount)

  return table && { ...run, moves: [...run.moves, encodeMove(move)], tables: [...run.tables, table], counted: true }
}

export function canUndo(run: GameRun): boolean {
  return run.moves.length > 0 && !isWon(currentTable(run))
}

export function undoMove(run: GameRun): GameRun {
  const [deal, ...later] = run.tables

  return canUndo(run) ? { ...run, moves: run.moves.slice(0, -1), tables: [deal, ...later.slice(0, -1)] } : run
}

/** The same cards from the start. It stays one game: it is not counted again and its clock runs on. */
export function restartRun(run: GameRun): GameRun {
  return { ...run, moves: [], tables: [run.tables[0]] }
}

/** Rebuilds a run by playing its moves again, or null if they don't fit the deal or already won it. */
export function replayRun(saved: Omit<GameRun, 'tables'>): GameRun | null {
  const deck = decodeDeck(saved.deck)
  if (!deck) return null
  const tables: [Table, ...Table[]] = [dealTable(deck)]
  for (const text of saved.moves) {
    const move = decodeMove(text)
    const table = move && applyMove(tables.at(-1)!, move, saved.options.drawCount)
    if (!table) return null
    tables.push(table)
  }

  return isWon(tables.at(-1)!) ? null : { ...saved, tables }
}
