import type { CameraView, Vec2 } from '../scene/cameraRig'
import { tileCenterWorld } from '../scene/cameraRig'

/**
 * Pure hit test for "tap the chick to wait" — no DOM, no three.js. The scene
 * publishes the camera view it last drew; the UI supplies where the board rotor
 * sits on screen. A tap is projected back through the rotor's CSS rotation and
 * the orthographic camera into board space and compared with the player's tile.
 *
 * Before this, a tap anywhere in the centre half of the board counted as a wait.
 * That matched the follow camera, which keeps the chick near the centre, but in
 * fit mode (most levels on a phone) the chick is often nowhere near it.
 */

/** A tap counts within this many tiles of the player's tile centre, on each axis. */
export const PLAYER_TAP_HALF_TILES = 0.75

/** ...but never less than this many CSS px, so a 28 px tile still has a 48 px target. */
export const PLAYER_TAP_MIN_HALF_PX = 24

export interface RotorGeometry {
  /** Screen-space centre of the rotor (its bounding box centre; rotation keeps it fixed). */
  readonly centerX: number
  readonly centerY: number
  /** The rotor's own layout size, before its CSS rotation (offsetWidth / offsetHeight). */
  readonly width: number
  readonly height: number
  /** Clockwise quarter turns the rotor is rendered with. */
  readonly quarterTurns: number
}

function usable(geometry: RotorGeometry, view: CameraView): boolean {
  return geometry.width > 0 && geometry.height > 0 && view.halfWidth > 0 && view.halfHeight > 0
}

/**
 * Undoes a clockwise CSS rotation of `quarterTurns` (screen y grows downward):
 * a clockwise quarter turn renders local `right` at screen `down`, so screen
 * `down` maps back to local `right`. Matches `rotateIntent`'s convention.
 */
function unrotate(dx: number, dy: number, quarterTurns: number): Vec2 {
  switch (((Math.trunc(quarterTurns) % 4) + 4) % 4) {
    case 1:
      return { x: dy, y: -dx }
    case 2:
      return { x: -dx, y: -dy }
    case 3:
      return { x: -dy, y: dx }
    default:
      return { x: dx, y: dy }
  }
}

/** World-space point under a screen tap, or null when the geometry is not measured yet. */
export function tapToWorld(clientX: number, clientY: number, geometry: RotorGeometry, view: CameraView): Vec2 | null {
  if (!usable(geometry, view)) {
    return null
  }

  const local = unrotate(clientX - geometry.centerX, clientY - geometry.centerY, geometry.quarterTurns)
  // `local` is relative to the rotor's centre, which is the camera's centre.
  return {
    x: view.centerX + (local.x / geometry.width) * 2 * view.halfWidth,
    y: view.centerY - (local.y / geometry.height) * 2 * view.halfHeight,
  }
}

/**
 * True when the tap lands on the player's tile, give or take
 * `PLAYER_TAP_HALF_TILES` (and at least `PLAYER_TAP_MIN_HALF_PX`). Null when it
 * cannot be decided yet (no frame drawn, unmeasured rotor): the caller falls back.
 */
export function isTapOnPlayer(
  clientX: number,
  clientY: number,
  geometry: RotorGeometry,
  view: CameraView,
  player: { readonly x: number, readonly y: number },
): boolean | null {
  const world = tapToWorld(clientX, clientY, geometry, view)
  if (world === null) {
    return null
  }

  const pxPerTile = geometry.width / (2 * view.halfWidth)
  const halfTiles = Math.max(PLAYER_TAP_HALF_TILES, PLAYER_TAP_MIN_HALF_PX / pxPerTile)
  const center = tileCenterWorld(player.x, player.y)

  return Math.abs(world.x - center.x) <= halfTiles && Math.abs(world.y - center.y) <= halfTiles
}
