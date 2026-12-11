import type { Direction } from '../engine/types'
import { rotateIntent } from '../input/orientation'
import { isTapOnPlayer, PLAYER_TAP_HALF_TILES, type RotorGeometry, tapToWorld } from '../input/tapTarget'
import { type CameraView, fitCameraView, followCameraView, tileCenterWorld } from '../scene/cameraRig'

const SCREEN_OFFSETS: Readonly<Record<Direction, { dx: number, dy: number }>> = {
  up: { dx: 0, dy: -1 },
  right: { dx: 1, dy: 0 },
  down: { dx: 0, dy: 1 },
  left: { dx: -1, dy: 0 },
}

const BOARD_STEP: Readonly<Record<Direction, { x: number, y: number }>> = {
  up: { x: 0, y: -1 },
  right: { x: 1, y: 0 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
}

/** Screen point of a world point, by the forward transform the rotor and camera apply. */
function screenOf(world: { x: number, y: number }, geometry: RotorGeometry, view: CameraView): { x: number, y: number } {
  const localX = ((world.x - view.centerX) / (2 * view.halfWidth)) * geometry.width
  const localY = (-(world.y - view.centerY) / (2 * view.halfHeight)) * geometry.height
  const turns = ((geometry.quarterTurns % 4) + 4) % 4
  const [dx, dy] = turns === 1 ? [-localY, localX] : turns === 2 ? [-localX, -localY] : turns === 3 ? [localY, -localX] : [localX, localY]

  return { x: geometry.centerX + dx, y: geometry.centerY + dy }
}

describe('tapToWorld', () => {
  const geometry: RotorGeometry = { centerX: 200, centerY: 300, width: 390, height: 390, quarterTurns: 0 }
  const view = fitCameraView(geometry, 13, 13)

  it('maps the rotor centre to the camera centre', () => {
    expect(tapToWorld(200, 300, geometry, view)).toEqual({ x: view.centerX, y: view.centerY })
  })

  it('maps the top-left corner of an upright fit board to world (0, 0)', () => {
    const world = tapToWorld(200 - 195, 300 - 195, geometry, view)
    expect(world?.x).toBeCloseTo(0)
    expect(world?.y).toBeCloseTo(0)
  })

  it('round-trips the forward transform at every rotation', () => {
    for (const quarterTurns of [0, 1, 2, 3]) {
      const rotated = { ...geometry, width: 300, height: 520, quarterTurns }
      const fitted = fitCameraView(rotated, 9, 17)
      const point = { x: 3.25, y: -11.5 }
      const screen = screenOf(point, rotated, fitted)
      const world = tapToWorld(screen.x, screen.y, rotated, fitted)
      expect(world?.x).toBeCloseTo(point.x)
      expect(world?.y).toBeCloseTo(point.y)
    }
  })

  it('agrees with rotateIntent: a tap one screen-direction away lands on the board neighbour rotateIntent names', () => {
    for (const quarterTurns of [0, 1, 2, 3]) {
      const rotated: RotorGeometry = { centerX: 0, centerY: 0, width: 400, height: 400, quarterTurns }
      const fitted = fitCameraView(rotated, 9, 9)
      const pxPerTile = 400 / 9
      const player = { x: 4, y: 4 }
      const centre = screenOf(tileCenterWorld(player.x, player.y), rotated, fitted)
      for (const screenDir of ['up', 'right', 'down', 'left'] as const) {
        const offset = SCREEN_OFFSETS[screenDir]
        const world = tapToWorld(centre.x + offset.dx * pxPerTile, centre.y + offset.dy * pxPerTile, rotated, fitted)!
        const boardDir = rotateIntent(screenDir, quarterTurns) as Direction
        const expected = tileCenterWorld(player.x + BOARD_STEP[boardDir].x, player.y + BOARD_STEP[boardDir].y)
        expect(world.x).toBeCloseTo(expected.x)
        expect(world.y).toBeCloseTo(expected.y)
      }
    }
  })

  it('returns null before the rotor is measured', () => {
    expect(tapToWorld(0, 0, { ...geometry, width: 0 }, view)).toBeNull()
    expect(tapToWorld(0, 0, geometry, { ...view, halfWidth: 0 })).toBeNull()
  })
})

describe('isTapOnPlayer', () => {
  it('hits the chick in a corner of a fit board, where the old centre-half zone missed it', () => {
    const geometry: RotorGeometry = { centerX: 195, centerY: 195, width: 390, height: 390, quarterTurns: 0 }
    const view = fitCameraView(geometry, 13, 13)
    const player = { x: 1, y: 1 }
    const at = screenOf(tileCenterWorld(1, 1), geometry, view)

    expect(isTapOnPlayer(at.x, at.y, geometry, view, player)).toBe(true)
    // The board centre is no longer a wait when the chick is elsewhere.
    expect(isTapOnPlayer(195, 195, geometry, view, player)).toBe(false)
  })

  it('accepts within PLAYER_TAP_HALF_TILES of the tile centre and rejects past it', () => {
    const geometry: RotorGeometry = { centerX: 0, centerY: 0, width: 600, height: 600, quarterTurns: 0 }
    const view = fitCameraView(geometry, 10, 10)
    const pxPerTile = 60
    const player = { x: 4, y: 6 }
    const at = screenOf(tileCenterWorld(4, 6), geometry, view)

    expect(isTapOnPlayer(at.x + (PLAYER_TAP_HALF_TILES - 0.05) * pxPerTile, at.y, geometry, view, player)).toBe(true)
    expect(isTapOnPlayer(at.x + (PLAYER_TAP_HALF_TILES + 0.05) * pxPerTile, at.y, geometry, view, player)).toBe(false)
    expect(isTapOnPlayer(at.x, at.y - (PLAYER_TAP_HALF_TILES + 0.05) * pxPerTile, geometry, view, player)).toBe(false)
  })

  it('keeps a 48 px target on small tiles', () => {
    const geometry: RotorGeometry = { centerX: 0, centerY: 0, width: 280, height: 280, quarterTurns: 0 }
    const view = fitCameraView(geometry, 10, 10)
    const player = { x: 5, y: 5 }
    const at = screenOf(tileCenterWorld(5, 5), geometry, view)

    // 28 px tiles: 0.75 tiles is 21 px, so the 24 px floor decides.
    expect(isTapOnPlayer(at.x + 23, at.y, geometry, view, player)).toBe(true)
    expect(isTapOnPlayer(at.x + 25, at.y, geometry, view, player)).toBe(false)
  })

  it('follows the chick on a rotated follow-camera board', () => {
    const geometry: RotorGeometry = { centerX: 100, centerY: 400, width: 700, height: 360, quarterTurns: 1 }
    const player = { x: 22, y: 3 }
    const view = followCameraView(geometry, 31, 31, tileCenterWorld(player.x, player.y))
    const at = screenOf(tileCenterWorld(player.x, player.y), geometry, view)

    expect(isTapOnPlayer(at.x, at.y, geometry, view, player)).toBe(true)
    expect(isTapOnPlayer(geometry.centerX, geometry.centerY, geometry, view, { x: 2, y: 28 })).toBe(false)
  })

  it('is undecided (null) without a drawn frame', () => {
    const geometry: RotorGeometry = { centerX: 0, centerY: 0, width: 0, height: 0, quarterTurns: 0 }
    expect(isTapOnPlayer(0, 0, geometry, { centerX: 0, centerY: 0, halfWidth: 1, halfHeight: 1 }, { x: 0, y: 0 })).toBeNull()
  })
})
