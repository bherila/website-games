/**
 * Builds the campaign. Only `scripts/parking-pickup/generate-levels.mjs` runs this; the game ships its output.
 *
 * Vehicles only ever drive straight out, so who blocks whom is fixed when the lot is laid. A lot can
 * be cleared exactly when that graph has no cycle, which `layLot` keeps true as it adds each unit.
 * `planPeople` then plays a random legal order and invents the people to suit it, so every level is
 * born with a solution.
 */
import { advance, type Box, footprint, garageBox, insideLot, overlaps, wayOut } from '../engine/geometry'
import { canSend, isWaiting, joinOrder, peopleLeft, rideFor, send, settle, startLevel } from '../engine/rules'
import { carefulPlayer, type Random, replay, seededRandom, winRate } from '../engine/solver'
import { type Boarding, COLORS, type GameState, type Level, type LevelVehicle, LOT, type RideColor, type Rider, type VehicleKind, VEHICLES } from '../engine/types'

export interface LevelPlan {
  boarding: Boarding
  places: number
  colors: number
  cars: number
  vans: number
  buses: number
  taxis?: number
  limo?: boolean
  tarps?: number
  /** Vehicles in each garage. */
  garages?: number[]
  /** Chained pairs of cars. */
  convoys?: number
  /** Share of games that random tapping should win. */
  random: number
  /** Longest run of one color in a line. */
  run?: number
}

type Unit = { vehicles: LevelVehicle[], solid: Box[], paths: Box[] }

const round = (value: number): number => Math.round(value * 100) / 100
const chance = <T>(items: readonly T[], random: Random): T => items[Math.floor(random() * items.length)]!

function unitAt(kinds: readonly VehicleKind[], join: 'garage' | 'convoy' | null, pose: { x: number, z: number, angle: number }): Unit {
  const at = (kind: VehicleKind, where = pose): LevelVehicle => ({ kind, color: null, x: round(where.x), z: round(where.z), angle: pose.angle })
  if (join === 'convoy') {
    const gap = (VEHICLES[kinds[0]!].length + VEHICLES[kinds[1]!].length) / 2 + 0.16
    const vehicles = [at(kinds[0]!, advance(pose, gap / 2)), at(kinds[1]!, advance(pose, -gap / 2))]
    // The chain counts as solid, so nothing parks across it.
    const { length: _, ...box } = footprint(at(kinds[0]!))
    return { vehicles, solid: [{ ...box, length: gap + VEHICLES[kinds[0]!].length }], paths: [wayOut(vehicles[1]!)] }
  }
  const vehicles = kinds.map((kind) => at(kind))
  return { vehicles, solid: [footprint(vehicles[0]!), ...(join === 'garage' ? [garageBox(vehicles[0]!)] : [])], paths: [wayOut(vehicles[0]!)] }
}

const grow = (box: Box, margin: number): Box => ({ ...box, length: box.length + margin * 2, width: box.width + margin * 2 })
const touches = (a: readonly Box[], b: readonly Box[], margin = 0): boolean => a.some((one) => b.some((other) => overlaps(grow(one, margin), grow(other, margin))))

function canClear(blockers: ReadonlySet<number>[]): boolean {
  const left = new Set(blockers.keys())
  for (let moved = true; moved;) {
    moved = false
    for (const unit of left) {
      if (![...blockers[unit]!].some((other) => left.has(other))) {
        left.delete(unit)
        moved = true
      }
    }
  }
  return left.size === 0
}

function layLot(plan: LevelPlan, random: Random): { units: Unit[], blockers: Set<number>[] } | null {
  const wanted: { kinds: VehicleKind[], join: 'garage' | 'convoy' | null }[] = [
    ...Array.from({ length: plan.convoys ?? 0 }, () => ({ kinds: ['car', 'car'] as VehicleKind[], join: 'convoy' as const })),
    ...(plan.garages ?? []).map((count) => ({ kinds: Array.from({ length: count }, (): VehicleKind => 'car'), join: 'garage' as const })),
    ...([
      ...Array.from({ length: plan.buses }, () => 'bus'),
      ...(plan.limo ? ['limo'] : []),
      ...Array.from({ length: plan.vans }, () => 'van'),
      ...Array.from({ length: plan.cars }, () => 'car'),
      ...Array.from({ length: plan.taxis ?? 0 }, () => 'taxi'),
    ] as VehicleKind[]).map((kind) => ({ kinds: [kind], join: null })),
  ]
  const units: Unit[] = []
  let blockers: Set<number>[] = []
  const slant = chance([0, 45, -45], random)
  for (const { kinds, join } of wanted) {
    let best: { unit: Unit, blockers: Set<number>[], score: number } | null = null
    for (let attempt = 0; attempt < 420; attempt++) {
      const angle = ((random() < 0.65 ? slant : chance([0, 45], random)) + 90 * Math.floor(random() * 4) + 360) % 360
      const unit = unitAt(kinds, join, { x: LOT.left + random() * (LOT.right - LOT.left), z: LOT.back + random() * (LOT.front - LOT.back), angle })
      if (!unit.solid.every(insideLot) || units.some((other) => touches(unit.solid, other.solid, 0.05))) continue
      const own = new Set(units.flatMap((other, index) => (touches(unit.paths, other.solid) ? [index] : [])))
      const next = [...units.map((other, index) => (touches(other.paths, unit.solid) ? new Set([...blockers[index]!, units.length]) : blockers[index]!)), own]
      if (!canClear(next)) continue
      const added = next.reduce((sum, set) => sum + set.size, 0) - blockers.reduce((sum, set) => sum + set.size, 0)
      const neighbours = units.filter((other) => touches(unit.solid, other.solid, 0.22)).length
      // Snug, but with enough free vehicles that every move is a real choice.
      const score = neighbours * 2 - added * 0.9 + random() * 2
      if (!best || score > best.score) best = { unit, blockers: next, score }
    }
    if (!best) return null
    units.push(best.unit)
    blockers = best.blockers
  }
  return { units, blockers }
}

function flatten(units: readonly Unit[]): { vehicles: LevelVehicle[], members: number[][] } {
  const vehicles: LevelVehicle[] = []
  let garages = 0
  const members = units.map((unit) => {
    const first = vehicles.length
    const convoy = unit.vehicles.length > 1 && unit.solid.length === 1
    const garage = unit.vehicles.length > 1 && !convoy ? garages++ : null
    unit.vehicles.forEach((vehicle, index) => vehicles.push({ ...vehicle, ...(garage === null ? {} : { garage }), ...(convoy && index === 0 ? { trailer: first + 1 } : {}) }))
    return unit.vehicles.map((_, index) => first + index)
  })
  return { vehicles, members }
}

function legalOrder(blockers: readonly ReadonlySet<number>[], members: readonly number[][], vehicles: readonly LevelVehicle[], random: Random): number[] {
  const left = new Map(members.map((ids, unit) => [unit, [...ids]]))
  const order: number[] = []
  while (left.size) {
    const unit = chance([...left.keys()].filter((candidate) => ![...blockers[candidate]!].some((other) => left.has(other))), random)
    const waiting = left.get(unit)!
    const id = waiting.shift()!
    order.push(id)
    if (vehicles[id]!.trailer !== undefined || !waiting.length) left.delete(unit)
  }
  return order
}

function colorVehicles(vehicles: LevelVehicle[], order: readonly number[], colors: number, random: Random): void {
  const recent: RideColor[] = []
  for (const id of order.flatMap((leader) => [leader, ...(vehicles[leader]!.trailer === undefined ? [] : [vehicles[leader]!.trailer!])])) {
    const vehicle = vehicles[id]!
    if (vehicle.kind === 'taxi' || vehicle.kind === 'limo') continue
    vehicle.color = chance(COLORS.slice(0, colors).filter((color) => !recent.slice(-Math.min(3, colors - 1)).includes(color)), random)
    recent.push(vehicle.color)
  }
}

/** Plays `order` and adds each person as they are needed, along with some who have to wait. */
function planPeople(plan: LevelPlan, vehicles: readonly LevelVehicle[], order: readonly number[], random: Random): Rider[] | null {
  const state: GameState = startLevel({ boarding: plan.boarding, places: plan.places, lines: [[]], vehicles, solution: [] })
  const pool = new Map<Rider, number>()
  for (const { kind, color } of vehicles) {
    const rider = kind === 'limo' ? 'vip' : color
    if (rider) pool.set(rider, (pool.get(rider) ?? 0) + VEHICLES[kind].seats)
  }
  const sources = plan.boarding === 'two-lines' ? 2 : 1
  const runs: { color: Rider, left: number }[] = []
  let sent = 0
  const pressure = 2 + Math.floor(random() * 2)
  for (let guard = 0; guard < 3000; guard++) {
    const left = [...pool.keys()].filter((rider) => pool.get(rider)! > 0)
    if (!left.length) return state.people
    const stuck = state.loop.filter((person) => person !== null).length
    const boardable = (rider: Rider): boolean => {
      const trial: GameState = { ...state, people: [...state.people, rider], loop: state.loop.map((person, index) => (index === state.loop.indexOf(null) ? state.people.length : person)) }
      return rideFor(trial, state.loop.indexOf(null)) !== null
    }
    const busy = state.spaces.filter(({ vehicle }, index) => index > 0 && vehicle !== null).length
    const ready = stuck < plan.places ? left.filter(boardable) : []
    const next = order[sent]
    if (next !== undefined && canSend(state, next) && (!ready.length || busy < pressure || random() < 0.12)) {
      send(state, next)
      sent++
      settle(state)
      continue
    }
    if (!ready.length) return null
    const source = state.people.length % sources
    let run = runs[source]
    // Anyone may wait in the loop, as long as one place keeps moving.
    const allowed = stuck < plan.places - 1 ? left : ready
    if (!run || run.left <= 0 || !allowed.includes(run.color)) {
      const other = sources === 2 ? runs[1 - source]?.color : run?.color
      const choices = allowed.filter((rider) => rider !== other)
      const preferred = (choices.length ? choices : allowed).filter((rider) => ready.includes(rider) || random() < 0.3)
      run = { color: chance(preferred.length ? preferred : ready, random), left: 1 + Math.floor(random() * (plan.run ?? 4)) }
      runs[source] = run
    }
    run.left--
    pool.set(run.color, pool.get(run.color)! - 1)
    state.people.push(run.color)
    settle(state)
  }
  return null
}

function averageChoices(level: Level): number {
  const state = startLevel(level)
  settle(state)
  let choices = 0
  let moves = 0
  for (const id of level.solution) {
    if (peopleLeft(state) === 0) break
    choices += state.vehicles.filter((_, other) => canSend(state, other)).length
    moves++
    send(state, id)
    settle(state)
  }
  return choices / moves
}

export interface Candidate { level: Level, random: number, careful: number, choices: number }

function hideColors(vehicles: LevelVehicle[], blocked: readonly number[], count: number, random: Random): void {
  const options = blocked.filter((id) => vehicles[id]!.color !== null && vehicles[id]!.garage === undefined)
  for (let index = 0; index < count && options.length; index++) vehicles[options.splice(Math.floor(random() * options.length), 1)[0]!]!.tarp = true
}

/** Tries seeds until the time runs out and keeps the level closest to the plan. */
export function searchLevel(plan: LevelPlan, seed: number, milliseconds: number): Candidate {
  const until = Date.now() + milliseconds
  let best: Candidate | null = null
  let score = Infinity
  for (let attempt = 0; Date.now() < until || !best; attempt++) {
    if (Date.now() > until + milliseconds * 4) throw new Error('No level found')
    const random = seededRandom(seed * 100_003 + attempt)
    const lot = layLot(plan, random)
    if (!lot) continue
    const { vehicles, members } = flatten(lot.units)
    for (let tries = 0; tries < 12; tries++) {
      const order = legalOrder(lot.blockers, members, vehicles, random)
      colorVehicles(vehicles, order, plan.colors, random)
      const people = planPeople(plan, vehicles, order, random)
      if (!people) continue
      const lines = plan.boarding === 'two-lines' ? [0, 1].map((line) => people.filter((_, index) => index % 2 === line)) : [people]
      const level: Level = { boarding: plan.boarding, places: plan.places, lines, vehicles: vehicles.map((vehicle) => ({ ...vehicle })), solution: order }
      const start = startLevel(level)
      if (joinOrder(lines).join() !== people.join() || !isSolved(level, start)) continue
      const randomWins = winRate(start, (_, choices, roll) => choices[Math.floor(roll() * choices.length)]!, 80)
      const careful = winRate(start, carefulPlayer, 20)
      const choices = averageChoices(level)
      // Early levels must reward simply paying attention. The hardest should need a plan.
      const attention = plan.random > 0.15 ? 1 - careful : plan.random < 0.1 ? Math.max(0, careful - 0.6) : 0
      const miss = Math.abs(randomWins - plan.random) * 3 + Math.max(0, 3 - choices) + attention
      if (miss < score) {
        score = miss
        hideColors(level.vehicles as LevelVehicle[], start.vehicles.flatMap((_, id) => (canSend(start, id) ? [] : [id])), plan.tarps ?? 0, random)
        best = { level, random: randomWins, careful, choices }
      }
    }
  }
  return best
}

export function isSolved(level: Level, start = startLevel(level)): boolean {
  if (!isWaiting(start) && peopleLeft(start) === 0) return false
  return replay(start, level.solution) && [1, 2, 3, 4, 5, 6].every((seed) => replay(start, level.solution, seededRandom(seed)))
}

