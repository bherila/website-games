import { type Boarding, COLORS, type Level, type LevelVehicle, type RideColor, type Rider, type VehicleKind, VEHICLES } from '../engine/types'

/** A level as `levels.json` stores it: short strings, so a changed level reads as a small diff. */
export interface LevelText {
  boarding: Boarding
  places: number
  /** One letter per person: the first letter of their color, or `*` for a VIP. */
  lines: string[]
  /** `kind color x z angle`, then any of `tarp`, `garage:<index>`, `trailer:<vehicle>` and `breakdown:<moves>`. */
  vehicles: string[]
  solution: number[]
}

function readPerson(letter: string): Rider {
  if (letter === '*') return 'vip'
  const color = COLORS.find((name) => name.startsWith(letter))
  if (!color) throw new Error(`Unknown person "${letter}"`)
  return color
}

const isKind = (word: string | undefined): word is VehicleKind => word !== undefined && word in VEHICLES

function readVehicle(text: string): LevelVehicle {
  const [kind, color, x, z, angle, ...extras] = text.split(' ')
  if (!isKind(kind) || ![x, z, angle].every((value) => Number.isFinite(Number(value)))) throw new Error(`Bad vehicle "${text}"`)
  const vehicle: LevelVehicle = { kind, color: color === '-' ? null : color as RideColor, x: Number(x), z: Number(z), angle: Number(angle) }
  for (const extra of extras) {
    const [name, value] = extra.split(':')
    if (name === 'tarp') vehicle.tarp = true
    else if (name === 'garage') vehicle.garage = Number(value)
    else if (name === 'trailer') vehicle.trailer = Number(value)
    else if (name === 'breakdown') vehicle.breakdown = Number(value)
    else throw new Error(`Bad vehicle "${text}"`)
  }
  return vehicle
}

export function readLevel(text: LevelText): Level {
  return {
    boarding: text.boarding,
    places: text.places,
    lines: text.lines.map((line) => Array.from(line, readPerson)),
    vehicles: text.vehicles.map(readVehicle),
    solution: text.solution,
  }
}

export function writeLevel(level: Level): LevelText {
  return {
    boarding: level.boarding,
    places: level.places,
    lines: level.lines.map((line) => line.map((person) => (person === 'vip' ? '*' : person[0]!)).join('')),
    vehicles: level.vehicles.map(({ kind, color, x, z, angle, tarp, garage, trailer, breakdown }) => [
      kind, color ?? '-', x, z, angle,
      ...(tarp ? ['tarp'] : []),
      ...(garage === undefined ? [] : [`garage:${garage}`]),
      ...(trailer === undefined ? [] : [`trailer:${trailer}`]),
      ...(breakdown === undefined ? [] : [`breakdown:${breakdown}`]),
    ].join(' ')),
    solution: [...level.solution],
  }
}
