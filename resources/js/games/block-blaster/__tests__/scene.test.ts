import * as THREE from 'three'

import { LEVELS } from '../levels/levels'
import { blockWorldAabb } from '../levels/levelValidation'
import { cameraDollyPosition, createCamera, easeOutCubic, levelFrame, projectToScreen, updateCameraAspect } from '../scene/cameraRig'
import { CAMERA_DOLLY_DURATION_S, CAMERA_DOLLY_START_OFFSET, CAMERA_POSITION } from '../scene/sceneConstants'

describe('easeOutCubic', () => {
  it('starts at 0 and ends at 1, clamped outside [0,1]', () => {
    expect(easeOutCubic(0)).toBeCloseTo(0)
    expect(easeOutCubic(1)).toBeCloseTo(1)
    expect(easeOutCubic(-1)).toBeCloseTo(0)
    expect(easeOutCubic(2)).toBeCloseTo(1)
  })

  it('is monotonically increasing across the domain', () => {
    let previous = -Infinity
    for (let t = 0; t <= 1; t += 0.05) {
      const value = easeOutCubic(t)
      expect(value).toBeGreaterThanOrEqual(previous)
      previous = value
    }
  })
})

describe('cameraDollyPosition', () => {
  it('starts at CAMERA_POSITION + CAMERA_DOLLY_START_OFFSET at elapsed=0', () => {
    const position = cameraDollyPosition(0)
    expect(position.x).toBeCloseTo(CAMERA_POSITION[0] + CAMERA_DOLLY_START_OFFSET[0])
    expect(position.y).toBeCloseTo(CAMERA_POSITION[1] + CAMERA_DOLLY_START_OFFSET[1])
    expect(position.z).toBeCloseTo(CAMERA_POSITION[2] + CAMERA_DOLLY_START_OFFSET[2])
  })

  it('settles exactly on CAMERA_POSITION once the duration has elapsed', () => {
    const position = cameraDollyPosition(CAMERA_DOLLY_DURATION_S)
    expect(position.x).toBeCloseTo(CAMERA_POSITION[0])
    expect(position.y).toBeCloseTo(CAMERA_POSITION[1])
    expect(position.z).toBeCloseTo(CAMERA_POSITION[2])
  })

  it('stays pinned to CAMERA_POSITION well past the duration (no overshoot)', () => {
    const position = cameraDollyPosition(CAMERA_DOLLY_DURATION_S * 5)
    expect(position.y).toBeCloseTo(CAMERA_POSITION[1])
  })

  it('monotonically approaches CAMERA_POSITION as elapsed increases', () => {
    const distanceAt = (elapsed: number): number => cameraDollyPosition(elapsed).distanceTo(new THREE.Vector3(...CAMERA_POSITION))
    const samples = [0, 0.1, 0.2, 0.3, 0.4, CAMERA_DOLLY_DURATION_S]
    let previousDistance = Infinity
    for (const elapsed of samples) {
      const distance = distanceAt(elapsed)
      expect(distance).toBeLessThanOrEqual(previousDistance + 1e-9)
      previousDistance = distance
    }
  })
})

describe('createCamera / updateCameraAspect', () => {
  it('creates a camera positioned at CAMERA_POSITION looking toward the platform', () => {
    const camera = createCamera(0.75)
    expect(camera.position.x).toBeCloseTo(CAMERA_POSITION[0])
    expect(camera.position.y).toBeCloseTo(CAMERA_POSITION[1])
    expect(camera.position.z).toBeCloseTo(CAMERA_POSITION[2])
    expect(camera.aspect).toBeCloseTo(0.75)
  })

  it('updates aspect from width/height', () => {
    const camera = createCamera(1)
    updateCameraAspect(camera, 400, 800, new THREE.Vector2(0.2, 0.2))
    expect(camera.aspect).toBeCloseTo(0.5)
    expect(camera.zoom).toBe(1)
  })

  it.each([[375, 608], [281, 375]] as const)('keeps the courtyard crown below the HUD at a 45° swing at %d×%d', (width, height) => {
    const level = LEVELS[29]!
    const camera = createCamera(1)
    camera.updateMatrixWorld()
    updateCameraAspect(camera, width, height, levelFrame(level))
    const platform = level.platforms[0]!
    const axis = new THREE.Vector3(0, 1, 0)
    for (const block of platform.blocks) {
      const box = blockWorldAabb(platform, block)
      // The corner nearest the camera at 45° sits behind the center HUD if
      // we only reserve a percentage of the screen or only frame the spawn.
      const corner = new THREE.Vector3(box.maxX, box.maxY, box.maxZ)
      corner.applyAxisAngle(axis, -Math.PI / 4).project(camera)
      expect((1 - corner.y) * height / 2).toBeGreaterThan(48)
    }
  })

  it.each(LEVELS)('keeps level $id in view on narrow phones and after resizing', (level) => {
    const camera = createCamera(1)
    const frame = levelFrame(level)
    camera.updateMatrixWorld()
    for (const [width, height] of [[375, 812], [600, 800]] as const) {
      updateCameraAspect(camera, width, height, frame)
      for (const platform of level.platforms) {
        for (const block of platform.blocks) {
          const box = blockWorldAabb(platform, block)
          for (const x of [box.minX, box.maxX]) {
            for (const z of [box.minZ, box.maxZ]) {
              const corner = new THREE.Vector3(x, box.maxY, z).project(camera)
              expect(Math.abs(corner.x)).toBeLessThan(0.95)
              expect(corner.y).toBeLessThan(0.85)
            }
          }
        }
      }
    }
  })
})

describe('projectToScreen', () => {
  it('projects a point directly ahead of the camera near the center of the canvas', () => {
    const camera = new THREE.PerspectiveCamera(50, 3 / 4, 0.1, 100)
    camera.position.set(0, 4.5, 10.5)
    camera.lookAt(0, 2, 0)
    camera.updateMatrixWorld()

    const screen = projectToScreen(camera, new THREE.Vector3(0, 2, 0), 300, 400)
    expect(screen).not.toBeNull()
    expect(screen?.x).toBeCloseTo(150, 0)
    expect(screen?.y).toBeCloseTo(200, 0)
  })

  it('places a point to the right of center on the right half of the canvas', () => {
    const camera = new THREE.PerspectiveCamera(50, 3 / 4, 0.1, 100)
    camera.position.set(0, 4.5, 10.5)
    camera.lookAt(0, 2, 0)
    camera.updateMatrixWorld()

    const screen = projectToScreen(camera, new THREE.Vector3(2, 2, 0), 300, 400)
    expect(screen).not.toBeNull()
    expect(screen?.x).toBeGreaterThan(150)
  })

  it('returns null for a point behind the camera', () => {
    const camera = new THREE.PerspectiveCamera(50, 3 / 4, 0.1, 100)
    camera.position.set(0, 4.5, 10.5)
    camera.lookAt(0, 2, 0)
    camera.updateMatrixWorld()

    const screen = projectToScreen(camera, new THREE.Vector3(0, 4.5, 20), 300, 400)
    expect(screen).toBeNull()
  })
})
