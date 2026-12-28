import { type LevelVehicle, LOT, type Pose, VEHICLES } from './types'

export interface Box extends Pose { length: number, width: number }

const RADIANS = Math.PI / 180
/** Longer than any straight run out of the lot. */
const WAY_OUT = 20
/** Neighbours may stand almost touching, so a path is a little narrower than the vehicle. */
const PATH_TRIM = 0.1
const GARAGE_LENGTH = 1.1

export function heading(angle: number): { x: number, z: number } {
  return { x: Math.cos(angle * RADIANS), z: Math.sin(angle * RADIANS) }
}

export function advance(pose: Pose, distance: number): Pose {
  const { x, z } = heading(pose.angle)
  return { x: pose.x + x * distance, z: pose.z + z * distance, angle: pose.angle }
}

export function footprint(vehicle: Pick<LevelVehicle, 'kind' | keyof Pose>, margin = 0): Box {
  const { length, width } = VEHICLES[vehicle.kind]
  return { x: vehicle.x, z: vehicle.z, angle: vehicle.angle, length: length + margin * 2, width: width + margin * 2 }
}

/** The strip a vehicle covers on its way straight out of the lot. */
export function wayOut(vehicle: Pick<LevelVehicle, 'kind' | keyof Pose>): Box {
  const { length, width } = VEHICLES[vehicle.kind]
  return { ...advance(vehicle, WAY_OUT / 2), length: length + WAY_OUT, width: width - PATH_TRIM }
}

/** A garage wraps the tail of the vehicle standing in its doorway. */
export function garageBox(front: Pick<LevelVehicle, 'kind' | keyof Pose>): Box {
  const { length, width } = VEHICLES[front.kind]
  return { ...advance(front, GARAGE_LENGTH / 2 - 0.2 - length / 2), length: GARAGE_LENGTH, width: width + 0.24 }
}

function reach(box: Box, x: number, z: number): number {
  const along = heading(box.angle)
  return Math.abs(along.x * x + along.z * z) * box.length / 2 + Math.abs(along.x * z - along.z * x) * box.width / 2
}

/** Separating-axis test for two rotated rectangles. */
export function overlaps(a: Box, b: Box): boolean {
  return [a.angle, a.angle + 90, b.angle, b.angle + 90].every((angle) => {
    const axis = heading(angle)
    return Math.abs((b.x - a.x) * axis.x + (b.z - a.z) * axis.z) < reach(a, axis.x, axis.z) + reach(b, axis.x, axis.z)
  })
}

export function insideLot(box: Box): boolean {
  const x = reach(box, 1, 0)
  const z = reach(box, 0, 1)
  return box.x - x >= LOT.left && box.x + x <= LOT.right && box.z - z >= LOT.back && box.z + z <= LOT.front
}
