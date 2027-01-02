import * as THREE from 'three'

import { type RideColor, SIZES, type VehicleKind, VEHICLES } from '../engine/types'
import { seatOn } from '../play/layout'

/** Vehicles, people and scenery, built from code. Each is one geometry with a color per vertex. */

export const PAINT: Record<RideColor | 'vip', number> = {
  red: 0xf0382b, blue: 0x2277f5, green: 0x18b05a, violet: 0x8f4be8, orange: 0xff8a12, pink: 0xff5fa8, teal: 0x0fb5ae, white: 0xf3f5fa, vip: 0x23252e,
}
const TAXI = 0xffc915
const TARP = 0xc9c3b4
const GOLD = 0xf2c14b
const WHITE = 0xffffff
export const SKIN = [0xf6cfae, 0xd99e73, 0x9a6242, 0xf0bd92, 0x6f452f] as const

type Part = readonly [geometry: THREE.BufferGeometry, color: number]

export function merge(parts: readonly Part[]): THREE.BufferGeometry {
  const plain = parts.map(([geometry, color]) => ({ geometry: geometry.index ? geometry.toNonIndexed() : geometry, color: new THREE.Color(color) }))
  const total = plain.reduce((sum, { geometry }) => sum + geometry.getAttribute('position').count, 0)
  const position = new Float32Array(total * 3)
  const normal = new Float32Array(total * 3)
  const tint = new Float32Array(total * 3)
  let offset = 0
  for (const { color, geometry } of plain) {
    const { count } = geometry.getAttribute('position')
    position.set(geometry.getAttribute('position').array, offset * 3)
    normal.set(geometry.getAttribute('normal').array, offset * 3)
    for (let index = 0; index < count; index++) color.toArray(tint, (offset + index) * 3)
    offset += count
  }
  for (const [geometry] of parts) geometry.dispose()
  const merged = new THREE.BufferGeometry()
  merged.setAttribute('position', new THREE.BufferAttribute(position, 3))
  merged.setAttribute('normal', new THREE.BufferAttribute(normal, 3))
  merged.setAttribute('color', new THREE.BufferAttribute(tint, 3))
  return merged
}

type Corner = readonly [x: number, y: number, radius?: number]

export function roundedShape(corners: readonly Corner[]): THREE.Shape {
  const shape = new THREE.Shape()
  corners.forEach(([x, y, radius = 0.08], index) => {
    const cut = ([toX, toY]: Corner): [number, number] => {
      const length = Math.hypot(toX - x, toY - y)
      const size = Math.min(radius, length / 2.05)
      return [x + (toX - x) / length * size, y + (toY - y) / length * size]
    }
    const start = cut(corners.at(index - 1)!)
    const end = cut(corners[(index + 1) % corners.length]!)
    if (index) shape.lineTo(...start)
    else shape.moveTo(...start)
    shape.quadraticCurveTo(x, y, ...end)
  })
  shape.closePath()
  return shape
}

/** A side profile pushed across the width. */
function slab(corners: readonly Corner[], width: number): THREE.BufferGeometry {
  const bevel = 0.07
  const depth = width - bevel * 2
  const options = { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 4, curveSegments: 6 }
  return new THREE.ExtrudeGeometry(roundedShape(corners), options).translate(0, 0, -depth / 2)
}

const block = (width: number, height: number, depth: number, x: number, y: number, z: number): THREE.BufferGeometry => new THREE.BoxGeometry(width, height, depth).translate(x, y, z)
const disc = (radius: number, height: number, x: number, y: number, z: number): THREE.BufferGeometry => new THREE.CylinderGeometry(radius, radius, height, 18).translate(x, y, z)

/** Lies a flat shape on a roof, facing up, with its own right along the vehicle's nose. */
const laid = (shape: THREE.Shape, x: number, y: number, z: number): THREE.BufferGeometry => new THREE.ExtrudeGeometry(shape, { depth: 0.012, bevelEnabled: false, curveSegments: 8 }).rotateX(-Math.PI / 2).translate(x, y, z)

function arrow(size: number): THREE.Shape {
  const points: [number, number][] = [[0.62, 0], [-0.1, 0.66], [-0.1, 0.25], [-0.6, 0.25], [-0.6, -0.25], [-0.1, -0.25], [-0.1, -0.66]]
  return new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x * size, y * size)))
}

// Shapes that stand in for the colors

const spikes = (count: number, inner: number, turn: number): [number, number][] => Array.from({ length: count * 2 }, (_, index) => {
  const angle = turn + index * Math.PI / count
  const radius = index % 2 ? inner : 1
  return [Math.cos(angle) * radius, Math.sin(angle) * radius]
})
const ngon = (count: number, turn: number): [number, number][] => Array.from({ length: count }, (_, index) => [Math.cos(turn + index * 2 * Math.PI / count), Math.sin(turn + index * 2 * Math.PI / count)])

/** One shape per color, for players who tell colors apart less easily. */
export const MARKS: Record<RideColor, readonly [number, number][]> = {
  red: ngon(4, Math.PI / 4),
  blue: ngon(20, 0),
  green: ngon(3, 0),
  violet: ngon(4, 0).map(([x, y]) => [x * 1.1, y * 0.62]),
  orange: spikes(5, 0.42, 0),
  teal: [[0.42, 1.05], [0.42, -1.05], [-0.42, -1.05], [-0.42, 1.05]],
  white: [[1, 0.9], [0, 0.2], [-1, 0.9], [-1, -0.9], [0, -0.2], [1, -0.9]],
  pink: [[0.32, 1], [0.32, 0.32], [1, 0.32], [1, -0.32], [0.32, -0.32], [0.32, -1], [-0.32, -1], [-0.32, -0.32], [-1, -0.32], [-1, 0.32], [-0.32, 0.32], [-0.32, 1]],
}

function markShape(color: RideColor, size: number, upright = false): THREE.Shape {
  // Upright shapes point away from the player instead of along the vehicle.
  return new THREE.Shape(MARKS[color].map(([x, y]) => (upright ? new THREE.Vector2(-y * size, x * size) : new THREE.Vector2(x * size, y * size))))
}

/** Floats over a cap, so it reads from above. */
export function capMark(color: RideColor): THREE.BufferGeometry {
  return merge([[laid(markShape(color, 0.21, true), 0, 0.775, 0), 0x1b2433], [laid(markShape(color, 0.145, true), 0, 0.79, 0), WHITE]])
}

// Vehicles

const ROOF: Record<VehicleKind, number> = { car: 0.86, taxi: 0.86, van: 1, bus: 1.12, limo: 0.82 }

export function vehiclePaint(kind: VehicleKind, color: RideColor | null, tarp = false): number {
  return tarp ? TARP : kind === 'taxi' ? TAXI : kind === 'limo' ? PAINT.vip : PAINT[color!]
}

export function vehicleGeometry(kind: VehicleKind, color: RideColor | null, look: { tarp: boolean, marks: boolean }): THREE.BufferGeometry {
  const { length, seats, width } = VEHICLES[kind]
  const { marks, tarp } = look
  const half = length / 2
  const paint = vehiclePaint(kind, color, tarp)
  const glass = tarp ? 0xb4ad9c : 0x1f2f45
  const parts: Part[] = []
  const add = (geometry: THREE.BufferGeometry, tint: number): void => { parts.push([geometry, tint]) }
  const sides = [-1, 1]
  const wheels = (positions: readonly number[], radius = 0.2): void => {
    for (const x of positions) {
      for (const side of sides) {
        add(new THREE.CylinderGeometry(radius, radius, 0.16, 18).rotateX(Math.PI / 2).translate(x, radius, side * (width / 2 - 0.09)), 0x23252b)
        add(new THREE.CylinderGeometry(radius * 0.5, radius * 0.5, 0.17, 12).rotateX(Math.PI / 2).translate(x, radius, side * (width / 2 - 0.085)), 0xdfe4ea)
      }
    }
  }
  const lamps = (y: number): void => {
    for (const side of sides) {
      add(block(0.05, 0.12, 0.2, half - 0.005, y, side * (width / 2 - 0.2)), 0xfff6cf)
      add(block(0.05, 0.11, 0.2, -half + 0.005, y, side * (width / 2 - 0.2)), 0xd3122b)
    }
  }

  if (kind === 'bus') {
    add(slab([[-half, 0.14], [half, 0.14, 0.12], [half, 0.62, 0.05], [-half, 0.62, 0.05]], width), paint)
    add(slab([[-half + 0.03, 0.55], [half - 0.02, 0.55], [half - 0.08, 0.98], [-half + 0.03, 0.98]], width - 0.05), glass)
    add(slab([[-half, 0.9], [half - 0.05, 0.9], [half - 0.09, 1.12, 0.12], [-half, 1.12, 0.12]], width), paint)
    if (!tarp) for (let index = 0; index < 6; index++) add(block(0.07, 0.4, width - 0.02, -half + 0.32 + index * 0.46, 0.76, 0), paint)
    add(block(length - 0.2, 0.05, width + 0.005, 0, 0.42, 0), tarp ? paint : WHITE)
    wheels([-0.98, 0.98], 0.23)
    lamps(0.36)
  } else if (kind === 'van') {
    add(slab([[-half, 0.14], [half, 0.14, 0.12], [half, 0.52, 0.16], [half - 0.42, 0.62, 0.1], [-half, 0.62, 0.05]], width), paint)
    add(slab([[-half + 0.04, 0.55], [half - 0.36, 0.55], [half - 0.72, 0.94], [-half + 0.06, 0.94]], width - 0.05), glass)
    add(slab([[-half + 0.02, 0.86], [half - 0.66, 0.86], [half - 0.78, 0.99, 0.09], [-half + 0.02, 0.99, 0.12]], width - 0.02), paint)
    if (!tarp) for (const x of [-half + 0.09, -0.3, 0.38]) add(block(0.07, 0.34, width - 0.03, x, 0.74, 0), paint)
    wheels([-0.72, 0.74])
    lamps(0.42)
  } else if (kind === 'limo') {
    add(slab([[-half, 0.14], [half, 0.14, 0.12], [half, 0.46, 0.14], [half - 0.75, 0.56, 0.1], [-half + 0.4, 0.56, 0.1], [-half, 0.5, 0.12]], width), paint)
    add(slab([[-half + 0.34, 0.5], [half - 0.68, 0.5], [half - 1.02, 0.8], [-half + 0.6, 0.8]], width - 0.1), 0x53637d)
    add(slab([[-half + 0.52, 0.73], [half - 0.95, 0.73], [half - 1.05, 0.82, 0.07], [-half + 0.6, 0.82, 0.07]], width - 0.1), paint)
    add(block(length - 0.3, 0.045, width + 0.01, 0, 0.36, 0), GOLD)
    add(disc(0.24, 0.02, -0.55, 0.825, 0), GOLD)
    add(disc(0.19, 0.025, -0.55, 0.826, 0), 0x11131a)
    wheels([-0.98, 1])
    lamps(0.4)
  } else {
    add(slab([[-half, 0.14], [half, 0.14, 0.12], [half, 0.46, 0.16], [half - 0.5, 0.56, 0.1], [-half, 0.56, 0.12]], width), paint)
    add(slab([[-half + 0.06, 0.5], [half - 0.44, 0.5], [half - 0.78, 0.82], [-half + 0.16, 0.82]], width - 0.06), glass)
    add(slab([[-half + 0.1, 0.75], [half - 0.7, 0.75], [half - 0.8, 0.86, 0.08], [-half + 0.14, 0.86, 0.1]], width - 0.06), paint)
    if (!tarp) add(block(0.07, 0.28, width - 0.05, -0.33, 0.66, 0), paint)
    if (kind === 'taxi') {
      for (let index = 0; index < 8; index++) for (const side of sides) add(block(0.1, 0.1, 0.02, -0.7 + index * 0.2, 0.42 + (index % 2 ? 0.05 : -0.05), side * width / 2), 0x1b1d22)
      add(block(0.13, 0.13, 0.44, 0.08, 0.93, 0), WHITE)
      add(block(0.135, 0.05, 0.4, 0.08, 0.93, 0), 0x1b1d22)
    }
    wheels([-0.54, 0.56])
    lamps(0.4)
  }

  // An arrow on the nose shows the way out.
  const nose = { car: [0.3, 0.555, 0.34], taxi: [0.3, 0.555, 0.34], van: [0.35, 0.63, 0.34], bus: [0.5, 1.128, 0.42], limo: [0.42, 0.565, 0.4] }[kind] as [number, number, number]
  add(laid(arrow(nose[2]), half - nose[0], nose[1], 0), tarp ? 0x6d675a : kind === 'limo' ? GOLD : color === 'white' ? 0x3a4256 : WHITE)
  if (tarp) {
    add(block(0.06, 0.02, width - 0.1, -half * 0.45, ROOF[kind] + 0.005, 0), 0x8f8876)
    return merge(parts)
  }
  // Open seats show on the roof, so nobody has to read a number.
  if (kind !== 'limo') {
    const rim = new THREE.Color(paint).multiplyScalar(0.62).getHex()
    for (let index = 0; index < seats; index++) {
      const { across, along, height } = seatOn(kind, index)
      add(disc(0.17, 0.02, along, height + 0.005, across), rim)
      add(disc(marks ? 0.165 : 0.135, 0.022, along, height + 0.008, across), kind === 'taxi' ? 0x5a4300 : 0x1b2433)
      if (marks && color) add(laid(markShape(color, 0.135), along, height + 0.02, across), WHITE)
    }
  }
  return merge(parts)
}

/** The repair truck: a striped flatbed with a crane arm, in no color that anyone waits for. */
export function repairTruckGeometry(): THREE.BufferGeometry {
  const { length, width } = SIZES.truck
  const half = length / 2
  const body = 0x39435a
  const stripe = 0xffd43b
  const sides = [-1, 1]
  const wheel = (x: number, side: number): Part[] => [
    [new THREE.CylinderGeometry(0.21, 0.21, 0.16, 18).rotateX(Math.PI / 2).translate(x, 0.21, side * (width / 2 - 0.09)), 0x23252b],
    [new THREE.CylinderGeometry(0.1, 0.1, 0.17, 12).rotateX(Math.PI / 2).translate(x, 0.21, side * (width / 2 - 0.085)), 0xdfe4ea],
  ]
  return merge([
    [slab([[-half, 0.16], [half, 0.16, 0.1], [half, 0.44, 0.08], [-half, 0.44, 0.04]], width), body],
    [slab([[half - 0.86, 0.4], [half - 0.02, 0.4], [half - 0.06, 0.66, 0.08], [half - 0.3, 0.98, 0.1], [half - 0.86, 0.98, 0.06]], width - 0.04), body],
    [block(0.26, 0.3, width - 0.16, half - 0.24, 0.72, 0), 0x1f2f45],
    [block(1.3, 0.06, width - 0.06, -half + 0.68, 0.48, 0), 0xb9c1cf],
    ...Array.from({ length: 5 }, (_, index): Part => [block(0.13, 0.07, width - 0.04, -half + 0.12 + index * 0.27, 0.485, 0), index % 2 ? 0x1b1d22 : stripe]),
    // The arm and its hook.
    [block(0.16, 0.5, 0.16, -0.02, 0.72, 0), stripe],
    [new THREE.BoxGeometry(1.1, 0.12, 0.14).rotateZ(-0.12).translate(-half + 0.66, 0.98, 0), stripe],
    [new THREE.TorusGeometry(0.1, 0.035, 8, 14).translate(-half + 0.14, 0.9, 0), 0xe7ebf2],
    // Warning lights.
    [block(0.12, 0.1, width - 0.3, half - 0.55, 1.03, 0), 0xff8a12],
    ...sides.flatMap((side) => [...wheel(-0.66, side), ...wheel(0.72, side)]),
    ...sides.map((side): Part => [block(0.05, 0.12, 0.2, half - 0.005, 0.34, side * (width / 2 - 0.2)), 0xfff6cf]),
  ])
}

export const smokeGeometry = (): THREE.BufferGeometry => new THREE.SphereGeometry(0.2, 12, 9)

/** Joins the two vehicles of a convoy, from the roof of one to the nose of the other. */
export function chainGeometry(): THREE.BufferGeometry {
  return merge([-0.42, -0.21, 0, 0.21, 0.42].map((x, index): Part => [
    new THREE.TorusGeometry(0.11, 0.045, 8, 16).scale(1.35, 0.85, 1).rotateX(index % 2 ? 0.5 : Math.PI / 2).translate(x, 0.8 + x * 0.35, 0),
    index % 2 ? 0x9aa3b5 : 0xf4f6fa,
  ]))
}

/** Open at the front, along +x, around the tail of the vehicle in its doorway. */
export function garageGeometry(length: number, width: number): THREE.BufferGeometry {
  const wall = 0.08
  return merge([
    [block(length, 1.24, wall, 0, 0.62, -(width - wall) / 2), 0xf3ead8],
    [block(length, 1.24, wall, 0, 0.62, (width - wall) / 2), 0xf3ead8],
    [block(wall, 1.24, width, -(length - wall) / 2, 0.62, 0), 0xe2d6bf],
    [block(length + 0.06, 0.1, width + 0.08, 0, 1.29, 0), 0x1557c8],
    [block(0.05, 0.14, width + 0.08, length / 2 + 0.02, 1.2, 0), 0x0f3f94],
  ])
}

// People

/** A round body and cap in the color of the ride they want, so the color reads from above. */
export function personGeometries(): { clothes: THREE.BufferGeometry, face: THREE.BufferGeometry } {
  return {
    clothes: merge([
      [new THREE.CapsuleGeometry(0.15, 0.2, 5, 14).translate(0, 0.27, 0), WHITE],
      [new THREE.SphereGeometry(0.145, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.55).translate(0, 0.62, 0), WHITE],
      [new THREE.CylinderGeometry(0.1, 0.1, 0.03, 14).scale(1, 1, 0.9).translate(0, 0.615, 0.11), 0xd8d8d8],
    ]),
    face: new THREE.SphereGeometry(0.135, 16, 12).translate(0, 0.58, 0),
  }
}

export function crownGeometry(): THREE.BufferGeometry {
  return merge([
    [new THREE.CylinderGeometry(0.15, 0.135, 0.09, 16), 0xffcb2e],
    ...Array.from({ length: 5 }, (_, index): Part => {
      const angle = index / 5 * Math.PI * 2
      return [new THREE.ConeGeometry(0.05, 0.13, 6).translate(Math.cos(angle) * 0.11, 0.1, Math.sin(angle) * 0.11), 0xffcb2e]
    }),
  ])
}

// Scenery

export function treeGeometry(size: number): THREE.BufferGeometry {
  return merge([
    [new THREE.CylinderGeometry(0.09 * size, 0.12 * size, 0.6 * size, 8).translate(0, 0.3 * size, 0), 0x8a5a3a],
    [new THREE.SphereGeometry(0.52 * size, 18, 14).translate(0, 0.95 * size, 0), 0x3fa862],
    [new THREE.SphereGeometry(0.36 * size, 16, 12).translate(0.2 * size, 1.32 * size, 0.08 * size), 0x59c077],
  ])
}

export function stationGeometry(): THREE.BufferGeometry {
  return merge([
    [slab([[-2.3, 0, 0.02], [2.3, 0, 0.02], [2.3, 1.3, 0.2], [-2.3, 1.3, 0.2]], 1.4), 0xfff8ea],
    [block(4.1, 0.75, 0.05, 0, 0.55, 0.71), 0x3b6ea8],
    ...[-1.36, 0, 1.36].map((x): Part => [block(0.09, 0.8, 0.09, x, 0.55, 0.72), 0xfff8ea]),
    [block(5, 0.12, 2, 0, 1.36, 0.3), 0x1557c8],
  ])
}
