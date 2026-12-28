import { MARBLE_KIND_ORDER, type MarbleKind } from '../physics/marbles'
import { FAMILY_ORDER, type PieceId, PIECES } from '../pieces/pieceCatalog'
import { LEVELS } from './levels'
import type { LevelDef, PiecePlacement } from './levelTypes'

/** The tray's piece types, in the order the tray shows them. */
export function trayPieces(level: LevelDef): PieceId[] {
  return (Object.keys(level.inventory) as PieceId[])
    .filter((pieceId) => (level.inventory[pieceId] ?? 0) > 0)
    .sort((a, b) => FAMILY_ORDER.indexOf(PIECES[a].family) - FAMILY_ORDER.indexOf(PIECES[b].family))
}

/** How many of each kind of marble the level drops, in a fixed order. */
export function marbleCounts(level: LevelDef): { kind: MarbleKind; count: number }[] {
  const marbles = level.droppers.flatMap((dropper) => dropper.marbles)

  return MARBLE_KIND_ORDER
    .map((kind) => ({ kind, count: marbles.filter((marble) => marble === kind).length }))
    .filter(({ count }) => count > 0)
}

/** Pieces in the tray, and marbles, that no earlier level had. */
export function introductions(level: LevelDef, levels: readonly LevelDef[] = LEVELS): { pieces: ReadonlySet<PieceId>; marbles: ReadonlySet<MarbleKind> } {
  const earlier = levels.filter(({ id }) => id < level.id)
  const seenPieces = new Set(earlier.flatMap(trayPieces))
  const seenMarbles = new Set(earlier.flatMap((other) => marbleCounts(other).map(({ kind }) => kind)))

  return {
    pieces: new Set(trayPieces(level).filter((pieceId) => !seenPieces.has(pieceId))),
    marbles: new Set(marbleCounts(level).map(({ kind }) => kind).filter((kind) => !seenMarbles.has(kind))),
  }
}

/** The first piece of the reference solution (or only `among` one of them) that the build does not have yet. */
export function nextSolutionPiece(level: LevelDef, placements: readonly PiecePlacement[], among?: PiecePlacement): PiecePlacement | null {
  return (among ? [among] : level.solution).find((piece) => !placements.some((placed) => placed.pieceId === piece.pieceId
    && placed.col === piece.col && placed.row === piece.row && placed.variant === piece.variant && placed.flipped === piece.flipped)) ?? null
}
