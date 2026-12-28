import { z } from 'zod'

import { createPuzzle, hasWon, type PuzzleState, removeScrew, turnDial } from './engine'
import { LEVELS } from './level'

const run = z.object({ id: z.int().positive(), moves: z.array(z.tuple([z.string(), z.literal([0, 1, -1])])).max(1000) })
export type Action = [string, 0 | 1 | -1]

/** Rebuild the undo stack under the current rules. No saved geometry is trusted. */
export function restorePlates(data: unknown, unlocked: number) {
  const parsed = run.safeParse(data)
  if (!parsed.success) return null
  const { id, moves } = parsed.data
  if (id > unlocked || !LEVELS.some((level) => level.id === id)) return null
  const history: PuzzleState[] = []
  let puzzle = createPuzzle(id)
  for (const [part, step] of moves) {
    const next = step === 0 ? removeScrew(puzzle, part) : turnDial(puzzle, part, step)
    if (next === puzzle || hasWon(next)) return null
    history.push(puzzle)
    puzzle = next
  }
  return { id, moves, history, puzzle }
}
