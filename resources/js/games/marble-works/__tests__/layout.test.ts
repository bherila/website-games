import { BOARD_MARGIN_CELLS, type BoardLayout, computeBoardLayout, HINT_HEIGHT, HUD_GAP, type HudArea, measureHudArea, MESSAGE_HEIGHT, NO_HUD, orthoFrustum, placeMessage, screenToWorld, worldToScreen } from '../board/layout'
import { LEVELS } from '../levels/levels'

const BOARD = { cols: 6, rows: 8 }

describe('board layout', () => {
  it('contain-fits the board plus its frame margin and centres it', () => {
    const layout = computeBoardLayout(BOARD, 400, 600)
    const cellSize = Math.min(400 / (6 + (BOARD_MARGIN_CELLS * 2)), 600 / (8 + (BOARD_MARGIN_CELLS * 2)))

    expect(layout.cellSize).toBeCloseTo(cellSize)
    expect(layout.left).toBeCloseTo((400 - (6 * cellSize)) / 2)
    expect(layout.top).toBeCloseTo((600 - (8 * cellSize)) / 2)
  })

  it('round-trips screen and world coordinates', () => {
    const layout = computeBoardLayout(BOARD, 375, 500)
    const [x, y] = screenToWorld(BOARD, layout, 200, 300)
    const [sx, sy] = worldToScreen(BOARD, layout, x, y)

    expect(sx).toBeCloseTo(200)
    expect(sy).toBeCloseTo(300)
    expect(screenToWorld(BOARD, layout, layout.left, layout.top)).toEqual([0, 8])
  })

  it('builds a camera-relative orthographic frustum matching the pixel layout', () => {
    const layout = computeBoardLayout(BOARD, 300, 800)
    const frustum = orthoFrustum(BOARD, layout)

    expect((frustum.right - frustum.left) * layout.cellSize).toBeCloseTo(300)
    expect((frustum.top - frustum.bottom) * layout.cellSize).toBeCloseTo(800)
    // Camera-relative: the camera itself sits over the board centre.
    expect(frustum.left + frustum.right).toBeCloseTo(0)
  })
})

describe('board layout around the HUD', () => {
  // An iPhone with a Dynamic Island, in the installed app: a 59 px inset, then the pills.
  const PHONE_HUD: HudArea = { insetTop: 59, insetRight: 0, bottom: 120, leftPillEnd: 154, rightPillStart: 227 }
  const TALL = { cols: 9, rows: 10 }
  const frame = (board: typeof BOARD, layout: BoardLayout): { left: number; right: number; top: number; bottom: number } => {
    const margin = BOARD_MARGIN_CELLS * layout.cellSize

    return {
      left: layout.left - margin,
      right: layout.left + (board.cols * layout.cellSize) + margin,
      top: layout.top - margin,
      bottom: layout.top + (board.rows * layout.cellSize) + margin,
    }
  }

  it('centres the board in the safe area when it already clears the pills', () => {
    const board = { cols: 9, rows: 7 }
    const layout = computeBoardLayout(board, 393, 640, PHONE_HUD)
    const { top, bottom } = frame(board, layout)

    expect(top).toBeGreaterThanOrEqual(PHONE_HUD.bottom)
    expect(top - PHONE_HUD.insetTop).toBeCloseTo(640 - bottom)
  })

  it('fits a tall board below the pills instead of under them', () => {
    const { top, bottom } = frame(TALL, computeBoardLayout(TALL, 393, 560, PHONE_HUD))

    expect(top).toBeGreaterThanOrEqual(PHONE_HUD.bottom + HUD_GAP - 0.001)
    expect(bottom).toBeLessThanOrEqual(560.001)
  })

  it.each([
    ['the installed app', 393, 645, PHONE_HUD],
    ['Safari with its toolbars showing', 393, 478, { insetTop: 0, insetRight: 0, bottom: 61, leftPillEnd: 154, rightPillStart: 227 }],
    ['landscape', 684, 288, { insetTop: 0, insetRight: 59, bottom: 61, leftPillEnd: 154, rightPillStart: 459 }],
  ])('keeps every level clear of the pills in %s', (_, width, height, hud) => {
    for (const level of LEVELS) {
      const { left, right, top, bottom } = frame(level, computeBoardLayout(level, width, height, hud))

      expect(top >= hud.bottom || (left >= hud.leftPillEnd && right <= hud.rightPillStart)).toBe(true)
      expect(top).toBeGreaterThanOrEqual(hud.insetTop - 0.001)
      expect(left).toBeGreaterThanOrEqual(-0.001)
      expect(right).toBeLessThanOrEqual(width - hud.insetRight + 0.001)
      expect(bottom).toBeLessThanOrEqual(height + 0.001)
    }
  })

  it('keeps the full height in landscape, where the board fits between the pills', () => {
    const hud: HudArea = { insetTop: 0, insetRight: 59, bottom: 61, leftPillEnd: 154, rightPillStart: 459 }
    const layout = computeBoardLayout(TALL, 684, 288, hud)
    const { left, right, top } = frame(TALL, layout)

    expect(top).toBeCloseTo(0)
    expect(left).toBeGreaterThanOrEqual(hud.leftPillEnd)
    expect(right).toBeLessThanOrEqual(hud.rightPillStart)
  })

  it('draws an off-centre board where the pointer maths puts it', () => {
    const layout = computeBoardLayout(TALL, 393, 560, PHONE_HUD)
    const frustum = orthoFrustum(TALL, layout)
    const [, y] = worldToScreen(TALL, layout, 0, TALL.rows / 2)

    // The camera's own axis (frustum 0) projects to the board centre.
    expect(frustum.top * layout.cellSize).toBeCloseTo(y)
    expect((frustum.top - frustum.bottom) * layout.cellSize).toBeCloseTo(560)
  })

  it('reads the insets from where the pills landed', () => {
    const edges = (left: number, top: number, right: number, bottom: number): Parameters<typeof measureHudArea>[0] => ({ left, top, right, bottom, width: right - left })

    expect(measureHudArea(edges(168, 0, 852, 288), edges(176, 8, 322, 61), edges(627, 8, 785, 44)))
      .toEqual({ insetTop: 0, insetRight: 59, bottom: 61, leftPillEnd: 154, rightPillStart: 459 })
    expect(measureHudArea(edges(0, 0, 393, 640), edges(0, 0, 0, 0), edges(0, 0, 0, 0))).toEqual(NO_HUD)
  })
})

describe('message placement', () => {
  const HUD: HudArea = { insetTop: 0, insetRight: 0, bottom: 61, leftPillEnd: 154, rightPillStart: 227 }
  // Phones upright (installed app, Safari with its bars) and on their side, and a laptop.
  const AREAS: [number, number, HudArea][] = [
    [393, 645, { ...HUD, insetTop: 59, bottom: 120 }],
    [393, 478, HUD],
    [644, 288, { ...HUD, rightPillStart: 400, insetRight: 59 }],
    [1150, 704, { ...HUD, rightPillStart: 1000 }],
  ]

  it.each([MESSAGE_HEIGHT, HINT_HEIGHT])('never covers the bottom rows of any level with a message %i px tall', (messageHeight) => {
    for (const level of LEVELS) {
      for (const [width, height, hud] of AREAS) {
        const layout = computeBoardLayout(level, width, height, hud)
        const place = placeMessage(level, layout, messageHeight)
        const boardBottom = layout.top + (level.rows * layout.cellSize)
        if (place.side === 'below') {
          expect(height - (place.bottom ?? 0) - messageHeight).toBeGreaterThanOrEqual(boardBottom)
        } else if (place.side === 'beside') {
          expect(width - place.right).toBeLessThanOrEqual(layout.left)
        } else {
          expect((place.top ?? 0) + messageHeight).toBeLessThanOrEqual(boardBottom - (layout.cellSize * 3))
        }
      }
    }
  })

  it('uses the space under a short board, beside a sideways one, and over the pills otherwise', () => {
    const side = (board: { cols: number; rows: number }, [width, height, hud]: [number, number, HudArea]) => placeMessage(board, computeBoardLayout(board, width, height, hud)).side

    expect(side({ cols: 9, rows: 10 }, AREAS[0]!)).toBe('below')
    expect(side({ cols: 9, rows: 10 }, AREAS[1]!)).toBe('above')
    expect(side({ cols: 9, rows: 10 }, AREAS[2]!)).toBe('beside')
  })
})
