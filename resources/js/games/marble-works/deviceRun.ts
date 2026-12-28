import { z } from 'zod'

import { placementProblem, remainingCount } from './board/grid'
import { LEVELS } from './levels/levels'
import type { PlacedPiece } from './levels/levelTypes'
import { PIECE_IDS, PIECES } from './pieces/pieceCatalog'

const run = z.object({
  id: z.int().positive(),
  placements: z.array(z.object({
    pieceId: z.enum(PIECE_IDS), col: z.int(), row: z.int(), variant: z.int().nonnegative(), flipped: z.boolean(),
  })).max(100),
})

export function restoreTrack(data: unknown, unlocked: number) {
  const parsed = run.safeParse(data)
  if (!parsed.success || parsed.data.id > unlocked) return null
  const level = LEVELS.find(({ id }) => id === parsed.data.id)
  if (!level) return null
  const placements: PlacedPiece[] = []
  for (const piece of parsed.data.placements) {
    const def = PIECES[piece.pieceId]
    if (!def.variants[piece.variant] || (piece.flipped && !def.flippable)
      || remainingCount(level, placements, piece.pieceId) <= 0 || placementProblem(level, placements, piece)) return null
    placements.push({ ...piece, uid: `p${placements.length + 1}` })
  }
  return { id: level.id, placements }
}
