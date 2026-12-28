import * as THREE from 'three'

import type { LevelDef } from '../levels/levelTypes'
import { blockWorldAabb } from '../levels/levelValidation'
import {
  CAMERA_DOLLY_DURATION_S,
  CAMERA_DOLLY_START_OFFSET,
  CAMERA_FAR,
  CAMERA_FOV_DEGREES,
  CAMERA_NEAR,
  CAMERA_POSITION,
  CAMERA_TARGET,
} from './sceneConstants'

export function easeOutCubic(t: number): number {
  const clamped = Math.min(1, Math.max(0, t))
  return 1 - ((1 - clamped) ** 3)
}

export function createCamera(aspect: number): THREE.PerspectiveCamera {
  const camera = new THREE.PerspectiveCamera(CAMERA_FOV_DEGREES, aspect, CAMERA_NEAR, CAMERA_FAR)
  camera.position.set(...CAMERA_POSITION)
  camera.lookAt(...CAMERA_TARGET)

  return camera
}

/**
 * Measure once in the settled camera's square view. Keep the framing fixed while
 * the camera moves in, the platforms turn and pieces fall away.
 */
export function levelFrame(level: LevelDef): THREE.Vector2 {
  const camera = createCamera(1)
  camera.updateMatrixWorld()
  const frame = new THREE.Vector2()
  const point = new THREE.Vector3()
  function include(x: number, y: number, z: number): void {
    point.set(x, y, z).project(camera)
    frame.x = Math.max(frame.x, Math.abs(point.x))
    frame.y = Math.max(frame.y, Math.abs(point.y))
  }

  for (const platform of level.platforms) {
    const { center: [x, z], topY, radius } = platform
    // Include the near corners so pieces left on the rim are still targetable.
    include(Math.abs(x) + radius, topY, z + radius)
    for (const block of platform.blocks) {
      const { minX, maxX, maxY, minZ, maxZ } = blockWorldAabb(platform, block)
      const outerX = Math.max(Math.abs(minX), Math.abs(maxX))
      include(outerX, maxY, maxZ)
      include(outerX, maxY, minZ)
      if (platform.rotation) {
        // A corner can swing closer to the camera than it is at spawn. Check
        // both extremes of its orbit for the highest point on screen.
        const reach = Math.hypot(Math.max(maxX - x, x - minX), Math.max(maxZ - z, z - minZ))
        include(x, maxY, z + reach)
        include(x, maxY, z - reach)
      }
    }
  }

  return frame
}

export function updateCameraAspect(camera: THREE.PerspectiveCamera, width: number, height: number, frame: THREE.Vector2): void {
  camera.aspect = width / Math.max(1, height)
  // The 36px HUD sits 12px below the canvas top. Keep 4px of breathing room
  // even in landscape, capping the reservation on very short viewports.
  const topMargin = THREE.MathUtils.clamp(52 / Math.max(1, height), 0.08, 0.25)
  camera.zoom = Math.min(1, 0.94 * camera.aspect / frame.x, (1 - 2 * topMargin) / frame.y)
  camera.updateProjectionMatrix()
}

/**
 * Position of the gentle ease-in dolly at `elapsed` seconds into a level. Starts further back/up
 * (CAMERA_POSITION + CAMERA_DOLLY_START_OFFSET) and settles exactly on CAMERA_POSITION once
 * `duration` has elapsed.
 */
export function cameraDollyPosition(
  elapsed: number,
  duration: number = CAMERA_DOLLY_DURATION_S,
): THREE.Vector3 {
  const progress = duration <= 0 ? 1 : easeOutCubic(elapsed / duration)
  const [px, py, pz] = CAMERA_POSITION
  const [ox, oy, oz] = CAMERA_DOLLY_START_OFFSET

  return new THREE.Vector3(
    (px + ox) + ((px - (px + ox)) * progress),
    (py + oy) + ((py - (py + oy)) * progress),
    (pz + oz) + ((pz - (pz + oz)) * progress),
  )
}

/**
 * Projects a world position to CSS pixel coordinates within a `width` x `height` canvas. Returns
 * null when the point is behind the camera (so callers can hide the hint instead of drawing it
 * off in the wrong direction).
 */
const PROJECT_SCRATCH = new THREE.Vector3()

export function projectToScreen(
  camera: THREE.Camera,
  worldPosition: THREE.Vector3,
  width: number,
  height: number,
): { x: number, y: number } | null {
  const projected = PROJECT_SCRATCH.copy(worldPosition).project(camera)
  if (projected.z > 1) {
    return null
  }

  return {
    x: ((projected.x + 1) / 2) * width,
    y: ((1 - projected.y) / 2) * height,
  }
}
