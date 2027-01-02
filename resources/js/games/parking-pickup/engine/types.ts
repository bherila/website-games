export const COLORS = ['red', 'blue', 'green', 'violet', 'orange', 'pink', 'teal', 'white'] as const
export type RideColor = typeof COLORS[number]
export type Rider = RideColor | 'vip'
export type VehicleKind = 'car' | 'van' | 'bus' | 'taxi' | 'limo'

/** Lot units; x runs right and z runs toward the player. An angle of 0 points right, 90 toward the player. */
export interface Pose { x: number, z: number, angle: number }

export interface VehicleSpec { length: number, width: number, seats: number }
export const VEHICLES: Record<VehicleKind, VehicleSpec> = {
  car: { length: 1.8, width: 0.98, seats: 4 },
  van: { length: 2.38, width: 1.02, seats: 6 },
  bus: { length: 3.2, width: 1.08, seats: 10 },
  taxi: { length: 1.8, width: 0.98, seats: 4 },
  limo: { length: 3.05, width: 1, seats: 1 },
}

/** Everything that drives. The repair truck carries nobody, so levels cannot contain one. */
export type DriverKind = VehicleKind | 'truck'
export const SIZES: Record<DriverKind, Pick<VehicleSpec, 'length' | 'width'>> = { ...VEHICLES, truck: { length: 2.3, width: 1.02 } }

export const LOT = { left: -4.5, right: 4.5, back: -1.55, front: 7.85 } as const

export interface LevelVehicle extends Pose {
  kind: VehicleKind
  /** Null for a taxi or limo, which have their own boarding rules. */
  color: RideColor | null
  /** The color stays hidden until the way out is clear. */
  tarp?: boolean
  /** Index of the garage it starts in. Vehicles of one garage share a pose and come out in list order. */
  garage?: number
  /** Index of the vehicle chained behind it. Both leave together and need a space each. */
  trailer?: number
  /**
   * Moves until it breaks down, unless it leaves the lot first. At 0 it stands still and blocks others
   * until the repair truck has fixed it.
   */
  breakdown?: number
}

/**
 * How people reach the vehicles. They join a loop of `places` from one line, or from two lines that
 * take turns, and anyone in the loop may board. A strict line is a single place: only the person at
 * the front can board.
 */
export type Boarding = 'loop' | 'two-lines' | 'strict'

export interface Level {
  boarding: Boarding
  places: number
  /** One line, or two when `boarding` is `two-lines`. */
  lines: readonly (readonly Rider[])[]
  vehicles: readonly LevelVehicle[]
  /**
   * Vehicles in the order to tap them, which wins with the four starting spaces and no help. One that
   * has broken down comes up twice: the first tap calls the repair truck.
   */
  solution: readonly number[]
}

export interface Vehicle extends LevelVehicle {
  status: 'garage' | 'lot' | 'parked' | 'gone'
  riders: Rider[]
  space: number | null
  /** Rises with every arrival, so the earliest parked match fills first. */
  arrival: number
}

export interface Space {
  open: boolean
  vehicle: number | null
  /** `arrivals` when it was last vacated. */
  freed: number
}

/** The repair truck stands in a space while it fixes a vehicle in the lot. */
export interface Repair {
  vehicle: number
  space: number
  /** Moves until it is done. */
  left: number
}

/** Space 0 is the red carpet, 1 to 4 start open, and 5 to 7 are unlocked with coins. */
export const VIP_SPACE = 0
export const STARTING_SPACES = 4
export const UNLOCK_PRICES = [100, 150, 200] as const
export const VEHICLE_FARE = 5
export const VIP_TIP = 50
export const TOWS_PER_LEVEL = 1
export const REPAIR_MOVES = 3

/** Plain data, so a game can be saved, restored and undone by copying it. */
export interface GameState {
  vehicles: Vehicle[]
  spaces: Space[]
  /** Everyone, in the order they join. */
  people: Rider[]
  /** Index into `people` of the next person to join. */
  next: number
  /** Index into `people` for each place, or null for a gap. */
  loop: (number | null)[]
  arrivals: number
  coins: number
  unlocked: number
  tows: number
  repairs: Repair[]
}
