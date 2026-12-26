import { OrthographicCamera } from 'three'

import { COLS, ROWS } from '../gameTypes'
import { CAMERA_TILT, frameBoard } from '../scene/boardCamera'
import { pinchCamera } from '../scene/pinch'

describe('frameBoard', () => {
  it.each([[375, 520], [390, 700], [820, 900], [1180, 620], [844, 240], [1703, 800]])('fits the whole %ix%i board on screen', (width, height) => {
    const frame = frameBoard(width, height)
    const across = frame.sideways ? ROWS : COLS
    const deep = (frame.sideways ? COLS : ROWS) * Math.cos(CAMERA_TILT)
    expect(across / frame.unitsPerPixel).toBeLessThanOrEqual(width)
    expect(deep / frame.unitsPerPixel).toBeLessThanOrEqual(height)
  })

  it('turns the long side across a wide screen and keeps cells comfortably tappable', () => {
    expect(frameBoard(375, 520).sideways).toBe(false)
    const landscape = frameBoard(1180, 620)
    expect(landscape.sideways).toBe(true)
    expect(1 / landscape.unitsPerPixel).toBeGreaterThan(44)
    expect(1 / frameBoard(375, 520).unitsPerPixel).toBeGreaterThan(25)
  })
})

it('pinches around the midpoint, pans within the board and resets at full view', () => {
  const camera = new OrthographicCamera()
  const pinch = pinchCamera(camera, 400, 600, { x: 100, y: 300 }, { x: 300, y: 300 })
  pinch({ x: 0, y: 300 }, { x: 400, y: 300 })
  expect(camera.view).toMatchObject({ width: 200, height: 300, offsetX: 100, offsetY: 150 })
  pinch({ x: 0, y: 500 }, { x: 400, y: 500 })
  expect(camera.view?.offsetY).toBe(50)
  pinch({ x: 0, y: 0 }, { x: 1, y: 0 })
  expect(camera.view).toMatchObject({ width: 400, height: 600, offsetX: 0, offsetY: 0 })
})
