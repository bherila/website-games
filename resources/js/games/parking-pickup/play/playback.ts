import { advance, footprint, garageBox, overlaps } from '../engine/geometry'
import { type DriverKind, type GameState, type Level, type Pose, type Rider, VEHICLE_FARE, type VehicleKind, VEHICLES, VIP_TIP } from '../engine/types'
import { lineCapacity, linePoint, loopEnd, parkedPose, type Point, seatPoint, type Side, SIDEWALK, type Track, trackFor, trackPoint } from './layout'
import { arrive, callIn, ease, jump, leave, type Motion, towed, TRUCK_START, wayIsClear } from './traffic'

export type VehicleStage = 'garage' | 'lot' | 'queued' | 'moving' | 'parked' | 'gone'

/** One vehicle as it looks right now. */
export interface VehicleView extends Pose {
  id: number
  kind: DriverKind
  stage: VehicleStage
  space: number | null
  lift: number
  /** Degrees the body rocks to one side. */
  lean: number
  /** 0 while still inside a garage, 1 once it stands in the doorway. */
  emerged: number
  garage: number | null
  /** People on board. Someone on the way to a seat is not here yet. */
  seated: { person: number, seat: number, since: number }[]
}

export interface PersonView extends Point {
  person: number
  rider: Rider
  y: number
  /** Radians; 0 faces the player. */
  facing: number
  scale: number
}

export type PlaybackEvent =
  | { type: 'chosen', vehicle: number }
  | { type: 'left-lot', vehicle: number, towed: boolean }
  | { type: 'parked', vehicle: number }
  | { type: 'boarded', vehicle: number, seat: number }
  | { type: 'paid', vehicle: number, coins: number }
  | { type: 'honked', vehicle: number }
  | { type: 'repaired', vehicle: number }
  | { type: 'finished', outcome: 'won' | 'jammed' }

/** One move for the playback to act out. The rules have already settled it. */
export interface Move {
  arrivals: { vehicle: number, space: number }[]
  towed: boolean
  /** Which vehicle each person takes because of this move. */
  rides: { person: number, vehicle: number }[]
  /** The repair truck that this move calls. */
  call?: Call
  /** Vehicles that the repair truck has finished with. */
  repaired: number[]
}

interface Call { vehicle: number, space: number }

interface Trip { vehicle: number, towed: boolean, space: number }
interface Journey { vehicle: number, motion: Motion, done: () => void }
interface Flight { person: number, vehicle: number, seat: number, from: Point, time: number, duration: number }
interface Effect { time: number, duration: number, apply: (progress: number) => void }

const STROLL = 0.9
const REFILL = 8
const HURRY = 10
/** Seconds between people when they board from where they stand. */
const DIRECT_GAP = 0.085
/** How far a vehicle rises while it waits for its turn to drive. */
const QUEUED_LIFT = 0.16

/** Which line each person stands in, in the order they join. A single line stands on the right. */
function joinSides(lines: Level['lines']): Side[] {
  if (lines.length < 2) return lines[0]!.map(() => 'right')
  const longest = Math.max(...lines.map((line) => line.length))
  return Array.from({ length: longest }, (_, index) => lines.flatMap((line, side): Side[] => (index < line.length ? [side ? 'right' : 'left'] : []))).flat()
}

/**
 * Acts out moves that the rules have already settled. The rules decide everything the moment a
 * player taps, so tapping quickly can queue up the show but never change the result.
 */
export class Playback {
  readonly track: Track | null
  /** Every vehicle of the level by its index, then a view for each repair truck that was called. */
  readonly vehicles: VehicleView[]
  coins: number
  /** People who have not reached a seat. */
  left: number
  /** Everyone in sight: in the loop, in line, on the way to a seat, and on board. */
  crowd: PersonView[] = []
  /** Where the next person to join is standing, when that is worth pointing out. */
  upNext: Point | null = null
  private readonly people: readonly Rider[]
  /** Where each vehicle stands in the lot, whatever it is doing right now. */
  private readonly homes: readonly Pose[]
  private readonly sides: readonly Side[]
  private readonly usedSides: readonly Side[]
  private readonly spots: (Point | undefined)[] = []
  private readonly rides = new Map<number, number>()
  private readonly loop: (number | null)[]
  private next: number
  private time = 0
  private turn = 0
  private pace = STROLL
  private lastBoarding = 0
  private trips: Trip[] = []
  /** The view of the truck working on each vehicle. */
  private readonly trucks = new Map<number, number>()
  /** Trucks that may leave as soon as they have parked. */
  private readonly doneTrucks = new Set<number>()
  private journeys: Journey[] = []
  private flights: Flight[] = []
  private effects: Effect[] = []
  private ending: 'won' | 'jammed' | null = null
  private finished = false

  constructor(level: Level, state: GameState, private readonly calm: boolean, private readonly emit: (event: PlaybackEvent) => void) {
    this.track = trackFor(level.boarding, level.places)
    this.people = state.people
    this.loop = [...state.loop]
    this.next = state.next
    this.coins = state.coins
    this.sides = joinSides(level.lines)
    this.usedSides = level.lines.length > 1 ? ['left', 'right'] : ['right']
    const waiting = new Set(this.loop)
    const boarded = this.people.map((_, index) => index).filter((index) => index < this.next && !waiting.has(index))
    this.homes = state.vehicles.map(({ x, z, angle }) => ({ x, z, angle }))
    this.vehicles = state.vehicles.map((vehicle, id): VehicleView => ({
      id,
      kind: vehicle.kind,
      stage: vehicle.status,
      space: vehicle.space,
      ...(vehicle.space === null ? { x: vehicle.x, z: vehicle.z, angle: vehicle.angle } : parkedPose(vehicle.kind, vehicle.space)),
      lift: 0,
      lean: 0,
      emerged: vehicle.status === 'garage' ? 0 : 1,
      garage: vehicle.garage ?? null,
      seated: [],
    }))
    for (const repair of state.repairs) Object.assign(this.addTruck(repair), { stage: 'parked', space: repair.space, ...parkedPose('truck', repair.space) })
    // Anyone of the right color will do: a saved game does not record who took which seat.
    state.vehicles.forEach((vehicle, id) => {
      vehicle.riders.forEach((rider, seat) => {
        const found = boarded.findIndex((person) => this.people[person] === rider)
        this.vehicles[id]!.seated.push({ person: boarded.splice(found, 1)[0]!, seat, since: -1 })
      })
    })
    this.left = this.people.length - this.next + this.loop.filter((place) => place !== null).length
    this.placePeople(0)
  }

  /** Queues a settled move. `state` is the game after it. */
  play(move: Move, outcome: 'playing' | 'won' | 'jammed'): void {
    for (const { vehicle, space } of move.arrivals) {
      // It may still be rolling back from a bump, and waits a little higher so the tap shows at once.
      Object.assign(this.vehicles[vehicle]!, this.homes[vehicle], { stage: 'queued', lift: QUEUED_LIFT })
      this.trips.push({ vehicle, space, towed: move.towed })
      this.emit({ type: 'chosen', vehicle })
    }
    for (const { person, vehicle } of move.rides) this.rides.set(person, vehicle)
    if (move.call) {
      this.trips.push({ vehicle: this.addTruck(move.call).id, space: move.call.space, towed: false })
      this.emit({ type: 'chosen', vehicle: move.call.vehicle })
    }
    for (const vehicle of move.repaired) {
      this.doneTrucks.add(this.trucks.get(vehicle)!)
      this.emit({ type: 'repaired', vehicle })
    }
    this.expect(outcome)
  }

  private addTruck({ vehicle }: Call): VehicleView {
    const truck: VehicleView = { id: this.vehicles.length, kind: 'truck', stage: 'queued', space: null, ...TRUCK_START, lift: 0, lean: 0, emerged: 1, garage: null, seated: [] }
    this.vehicles.push(truck)
    this.trucks.set(vehicle, truck.id)
    return truck
  }

  /** Tells the playback how the game stands once everything queued has been shown. */
  expect(outcome: 'playing' | 'won' | 'jammed'): void {
    this.ending = outcome === 'playing' ? null : outcome
    this.finished = false
  }

  /** Rolls a blocked vehicle up to whatever is in its way and back. */
  bump(convoy: readonly number[]): void {
    if (this.effects.length > 6) return
    const inLot = this.vehicles.filter(({ stage, id }) => (stage === 'lot' || stage === 'queued') && !convoy.includes(id))
    const { garages } = this
    const reach = (id: number): { distance: number, hit: number | null } => {
      const { kind } = this.vehicles[id]!
      for (let distance = 0; distance < 12; distance += 0.04) {
        const box = footprint({ kind, ...advance(this.homes[id]!, distance) }, -0.04)
        const other = inLot.find((view) => overlaps(box, footprint(view, -0.04)))
        if (other) return { distance, hit: other.id }
        if (garages.some(({ front }) => front.garage !== this.vehicles[id]!.garage && overlaps(box, garageBox(front)))) return { distance, hit: null }
      }
      return { distance: 0, hit: null }
    }
    const { distance, hit } = convoy.map(reach).filter((found) => found.distance > 0).sort((a, b) => a.distance - b.distance)[0] ?? { distance: 0.05, hit: null }
    const roll = this.calm ? 0 : Math.max(0.05, distance - 0.04)
    const homes = convoy.map((id) => ({ view: this.vehicles[id]!, home: this.homes[id]! }))
    this.effects.push({
      time: 0,
      duration: 0.26 + roll * 0.08,
      apply: (progress) => {
        const part = progress < 0.42 ? ease(progress / 0.42) : 1 - ease((progress - 0.42) / 0.58)
        for (const { view, home } of homes) if (view.stage === 'lot') Object.assign(view, progress < 1 ? advance(home, roll * part) : home)
      },
    })
    if (hit === null) return
    const struck = this.vehicles[hit]!
    this.effects.push({
      time: -(0.11 + roll * 0.034),
      duration: 0.4,
      apply: (progress) => { struck.lean = this.calm || progress >= 1 ? 0 : Math.sin(progress * Math.PI * 4) * 4 * (1 - progress) },
    })
    this.emit({ type: 'honked', vehicle: hit })
  }

  /** A small jump on the spot: the way is clear, but there is nowhere to go. */
  hop(id: number): void {
    const view = this.vehicles[id]!
    if (!this.calm) this.effects.push({ time: 0, duration: 0.28, apply: (progress) => { if (view.stage === 'lot') view.lift = Math.sin(Math.PI * Math.min(1, progress)) * 0.22 } })
    this.emit({ type: 'honked', vehicle: id })
  }

  /** Garages with vehicles left, and how many are still inside. */
  get garages(): { front: VehicleView, inside: number }[] {
    const standing = new Map<number, { front: VehicleView, inside: number }>()
    for (const view of this.vehicles) {
      if (view.garage === null || view.stage === 'moving' || view.stage === 'parked' || view.stage === 'gone') continue
      const garage = standing.get(view.garage)
      if (garage) garage.inside++
      else standing.set(view.garage, { front: view, inside: view.emerged ? 0 : 1 })
    }
    return [...standing.values()]
  }

  /** Seconds played, for things that move on their own. It stands still under reduced motion. */
  get clock(): number {
    return this.calm ? 0 : this.time
  }

  get isQuiet(): boolean {
    const gap = this.next < this.people.length && this.loop.includes(null)
    return !gap && !this.trips.length && !this.journeys.length && !this.flights.length && !this.loop.some((person) => this.canBoard(person))
  }

  step(seconds: number): void {
    this.time += seconds
    this.playEffects(seconds)
    this.moveVehicles()
    this.boardPeople(seconds)
    this.landFlights(seconds)
    this.sendOff()
    this.startTrips()
    this.placePeople(seconds)
    this.finish()
  }

  // Vehicles

  private playEffects(seconds: number): void {
    for (const effect of this.effects) {
      effect.time += seconds
      if (effect.time >= 0) effect.apply(Math.min(1, effect.time / effect.duration))
    }
    this.effects = this.effects.filter((effect) => effect.time < effect.duration)
  }

  private moveVehicles(): void {
    const arrived: Journey[] = []
    for (const journey of this.journeys) {
      const { motion, vehicle } = journey
      const progress = Math.min(1, (this.time - motion.start) / motion.duration)
      Object.assign(this.vehicles[vehicle]!, { lift: 0, ...motion.at(progress) })
      if (progress === 1) arrived.push(journey)
    }
    this.journeys = this.journeys.filter((journey) => !arrived.includes(journey))
    for (const journey of arrived) journey.done()
  }

  /** `waiting` are vehicles in the lot that were tapped earlier and have not left yet. */
  private canStart(motion: Motion, space: number | null, id: number, flying: boolean, waiting: readonly VehicleView[] = []): boolean {
    const inSpace = this.vehicles.filter((view) => space !== null && view.space === space && view.id !== id && view.stage !== 'gone')
    if (this.calm || flying) return inSpace.length === 0
    // Someone on the way to the same space goes first, even if this vehicle would get there sooner.
    if (this.journeys.some((journey) => journey.motion.stays && inSpace.some((view) => view.id === journey.vehicle))) return false
    // The rules already found the way out of the lot clear, and leaving a space only passes behind its neighbors.
    const parked = space === null ? [] : inSpace.filter(({ stage }) => stage === 'parked')
    return wayIsClear(motion, this.journeys.map((journey) => journey.motion), [...parked, ...waiting])
  }

  /**
   * Starts every trip that can go. One that has to wait for its space does not hold up the others,
   * but nobody overtakes for the same space or drives through a vehicle that is still waiting.
   */
  private startTrips(): void {
    const waiting: Trip[] = []
    for (const trip of this.trips) {
      if (waiting.some(({ space }) => space === trip.space) || !this.startTrip(trip, waiting.map(({ vehicle }) => this.vehicles[vehicle]!))) waiting.push(trip)
    }
    this.trips = waiting
  }

  private startTrip({ space, towed: flying, vehicle }: Trip, waiting: readonly VehicleView[]): boolean {
    const view = this.vehicles[vehicle]!
    if (view.emerged < 1) return false
    const planned = view.kind === 'truck' ? callIn(space, this.time) : (flying ? towed : arrive)(this.homes[vehicle]!, view.kind, space, this.time)
    const motion = this.calm ? jump(planned) : planned
    if (!this.canStart(motion, space, vehicle, flying, waiting)) return false
    view.stage = 'moving'
    view.space = space
    view.lift = 0
    this.emit({ type: 'left-lot', vehicle, towed: flying })
    this.journeys.push({ vehicle, motion, done: () => {
      view.stage = 'parked'
      this.emit({ type: 'parked', vehicle })
    } })
    this.openGarage(view)
    return true
  }

  /** Brings the next vehicle of a garage into the doorway behind the one that just left. */
  private openGarage(front: VehicleView): void {
    const behind = front.garage === null ? undefined : this.vehicles.find((view) => view.garage === front.garage && view.emerged === 0)
    if (!behind) return
    if (behind.stage === 'garage') behind.stage = 'lot'
    this.effects.push({ time: this.calm ? 0 : -0.2, duration: this.calm ? 0.01 : 0.3, apply: (progress) => { behind.emerged = ease(progress) } })
  }

  private sendOff(): void {
    // Once everyone has a ride, part-filled vehicles leave too.
    const goingHome = this.ending === 'won' && this.left === 0 && !this.flights.length && !this.trips.length
    for (const view of this.vehicles) {
      if (view.stage !== 'parked') continue
      const full = view.kind !== 'truck' && view.seated.length === VEHICLES[view.kind].seats
      if (!full && !goingHome && !this.doneTrucks.has(view.id)) continue
      const planned = leave(view.kind, view.space!, this.time)
      const motion = this.calm ? jump(planned) : planned
      if (!this.canStart(motion, null, view.id, false)) continue
      view.stage = 'moving'
      this.journeys.push({ vehicle: view.id, motion, done: () => {
        view.stage = 'gone'
        view.space = null
      } })
      if (!full) continue
      const coins = view.kind === 'limo' ? VIP_TIP : VEHICLE_FARE
      this.coins += coins
      this.emit({ type: 'paid', vehicle: view.id, coins })
    }
  }

  // People

  private canBoard(person: number | null): boolean {
    const ride = person === null ? undefined : this.rides.get(person)
    return ride !== undefined && this.vehicles[ride]!.stage === 'parked'
  }

  private boardPeople(seconds: number): void {
    if (this.track && !this.calm) {
      this.walk(this.track, seconds)
      return
    }
    this.lastBoarding += seconds
    const place = this.loop.findIndex((person) => this.canBoard(person))
    if (place >= 0 && this.lastBoarding >= DIRECT_GAP) this.board(place)
    this.loop.forEach((person, index) => { if (person === null) this.join(index) })
  }

  /** People stroll while they wait, and hurry when someone can board or a place is empty. */
  private walk(track: Track, seconds: number): void {
    const { places } = track
    const hurry = this.loop.some((person) => this.canBoard(person))
    const wanted = hurry ? HURRY : this.next < this.people.length && this.loop.includes(null) ? REFILL : STROLL
    this.pace += (wanted - this.pace) * Math.min(1, seconds * 14)
    this.turn += this.pace * seconds
    this.lastBoarding += seconds
    // People board from the front of the loop and join at its ends, so a run of one color pours straight in.
    const end = loopEnd(track)
    this.loop.forEach((_, place) => {
      const at = (((place + this.turn) % places) + places) % places
      const side = at <= end ? 'left' : at >= places - end ? 'right' : null
      if (!side) return
      if (this.canBoard(this.loop[place]!) && this.lastBoarding >= DIRECT_GAP) this.board(place)
      if (this.loop[place] === null && this.sides[this.next] === side) this.join(place)
    })
  }

  private join(place: number): void {
    if (this.next < this.people.length) this.loop[place] = this.next++
  }

  private board(place: number): void {
    const person = this.loop[place]!
    const vehicle = this.rides.get(person)!
    const view = this.vehicles[vehicle]!
    const spot = this.spots[person] ?? { x: view.x, z: SIDEWALK.front }
    const seat = view.seated.length + this.flights.filter((flight) => flight.vehicle === vehicle).length
    this.loop[place] = null
    this.lastBoarding = 0
    this.left--
    this.flights.push({ person, vehicle, seat, from: { ...spot }, time: 0, duration: this.calm ? 0 : 0.2 + Math.abs(spot.x - view.x) * 0.04 })
  }

  private landFlights(seconds: number): void {
    for (const flight of this.flights) {
      flight.time += seconds
      if (flight.time < flight.duration) continue
      this.vehicles[flight.vehicle]!.seated.push({ person: flight.person, seat: flight.seat, since: this.time })
      this.emit({ type: 'boarded', vehicle: flight.vehicle, seat: flight.seat })
    }
    this.flights = this.flights.filter((flight) => flight.time < flight.duration)
  }

  private placePeople(seconds: number): void {
    const crowd: PersonView[] = []
    const { track } = this
    const add = (person: number, point: Point, y: number, facing: number, scale: number): void => {
      crowd.push({ person, rider: this.people[person]!, x: point.x, z: point.z, y, facing, scale })
    }
    const stroll = (person: number, goal: Point, speed: (distance: number) => number): Point & { moving: boolean, facing: number } => {
      const spot = this.spots[person] ?? { ...goal }
      this.spots[person] = spot
      const dx = goal.x - spot.x
      const dz = goal.z - spot.z
      const distance = Math.hypot(dx, dz)
      const part = this.calm || distance < 0.001 ? 1 : Math.min(1, seconds * speed(distance) / distance)
      spot.x += dx * part
      spot.z += dz * part
      return { ...spot, moving: !this.calm && distance > 0.02, facing: Math.atan2(dx, dz) }
    }
    const bounce = (rate: number, person: number, height: number): number => (this.calm ? 0 : Math.abs(Math.sin(this.time * rate + person)) * height)
    const ground = SIDEWALK.height
    const strictFront = track ? null : this.loop[0] ?? null

    if (track) {
      this.loop.forEach((person, place) => {
        if (person === null) return
        const distance = (place + this.turn) * track.length / track.places
        const goal = trackPoint(track, distance)
        const ahead = trackPoint(track, distance + 0.1)
        const at = stroll(person, goal, () => this.pace * track.length / track.places + 5)
        add(person, at, ground + bounce(5 + this.pace, person, 0.06), Math.atan2(ahead.x - goal.x, ahead.z - goal.z), this.people[person] === 'vip' ? 1.6 : 1.42)
      })
    } else if (strictFront !== null) {
      const at = stroll(strictFront, linePoint(null, 'right', 0), (distance) => Math.max(3.2, distance * 9))
      add(strictFront, at, ground + bounce(5, 0, this.canBoard(strictFront) ? 0 : 0.14), 0, 1.4)
    }
    const shown = { left: 0, right: track ? 0 : 1 }
    const capacity = lineCapacity(track)
    for (let person = this.next; person < this.people.length && Math.min(...this.usedSides.map((side) => shown[side])) < capacity; person++) {
      const side = this.sides[person]!
      const rank = shown[side]++
      if (rank >= capacity) continue
      const at = stroll(person, linePoint(track, side, rank), (distance) => Math.max(3.2, distance * 9))
      add(person, at, ground + (at.moving ? bounce(16, person, 0.07) : 0), at.moving ? at.facing : 0, this.people[person] === 'vip' ? 1.35 : 1.16)
    }
    for (const { duration, from, person, seat, time, vehicle } of this.flights) {
      const view = this.vehicles[vehicle]!
      const to = seatPoint(view.kind as VehicleKind, seat, view)
      const u = duration ? time / duration : 1
      add(person, { x: from.x + (to.x - from.x) * u, z: from.z + (to.z - from.z) * u }, ground + (to.height - 0.36 - ground) * u + Math.sin(u * Math.PI) * 0.9, Math.atan2(to.x - from.x, to.z - from.z), 1.1)
    }
    for (const view of this.vehicles) {
      if (view.stage === 'gone' || view.kind === 'truck') continue
      for (const { person, seat, since } of view.seated) {
        const at = seatPoint(view.kind, seat, view)
        const settled = Math.min(1, (this.time - since) / 0.18)
        add(person, at, at.height - 0.36 + view.lift, (90 - view.angle) * Math.PI / 180, 1.08 + (this.calm ? 0 : Math.sin(settled * Math.PI) * 0.35))
      }
    }
    this.crowd = crowd
    const upNext = track ? this.next : strictFront
    this.upNext = (this.usedSides.length > 1 || !track) && upNext !== null ? this.spots[upNext] ?? null : null
  }

  private finish(): void {
    if (this.finished || !this.ending || !this.isQuiet) return
    if (this.ending === 'won' && this.vehicles.some(({ stage }) => stage === 'parked')) return
    this.finished = true
    this.emit({ type: 'finished', outcome: this.ending })
  }
}
