import { type Box, footprint, heading, overlaps } from '../engine/geometry'
import { type DriverKind, type Pose, SIZES } from '../engine/types'
import { ARRIVAL_LANE, DEPARTURE_LANE, parkedPose, type Point, RING_X, RING_Z, spaceX } from './layout'

export interface Motion {
  kind: DriverKind
  start: number
  duration: number
  /** Where the vehicle is, from 0 at the start to 1 at the end. */
  at: (progress: number) => Pose & { lift?: number }
  /** A vehicle that arrives stays in the way; one that leaves does not. */
  stays: boolean
}

const SPEED = 19
const CORNER = 0.75
/** Turning circle for backing out, per unit of length. Any wider or tighter and it swings into its neighbors. */
const TURN = 0.57
/** Vehicles may brush past each other this closely. */
const CLOSE = 0.08
const SAMPLE = 0.02

export const ease = (progress: number): number => progress * progress * (3 - 2 * progress)

// Paths

interface Path { points: Point[], distances: number[], length: number }

function roundCorners(corners: readonly Point[]): Path {
  const points = [corners[0]!]
  corners.slice(1, -1).forEach((corner, index) => {
    const before = corners[index]!
    const after = corners[index + 2]!
    const cut = (to: Point): Point | null => {
      const length = Math.hypot(to.x - corner.x, to.z - corner.z)
      const size = Math.min(CORNER, length / 2)
      return size < 0.01 ? null : { x: corner.x + (to.x - corner.x) / length * size, z: corner.z + (to.z - corner.z) / length * size }
    }
    const from = cut(before)
    const to = cut(after)
    if (!from || !to) return
    for (let step = 0; step <= 8; step++) {
      const u = step / 8
      const v = 1 - u
      points.push({ x: v * v * from.x + 2 * u * v * corner.x + u * u * to.x, z: v * v * from.z + 2 * u * v * corner.z + u * u * to.z })
    }
  })
  points.push(corners.at(-1)!)
  const distances = [0]
  for (let index = 1; index < points.length; index++) {
    distances.push(distances[index - 1]! + Math.hypot(points[index]!.x - points[index - 1]!.x, points[index]!.z - points[index - 1]!.z))
  }
  return { points, distances, length: distances.at(-1)! }
}

function poseAlong(path: Path, distance: number): Pose {
  let index = 1
  while (index < path.points.length - 1 && path.distances[index]! < distance) index++
  const from = path.points[index - 1]!
  const to = path.points[index]!
  const span = path.distances[index]! - path.distances[index - 1]!
  const u = span ? Math.min(1, Math.max(0, (distance - path.distances[index - 1]!) / span)) : 1
  return { x: from.x + (to.x - from.x) * u, z: from.z + (to.z - from.z) * u, angle: Math.atan2(to.z - from.z, to.x - from.x) * 180 / Math.PI }
}

/** Where the repair truck comes from, out of sight on the near lane. */
export const TRUCK_START: Pose = { x: -15, z: ARRIVAL_LANE, angle: 0 }

/** Straight out of the lot to the road around it, then the shorter way to the space. */
function arrivalPath(from: Pose, kind: DriverKind, space: number): Path {
  const { x, z } = heading(from.angle)
  const target = parkedPose(kind, space)
  const exits = [
    ...(Math.abs(x) > 0.01 ? [{ distance: ((x > 0 ? RING_X : -RING_X) - from.x) / x, side: x > 0 ? 'right' : 'left' }] : []),
    ...(Math.abs(z) > 0.01 ? [{ distance: ((z > 0 ? RING_Z : ARRIVAL_LANE) - from.z) / z, side: z > 0 ? 'front' : 'back' }] : []),
  ]
  const exit = exits.reduce((nearest, other) => (other.distance < nearest.distance ? other : nearest))
  const out = { x: from.x + x * exit.distance, z: from.z + z * exit.distance }
  const corners: Point[] = [from, out]
  if (exit.side === 'front') {
    const around = (edge: number): number => Math.abs(out.x - edge) + Math.abs(target.x - edge)
    const edge = around(RING_X) < around(-RING_X) ? RING_X : -RING_X
    corners.push({ x: edge, z: RING_Z }, { x: edge, z: ARRIVAL_LANE })
  } else if (exit.side !== 'back') {
    corners.push({ x: out.x, z: ARRIVAL_LANE })
  }
  corners.push({ x: target.x, z: ARRIVAL_LANE }, target)
  return roundCorners(corners)
}

// Motions

export function arrive(from: Pose, kind: DriverKind, space: number, start: number): Motion {
  return follow(arrivalPath(from, kind, space), from, kind, space, start)
}

/** The repair truck comes along the road instead of out of the lot. */
export function callIn(space: number, start: number): Motion {
  const target = parkedPose('truck', space)
  return follow(roundCorners([TRUCK_START, { x: target.x, z: ARRIVAL_LANE }, target]), TRUCK_START, 'truck', space, start)
}

function follow(path: Path, from: Pose, kind: DriverKind, space: number, start: number): Motion {
  return {
    kind,
    start,
    duration: path.length / SPEED + 0.15,
    stays: true,
    at: (progress) => {
      if (progress >= 1) return parkedPose(kind, space)
      if (progress <= 0) return from
      const cruise = (progress < 0.15 ? progress * progress / 0.3 : progress - 0.075) / 0.925
      return poseAlong(path, path.length * (0.35 * ease(progress) + 0.65 * cruise))
    },
  }
}

/** Lifted over everything and set down in the space. */
export function towed(from: Pose, kind: DriverKind, space: number, start: number): Motion {
  const target = parkedPose(kind, space)
  const turn = ((target.angle - from.angle + 540) % 360 + 360) % 360 - 180
  return {
    kind,
    start,
    duration: 1,
    stays: true,
    at: (progress) => {
      const u = ease(progress)
      return { x: from.x + (target.x - from.x) * u, z: from.z + (target.z - from.z) * u, angle: from.angle + turn * u, lift: Math.sin(Math.PI * progress) * 3.2 }
    },
  }
}

/** Backs out in a curve, then drives off to the nearer side. */
export function leave(kind: DriverKind, space: number, start: number): Motion {
  const from = parkedPose(kind, space)
  const way = spaceX(space) > 0 ? 1 : -1
  const radius = SIZES[kind].length * TURN
  const straight = Math.max(0, DEPARTURE_LANE - radius - from.z)
  const arc = radius * Math.PI / 2
  const backing = 0.5
  const duration = 1.35
  return {
    kind,
    start,
    duration,
    stays: false,
    at: (progress) => {
      const time = progress * duration
      if (time < backing) {
        const distance = ease(time / backing) * (straight + arc)
        if (distance < straight) return { ...from, z: from.z + distance }
        const turn = (distance - straight) / radius
        return {
          x: from.x - way * radius * (1 - Math.cos(turn)),
          z: from.z + straight + (DEPARTURE_LANE - from.z - straight) * Math.sin(turn),
          angle: -90 + way * turn * 180 / Math.PI,
        }
      }
      const driving = (time - backing) / (duration - backing)
      return { x: from.x - way * radius + way * driving * driving * 15, z: DEPARTURE_LANE, angle: way > 0 ? 0 : -180 }
    },
  }
}

/** Under reduced motion a vehicle waits a moment, then is simply there. */
export function jump(motion: Motion): Motion {
  return { ...motion, duration: 0.25, at: (progress) => (progress < 1 ? { ...motion.at(0), lift: 0 } : motion.at(1)) }
}

// Giving way

export interface Standing extends Pose { kind: DriverKind }

export function boxFor(kind: DriverKind, pose: Pose): Box {
  return footprint({ kind, ...pose }, -CLOSE)
}

function boxAt(motion: Motion, time: number): Box | null {
  const progress = (time - motion.start) / motion.duration
  return progress > 1 && !motion.stays ? null : boxFor(motion.kind, motion.at(Math.min(1, Math.max(0, progress))))
}

/** Whether a motion could start now without driving through anything that moves or stands. */
export function wayIsClear(motion: Motion, moving: readonly Motion[], standing: readonly Standing[]): boolean {
  const still = standing.map(({ kind, ...pose }) => boxFor(kind, pose))
  const reach = SIZES[motion.kind].length / 2 + 1.7
  for (let time = motion.start; ; time += SAMPLE) {
    const at = Math.min(time, motion.start + motion.duration)
    const own = boxAt(motion, at)
    if (own) {
      const near = (box: Box | null): boolean => box !== null && Math.abs(box.x - own.x) < reach && Math.abs(box.z - own.z) < reach && overlaps(own, box)
      if (still.some(near) || moving.some((other) => near(boxAt(other, at)))) return false
    }
    if (at < time || motion.duration === 0) return true
  }
}
