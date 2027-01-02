import { footprint, garageBox, overlaps, wayOut } from './geometry'
import {
  type GameState,
  type Level,
  type Repair,
  REPAIR_MOVES,
  type Rider,
  STARTING_SPACES,
  TOWS_PER_LEVEL,
  UNLOCK_PRICES,
  type Vehicle,
  VEHICLE_FARE,
  VEHICLES,
  VIP_SPACE,
  VIP_TIP,
} from './types'

/** Lines take turns, starting with the first. When one runs out, the other keeps going. */
export function joinOrder(lines: Level['lines']): Rider[] {
  const people: Rider[] = []
  for (let index = 0; lines.some((line) => index < line.length); index++) {
    for (const line of lines) {
      const person = line[index]
      if (person !== undefined) people.push(person)
    }
  }
  return people
}

export function startLevel(level: Level, coins = 0): GameState {
  const doorways = new Set<number>()
  const vehicles = level.vehicles.map((vehicle): Vehicle => {
    const inside = vehicle.garage !== undefined && doorways.has(vehicle.garage)
    if (vehicle.garage !== undefined) doorways.add(vehicle.garage)
    return { ...vehicle, status: inside ? 'garage' : 'lot', riders: [], space: null, arrival: 0 }
  })
  const state: GameState = {
    vehicles,
    spaces: Array.from({ length: 1 + STARTING_SPACES + UNLOCK_PRICES.length }, (_, index) => ({ open: index <= STARTING_SPACES, vehicle: null, freed: 0 })),
    people: joinOrder(level.lines),
    next: 0,
    loop: Array.from({ length: level.places }, () => null),
    arrivals: 0,
    coins,
    unlocked: 0,
    tows: TOWS_PER_LEVEL,
    repairs: [],
  }
  fillLoop(state)
  return state
}

export function copyState(state: GameState): GameState {
  return {
    ...state,
    vehicles: state.vehicles.map((vehicle) => ({ ...vehicle, riders: [...vehicle.riders] })),
    spaces: state.spaces.map((space) => ({ ...space })),
    people: [...state.people],
    loop: [...state.loop],
    repairs: state.repairs.map((repair) => ({ ...repair })),
  }
}

// Leaving the lot

/** The vehicle and whatever is chained to it, leader first. */
export function convoyOf(state: GameState, id: number): number[] {
  const leader = state.vehicles.findIndex((vehicle) => vehicle.trailer === id)
  const front = leader < 0 ? id : leader
  const trailer = state.vehicles[front]!.trailer
  return trailer === undefined ? [front] : [front, trailer]
}

/** A garage stands until its last vehicle has left. */
function garagesStanding(state: GameState): Vehicle[] {
  const seen = new Set<number>()
  return state.vehicles.filter((vehicle) => {
    if (vehicle.garage === undefined || vehicle.status !== 'lot' || seen.has(vehicle.garage)) return false
    seen.add(vehicle.garage)
    return true
  })
}

export function pathIsClear(state: GameState, id: number): boolean {
  const convoy = convoyOf(state, id)
  return convoy.every((member) => {
    const vehicle = state.vehicles[member]!
    const path = wayOut(vehicle)
    return !state.vehicles.some((other, index) => other.status === 'lot' && !convoy.includes(index) && overlaps(path, footprint(other)))
      && !garagesStanding(state).some((front) => front.garage !== vehicle.garage && overlaps(path, garageBox(front)))
  })
}

/** Open, with neither a vehicle nor the repair truck in it. */
export function isFree(state: GameState, space: number): boolean {
  const { open, vehicle } = state.spaces[space]!
  return open && vehicle === null && !state.repairs.some((repair) => repair.space === space)
}

/**
 * The spaces a vehicle and its convoy would take, or null when there is not enough room. The space
 * that has been free longest goes first. On screen the last one may still be filling up, and a
 * vehicle sent there would have to wait for it.
 */
function spacesFor(state: GameState, convoy: readonly number[]): number[] | null {
  const taken = new Set<number>()
  for (const id of convoy) {
    const limo = state.vehicles[id]!.kind === 'limo'
    const free = state.spaces.flatMap((_, index) => (isFree(state, index) && !taken.has(index) && (index === VIP_SPACE) === limo ? [index] : []))
    if (!free.length) return null
    taken.add(free.reduce((best, index) => (state.spaces[index]!.freed < state.spaces[best]!.freed ? index : best)))
  }
  return [...taken]
}

/** The vehicle a blocked one would run into first, or null when its way is clear. */
export function blockerOf(state: GameState, id: number): number | null {
  const convoy = convoyOf(state, id)
  const garages = garagesStanding(state)
  const inWay = convoy.flatMap((member) => {
    const vehicle = state.vehicles[member]!
    const path = wayOut(vehicle)
    return state.vehicles.flatMap((other, index) => (other.status === 'lot' && !convoy.includes(index)
      && (overlaps(path, footprint(other)) || (garages.includes(other) && other.garage !== vehicle.garage && overlaps(path, garageBox(other))))
      ? [{ index, distance: Math.hypot(other.x - vehicle.x, other.z - vehicle.z) }]
      : []))
  })
  return inWay.sort((a, b) => a.distance - b.distance)[0]?.index ?? null
}

export function hasRoom(state: GameState, id: number): boolean {
  return spacesFor(state, convoyOf(state, id)) !== null
}

/** Its way is clear and it starts, so all it needs is a space. */
function canDrive(state: GameState, id: number): boolean {
  return state.vehicles[id]?.status === 'lot' && !convoyOf(state, id).some((member) => isBroken(state.vehicles[member]!)) && pathIsClear(state, id)
}

export function canSend(state: GameState, id: number): boolean {
  return canDrive(state, id) && hasRoom(state, id)
}

/** Call it only when `spacesFor` finds room. */
function park(state: GameState, convoy: readonly number[]): void {
  const spaces = spacesFor(state, convoy)!
  convoy.forEach((id, index) => {
    const vehicle = state.vehicles[id]!
    vehicle.status = 'parked'
    vehicle.space = spaces[index]!
    vehicle.arrival = ++state.arrivals
    delete vehicle.trailer
    state.spaces[spaces[index]!]!.vehicle = id
    const behind = state.vehicles.find((other) => vehicle.garage !== undefined && other.garage === vehicle.garage && other.status === 'garage')
    if (behind) behind.status = 'lot'
  })
  state.vehicles.forEach((vehicle, id) => {
    if (vehicle.tarp && (vehicle.status === 'parked' || (vehicle.status === 'lot' && pathIsClear(state, id)))) vehicle.tarp = false
  })
}

/** Drives a vehicle, with its convoy, to the curb. Returns false and changes nothing when it cannot go. */
export function send(state: GameState, id: number): boolean {
  if (!canSend(state, id)) return false
  park(state, convoyOf(state, id))
  passMove(state)
  return true
}

// Breakdowns

export function isBroken(vehicle: Vehicle): boolean {
  return vehicle.status === 'lot' && vehicle.breakdown === 0
}

export function repairOf(state: GameState, id: number): Repair | null {
  return state.repairs.find(({ vehicle }) => vehicle === id) ?? null
}

/** The truck can reach a vehicle that is blocked, but needs a space to work from. */
export function canRepair(state: GameState, id: number): boolean {
  const vehicle = state.vehicles[id]
  return vehicle !== undefined && isBroken(vehicle) && !repairOf(state, id) && spacesFor(state, [id]) !== null
}

/** Calls the repair truck. Calling it is not a move, so the countdowns stand still. */
export function callRepair(state: GameState, id: number): boolean {
  if (!canRepair(state, id)) return false
  state.repairs.push({ vehicle: id, space: spacesFor(state, [id])![0]!, left: REPAIR_MOVES })
  return true
}

function endRepair(state: GameState, repair: Repair): void {
  delete state.vehicles[repair.vehicle]!.breakdown
  state.spaces[repair.space]!.freed = state.arrivals
  state.repairs = state.repairs.filter((other) => other !== repair)
}

/** Every vehicle sent or towed brings repairs closer to done, and the other vehicles closer to breaking down. */
function passMove(state: GameState): void {
  for (const vehicle of state.vehicles) if (vehicle.status === 'lot' && vehicle.breakdown) vehicle.breakdown--
  for (const repair of [...state.repairs]) if (--repair.left === 0) endRepair(state, repair)
}

/** What a tap does: a vehicle that broke down gets the repair truck, and any other is sent out. */
export function canTap(state: GameState, id: number): boolean {
  return canSend(state, id) || canRepair(state, id)
}

export function tap(state: GameState, id: number): boolean {
  return callRepair(state, id) || send(state, id)
}

/** Lifts one vehicle out, blocked or broken down or not, and unhooks it from any convoy. */
export function tow(state: GameState, id: number): boolean {
  if (state.tows < 1 || state.vehicles[id]?.status !== 'lot' || !spacesFor(state, [id])) return false
  const leader = state.vehicles.find((vehicle) => vehicle.trailer === id)
  if (leader) delete leader.trailer
  state.tows--
  const repair = repairOf(state, id)
  if (repair) endRepair(state, repair)
  delete state.vehicles[id]!.breakdown
  park(state, [id])
  passMove(state)
  return true
}

export function unlockPrice(state: GameState): number | null {
  return UNLOCK_PRICES[state.unlocked] ?? null
}

/** Opens the next locked space for the rest of this level. */
export function unlockSpace(state: GameState): boolean {
  const price = unlockPrice(state)
  if (price === null || state.coins < price) return false
  state.coins -= price
  state.spaces[1 + STARTING_SPACES + state.unlocked]!.open = true
  state.unlocked++
  return true
}

// Boarding

function matchFor(state: GameState, person: Rider): number | null {
  let match: number | null = null
  let taxi: number | null = null
  const earlier = (id: number, than: number | null): boolean => than === null || state.vehicles[id]!.arrival < state.vehicles[than]!.arrival
  for (const { vehicle: id } of state.spaces) {
    if (id === null) continue
    const vehicle = state.vehicles[id]!
    if (vehicle.riders.length >= VEHICLES[vehicle.kind].seats) continue
    if ((person === 'vip' ? vehicle.kind === 'limo' : vehicle.color === person) && earlier(id, match)) match = id
    if (person !== 'vip' && vehicle.kind === 'taxi' && earlier(id, taxi)) taxi = id
  }
  return match ?? taxi
}

/**
 * The vehicle that the person in this place may board now. A taxi only takes whoever has waited
 * longest without a ride, so the moment people pass the gate never changes how a level plays out.
 */
export function rideFor(state: GameState, place: number): number | null {
  const person = state.loop[place]
  if (person === null || person === undefined) return null
  const ride = matchFor(state, state.people[person]!)
  if (ride === null || state.vehicles[ride]!.kind !== 'taxi') return ride
  const waitedLonger = state.loop.some((other) => {
    if (other === null || other >= person) return false
    const otherRide = matchFor(state, state.people[other]!)
    return otherRide !== null && state.vehicles[otherRide]!.kind === 'taxi'
  })
  return waitedLonger ? null : ride
}

/** Moves one person from the loop into their ride. */
export function board(state: GameState, place: number): number | null {
  const ride = rideFor(state, place)
  if (ride === null) return null
  state.vehicles[ride]!.riders.push(state.people[state.loop[place]!]!)
  state.loop[place] = null
  return ride
}

/** The next person in line takes an empty place. */
export function join(state: GameState, place: number): boolean {
  if (state.loop[place] !== null || state.next >= state.people.length) return false
  state.loop[place] = state.next++
  return true
}

export function fillLoop(state: GameState): void {
  state.loop.forEach((_, place) => join(state, place))
}

export function isFull(vehicle: Vehicle): boolean {
  return vehicle.status === 'parked' && vehicle.riders.length === VEHICLES[vehicle.kind].seats
}

/** Sends a full vehicle on its way and frees its space. Returns the coins it paid. */
export function depart(state: GameState, id: number): number {
  const vehicle = state.vehicles[id]!
  if (!isFull(vehicle)) return 0
  const paid = vehicle.kind === 'limo' ? VIP_TIP : VEHICLE_FARE
  Object.assign(state.spaces[vehicle.space!]!, { vehicle: null, freed: state.arrivals })
  vehicle.space = null
  vehicle.status = 'gone'
  state.coins += paid
  return paid
}

/**
 * Plays out all boarding and departures at once. `pick` chooses who goes first; the outcome is the same.
 * `onBoard` hears which vehicle each person takes, as an index into `people`.
 */
export function settle(state: GameState, pick: (choices: number) => number = () => 0, onBoard?: (person: number, vehicle: number) => void): void {
  for (;;) {
    fillLoop(state)
    const ready = state.loop.flatMap((_, place) => (rideFor(state, place) === null ? [] : [place]))
    if (!ready.length) {
      // With nothing left to drive, no move would ever finish the repair, so nobody has to wait for it.
      while (state.repairs.length && !state.vehicles.some((_, id) => canDrive(state, id))) endRepair(state, state.repairs[0]!)
      return
    }
    const place = ready[pick(ready.length)]!
    const person = state.loop[place]!
    const ride = board(state, place)!
    onBoard?.(person, ride)
    depart(state, ride)
  }
}

// Endings

export function peopleLeft(state: GameState): number {
  return state.people.length - state.next + state.loop.filter((person) => person !== null).length
}

/** Nobody can join or board until another vehicle arrives. */
export function isWaiting(state: GameState): boolean {
  const gap = state.next < state.people.length && state.loop.includes(null)
  return !gap && !state.vehicles.some(isFull) && state.loop.every((_, place) => rideFor(state, place) === null)
}

/** `jammed` means that nothing can move without an undo, a tow or another space. */
export function outcome(state: GameState): 'playing' | 'won' | 'jammed' {
  if (peopleLeft(state) === 0) return 'won'
  return isWaiting(state) && !state.vehicles.some((_, id) => canTap(state, id)) ? 'jammed' : 'playing'
}

/** Three stars without help; each opened space or tow costs one, down to one star. */
export function starsFor(state: GameState): 1 | 2 | 3 {
  const help = state.unlocked + TOWS_PER_LEVEL - state.tows
  return help === 0 ? 3 : help === 1 ? 2 : 1
}
