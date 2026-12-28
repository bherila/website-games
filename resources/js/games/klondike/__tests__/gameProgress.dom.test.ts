import { definitionRowKey } from '../../_shared/gameDataPersistence'
import { shuffledDeck } from '../engine/cards'
import { canUndo, currentTable, playMove, restartRun, startRun, undoMove } from '../engine/run'
import { DRAW } from '../engine/table'
import {
  createInitialProgress,
  KLONDIKE_GAME_DATA,
  KLONDIKE_SAVE_DATA,
  loadOptions,
  loadProgress,
  loadSavedRun,
  loadStatsSummary,
  recordGamePlayed,
  recordWin,
  saveOptions,
  saveProgress,
  saveRun,
} from '../gameProgress'
import { type GameRun, KLONDIKE_SAVE_STORAGE_KEY } from '../gameTypes'
import { seededRandom } from './testCards'

function playedRun(): GameRun {
  let run = startRun(shuffledDeck(seededRandom(9)), { drawCount: 3, winnable: true })
  for (let draw = 0; draw < 4; draw++) run = playMove(run, DRAW)!

  return run
}

/** What the server would send back for the rows a value was stored as. */
function roundTrip(definition: typeof KLONDIKE_SAVE_DATA, value: unknown): unknown {
  const rows = new Map(definition.encode(value).map((slot) => [
    definitionRowKey(slot.scope, slot.slot),
    { ...slot, data: JSON.parse(JSON.stringify(slot.data)) as Record<string, unknown>, game: definition.game, revision: 1, updatedAt: null },
  ]))

  return definition.decode(rows)
}

beforeEach(() => window.localStorage.clear())

it('resumes a run with its table, clock and whole undo history', () => {
  const run = playedRun()
  saveRun(run, 75)
  const resumed = loadSavedRun()!

  expect(resumed).toEqual({ ...run, elapsedSeconds: 75 })
  let undone = resumed
  while (canUndo(undone)) undone = undoMove(undone)
  expect(currentTable(undone)).toEqual(run.tables[0])
})

it('restarts the same cards without making it another game', () => {
  const run = restartRun(playedRun())

  expect(run).toMatchObject({ moves: [], counted: true })
  expect(run.tables).toHaveLength(1)
})

it.each([
  ['an illegal move', { moves: 'f0>c1' }],
  ['a move that is not one', { moves: 'd nonsense' }],
  ['a missing card', { deck: 'A'.repeat(52) }],
  ['a newer version', { version: 2 }],
  ['an unknown draw count', { drawCount: 2 }],
])('ignores a saved run with %s', (_name, damage) => {
  saveRun(playedRun(), 5)
  const saved = JSON.parse(window.localStorage.getItem(KLONDIKE_SAVE_STORAGE_KEY)!) as object
  window.localStorage.setItem(KLONDIKE_SAVE_STORAGE_KEY, JSON.stringify({ ...saved, ...damage }))

  expect(loadSavedRun()).toBeNull()
})

it('keeps stats for each draw count and adds them up for the home page', () => {
  let progress = recordGamePlayed(createInitialProgress(), 1)
  progress = recordWin(progress, 1, 300, 140)
  progress = recordWin(recordGamePlayed(progress, 1), 1, 400, 120)
  progress = recordGamePlayed(progress, 3)
  saveProgress(progress)

  expect(loadProgress().draws).toEqual({
    1: { gamesPlayed: 2, gamesWon: 2, bestSeconds: 300, bestMoves: 120 },
    3: { gamesPlayed: 1, gamesWon: 0, bestSeconds: null, bestMoves: null },
  })
  expect(loadStatsSummary()).toEqual({ gamesPlayed: 3, gamesWon: 2, bestSeconds: 300, bestMoves: 120 })
})

it('survives the trip to the account and back', () => {
  const progress = recordWin(recordGamePlayed(createInitialProgress(), 3), 3, 90, 101)
  expect(roundTrip(KLONDIKE_GAME_DATA, progress)).toEqual(progress)

  saveRun(playedRun(), 12)
  const saved = JSON.parse(window.localStorage.getItem(KLONDIKE_SAVE_STORAGE_KEY)!) as Record<string, unknown>
  expect(roundTrip(KLONDIKE_SAVE_DATA, saved)).toEqual(saved)
})

it('remembers the last options, starting from draw 1 with the guarantee on', () => {
  expect(loadOptions()).toEqual({ drawCount: 1, winnable: true })
  saveOptions({ drawCount: 3, winnable: false })
  expect(loadOptions()).toEqual({ drawCount: 3, winnable: false })
})
