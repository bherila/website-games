import type { BoardSize } from './grid'

/** Empty margin around the board, in cells (room for the wooden frame). */
export const BOARD_MARGIN_CELLS = 0.45

/** CSS-pixel placement of the board inside the canvas container. */
export interface BoardLayout {
  /** Container size. */
  width: number
  height: number
  /** Size of one cell in CSS px. */
  cellSize: number
  /** Top-left corner of cell (0, 0) in container CSS px. */
  left: number
  top: number
  /** The HUD this layout was fitted around. */
  hud: HudArea
}

/**
 * What the board must stay clear of, in container CSS px. The canvas runs to the screen edge,
 * under a phone's status bar and cutout, so the insets are part of the container.
 */
export interface HudArea {
  /** Safe-area insets inside the container. */
  insetTop: number
  insetRight: number
  /** Bottom edge of the taller HUD pill. */
  bottom: number
  /** Right edge of the left pill, and left edge of the right one. */
  leftPillEnd: number
  rightPillStart: number
}

export const NO_HUD: HudArea = { insetTop: 0, insetRight: 0, bottom: 0, leftPillEnd: 0, rightPillStart: 0 }

/** Gap the HUD pills keep from the safe area's edges (Tailwind's `2`), and the board from them. */
export const HUD_GAP = 8

type Edges = Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom' | 'width'>

/** Reads the HUD area from where the browser put the pills, which already avoid the safe area. */
export function measureHudArea(container: Edges, leftPill: Edges, rightPill: Edges): HudArea {
  if (leftPill.width === 0 || rightPill.width === 0) {
    return NO_HUD
  }

  return {
    insetTop: Math.max(0, leftPill.top - container.top - HUD_GAP),
    insetRight: Math.max(0, container.right - rightPill.right - HUD_GAP),
    bottom: Math.max(leftPill.bottom, rightPill.bottom) - container.top,
    leftPillEnd: leftPill.right - container.left,
    rightPillStart: rightPill.left - container.left,
  }
}

/**
 * Contain-fits the board (plus its frame margin) in the container's safe area, centred. When
 * the frame would then run under a HUD pill, the board is fitted below the HUD instead.
 */
export function computeBoardLayout(board: BoardSize, width: number, height: number, hud: HudArea = NO_HUD): BoardLayout {
  const safeWidth = width - hud.insetRight
  const fitBelow = (y: number): BoardLayout => {
    const cellSize = Math.max(1, Math.min(
      safeWidth / (board.cols + (BOARD_MARGIN_CELLS * 2)),
      (height - y) / (board.rows + (BOARD_MARGIN_CELLS * 2)),
    ))

    return {
      width,
      height,
      cellSize,
      left: (safeWidth - (board.cols * cellSize)) / 2,
      top: y + ((height - y - (board.rows * cellSize)) / 2),
      hud,
    }
  }
  const layout = fitBelow(hud.insetTop)
  const margin = BOARD_MARGIN_CELLS * layout.cellSize
  const belowPills = layout.top - margin >= hud.bottom
  const betweenPills = layout.left - margin >= hud.leftPillEnd && layout.left + (board.cols * layout.cellSize) + margin <= hud.rightPillStart

  return belowPills || betweenPills ? layout : fitBelow(hud.bottom + HUD_GAP)
}

/** Container px → world units (+y up, board spans x∈[0, cols], y∈[0, rows]). */
export function screenToWorld(board: BoardSize, layout: BoardLayout, x: number, y: number): [number, number] {
  return [(x - layout.left) / layout.cellSize, board.rows - ((y - layout.top) / layout.cellSize)]
}

/** World → container px. */
export function worldToScreen(board: BoardSize, layout: BoardLayout, x: number, y: number): [number, number] {
  return [layout.left + (x * layout.cellSize), layout.top + ((board.rows - y) * layout.cellSize)]
}

/**
 * Orthographic frustum matching `computeBoardLayout`. Bounds are relative to the camera,
 * which sits over the board centre (cols / 2, rows / 2). They are uneven when the HUD or a
 * safe-area inset pushes the board off the container's centre.
 */
export function orthoFrustum(board: BoardSize, layout: BoardLayout): { left: number; right: number; top: number; bottom: number } {
  const [left, top] = screenToWorld(board, layout, 0, 0)
  const [right, bottom] = screenToWorld(board, layout, layout.width, layout.height)

  return { left: left - (board.cols / 2), right: right - (board.cols / 2), top: top - (board.rows / 2), bottom: bottom - (board.rows / 2) }
}

/** Height of a two-line message, and of the hint with its buttons. */
export const MESSAGE_HEIGHT = 64
export const HINT_HEIGHT = 112
const MESSAGE_MIN_WIDTH = 150
/** Width the hint button and its gap take in the top right corner. */
const HINT_BUTTON_ROOM = 52

/** Insets for a message box, in container CSS px. */
export interface MessagePlace {
  side: 'below' | 'beside' | 'above'
  left: number
  right: number
  top?: number
  bottom?: number
}

/**
 * Where a hint or failure message can go without covering the board: below it, else beside it
 * under the level pill (a phone on its side), else over the HUD pills. The baskets are on the
 * bottom rows, so a message never sits on those.
 */
export function placeMessage(board: BoardSize, layout: BoardLayout, messageHeight = MESSAGE_HEIGHT): MessagePlace {
  const { cellSize, height, hud, left, top, width } = layout
  if (height - top - (board.rows * cellSize) >= messageHeight + (HUD_GAP * 2)) {
    return { side: 'below', left: 12, right: 12 + hud.insetRight, bottom: HUD_GAP }
  }
  const boardStart = left - (BOARD_MARGIN_CELLS * cellSize) - HUD_GAP
  if (boardStart - HUD_GAP >= MESSAGE_MIN_WIDTH) {
    return { side: 'beside', left: HUD_GAP, right: width - boardStart, top: hud.bottom + HUD_GAP }
  }

  return { side: 'above', left: HUD_GAP, right: hud.insetRight + HINT_BUTTON_ROOM, top: hud.insetTop + HUD_GAP }
}
