import { heading } from '../engine/geometry'
import { type Boarding, type DriverKind, type Pose, SIZES, type VehicleKind } from '../engine/types'

/** Where everything outside the lot stands, in the same units as the lot. */
export interface Point { x: number, z: number }

export const SPACE_Z = -5.75
/** Vehicles on their way to a space use the near lane; those leaving use the far one. */
export const ARRIVAL_LANE = -2.2
export const DEPARTURE_LANE = -3.25
/** The road around the lot. */
export const RING_X = 5.12
export const RING_Z = 8.45
export const SIDEWALK = { front: -7.55, back: -10.3, height: 0.12 } as const

export function spaceX(space: number): number {
  return -4.55 + space * 1.3
}

/** Long vehicles stop a little lower, so their noses stay off the sidewalk. */
export function parkedPose(kind: DriverKind, space: number): Pose {
  return { x: spaceX(space), z: SPACE_Z + Math.max(0, SIZES[kind].length - 2.8) / 2, angle: -90 }
}

// Seats

const SEAT_ROWS: Record<Exclude<VehicleKind, 'limo'>, { first: number, gap: number, height: number }> = {
  car: { first: -0.52, gap: 0.4, height: 0.86 },
  taxi: { first: -0.52, gap: 0.4, height: 0.86 },
  van: { first: -0.86, gap: 0.42, height: 1 },
  bus: { first: -1.32, gap: 0.45, height: 1.14 },
}

export interface Seat { along: number, across: number, height: number }

/** Seats sit in pairs on the roof, from the back. */
export function seatOn(kind: VehicleKind, seat: number): Seat {
  if (kind === 'limo') return { along: -0.55, across: 0, height: 0.78 }
  const { first, gap, height } = SEAT_ROWS[kind]
  return { along: first + Math.floor(seat / 2) * gap, across: seat % 2 ? 0.215 : -0.215, height }
}

export function seatPoint(kind: VehicleKind, seat: number, pose: Pose): Point & { height: number } {
  const { along, across, height } = seatOn(kind, seat)
  const { x, z } = heading(pose.angle)
  return { x: pose.x + x * along - z * across, z: pose.z + z * along + x * across, height }
}

// The loop

export interface Track { places: number, radius: number, half: number, x: number, z: number, length: number }

/** An oval beside the curb: at the left for one line, in the middle for two. A strict line has none. */
export function trackFor(boarding: Boarding, places: number): Track | null {
  if (boarding === 'strict') return null
  const radius = 0.62
  const around = Math.PI * 2 * radius
  const length = Math.max(around, places * 0.84)
  const half = (length - around) / 4
  return { places, radius, half, x: boarding === 'two-lines' ? 0 : -4.7 + radius + half, z: -8.42, length }
}

/** `distance` runs clockwise on screen from the gate, the point nearest the spaces. */
export function trackPoint(track: Track, distance: number): Point {
  const { half, length, radius, x, z } = track
  const arc = Math.PI * radius
  let left = ((distance % length) + length) % length
  if (left < half) return { x: x - left, z: z + radius }
  left -= half
  if (left < arc) return { x: x - half - Math.sin(left / radius) * radius, z: z + Math.cos(left / radius) * radius }
  left -= arc
  if (left < half * 2) return { x: x - half + left, z: z - radius }
  left -= half * 2
  if (left < arc) return { x: x + half + Math.sin(left / radius) * radius, z: z - Math.cos(left / radius) * radius }
  return { x: x + half - (left - arc), z: z + radius }
}

/** How far each end of the loop is from the gate, in places. People join at the ends. */
export function loopEnd(track: Track): number {
  return (track.half + Math.PI * track.radius / 2) * track.places / track.length
}

// The lines

export type Side = 'left' | 'right'
const ROWS = 3
const ROW_GAP = 0.8
const PERSON_GAP = 0.47
const LINE_END = 4.72
const LINE_Z = -8.12

function lineStart(track: Track | null): number {
  return track ? track.x + track.half + track.radius + 0.62 : -4.7
}

function perRow(track: Track | null): number {
  return Math.floor((LINE_END - lineStart(track)) / PERSON_GAP) + 1
}

/** How many people of one line are drawn. The rest wait out of sight. */
export function lineCapacity(track: Track | null): number {
  return ROWS * perRow(track)
}

/** Lines wind back and forth, away from the loop. The left line mirrors the right one. */
export function linePoint(track: Track | null, side: Side, rank: number): Point {
  const row = Math.floor(rank / perRow(track))
  const step = rank % perRow(track)
  const x = lineStart(track) + (row % 2 ? perRow(track) - 1 - step : step) * PERSON_GAP
  return { x: side === 'left' ? -x : x, z: LINE_Z - row * ROW_GAP }
}
