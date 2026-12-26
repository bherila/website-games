import type { OrthographicCamera } from 'three'

interface Point { x: number; y: number }

/** Coordinates are CSS pixels relative to the canvas. Move the orthographic
 * window so the point between the fingers stays under their midpoint. */
export function pinchCamera(camera: OrthographicCamera, width: number, height: number, first: Point, second: Point): (a: Point, b: Point) => void {
  const previous = camera.view
  const startZoom = previous?.enabled ? width / previous.width : 1
  const centerX = (previous?.enabled ? previous.offsetX : 0) + (first.x + second.x) / (2 * startZoom)
  const centerY = (previous?.enabled ? previous.offsetY : 0) + (first.y + second.y) / (2 * startZoom)
  const distance = Math.max(1, Math.hypot(first.x - second.x, first.y - second.y))
  return (a, b) => {
    const zoom = Math.max(1, Math.min(3, startZoom * Math.hypot(a.x - b.x, a.y - b.y) / distance))
    const w = width / zoom
    const h = height / zoom
    const left = Math.max(0, Math.min(width - w, centerX - (a.x + b.x) / (2 * zoom)))
    const top = Math.max(0, Math.min(height - h, centerY - (a.y + b.y) / (2 * zoom)))
    camera.setViewOffset(width, height, left, top, w, h)
  }
}
