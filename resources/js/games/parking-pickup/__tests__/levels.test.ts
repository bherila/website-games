import { footprint, garageBox, insideLot, overlaps } from '../engine/geometry'
import { canSend, canTap, outcome, settle, startLevel, tap } from '../engine/rules'
import { carefulPlayer, lateRepairPlayer, randomPlayer, replay, seededRandom, winRate } from '../engine/solver'
import { VEHICLES } from '../engine/types'
import { LEVELS } from '../levels'
import levelFile from '../levels/levels.json'
import { readLevel, writeLevel } from '../levels/levelText'
import { LEVEL_PLANS } from '../levels/plans'

it('ships every planned level and all three ways to board', () => {
  expect(LEVELS).toHaveLength(LEVEL_PLANS.length)
  expect(LEVELS.map(({ boarding, places }) => ({ boarding, places }))).toEqual(LEVEL_PLANS.map(({ boarding, places }) => ({ boarding, places })))
  expect(new Set(LEVELS.map(({ boarding }) => boarding))).toEqual(new Set(['loop', 'two-lines', 'strict']))
})

it('reads and writes the level file without loss', () => {
  expect(LEVELS.map(writeLevel)).toEqual(levelFile)
  expect(() => readLevel({ boarding: 'loop', places: 4, lines: ['z'], vehicles: [], solution: [] })).toThrow('Unknown person')
  expect(() => readLevel({ boarding: 'loop', places: 4, lines: [], vehicles: ['tank red 0 0 0'], solution: [] })).toThrow('Bad vehicle')
})

describe.each(LEVELS.map((level, index) => [index + 1, level] as const))('level %i', (number, level) => {
  const start = startLevel(level)

  it('uses its boarding rule', () => {
    expect(level.lines).toHaveLength(level.boarding === 'two-lines' ? 2 : 1)
    expect(level.places === 1).toBe(level.boarding === 'strict')
  })

  it('fits in the lot with nothing overlapping', () => {
    const garages = new Map(level.vehicles.flatMap((vehicle) => (vehicle.garage === undefined ? [] : [[vehicle.garage, garageBox(vehicle)] as const])))
    const standing = start.vehicles.filter(({ status }) => status === 'lot')
    standing.forEach((vehicle, index) => {
      expect(insideLot(footprint(vehicle))).toBe(true)
      for (const other of standing.slice(0, index)) expect(overlaps(footprint(vehicle), footprint(other))).toBe(false)
      for (const [garage, box] of garages) {
        expect(insideLot(box)).toBe(true)
        if (vehicle.garage !== garage) expect(overlaps(footprint(vehicle), box)).toBe(false)
      }
    })
  })

  it('has a seat for everyone, whoever the taxis take', () => {
    const seats = new Map<string, number>()
    for (const { kind, color } of level.vehicles) {
      const rider = kind === 'limo' ? 'vip' : color
      if (rider) seats.set(rider, (seats.get(rider) ?? 0) + VEHICLES[kind].seats)
    }
    const people = level.lines.flat()
    for (const rider of new Set(people)) expect(people.filter((person) => person === rider).length).toBeLessThanOrEqual(seats.get(rider) ?? 0)
  })

  it('is won by its solution without help, in whatever order people reach the gate', () => {
    expect(replay(start, level.solution)).toBe(true)
    for (let seed = 1; seed <= 20; seed++) expect(replay(start, level.solution, seededRandom(seed))).toBe(true)
  })

  it('opens with a choice and does not solve itself', () => {
    expect(start.vehicles.filter((_, id) => canSend(start, id)).length).toBeGreaterThanOrEqual(2)
    const idle = startLevel(level)
    settle(idle)
    expect(outcome(idle)).toBe('playing')
  })

  it('is about as hard as planned', () => {
    const planned = LEVEL_PLANS[number - 1]!.random
    expect(Math.abs(winRate(start, randomPlayer, 100, 7) - planned)).toBeLessThan(0.25)
    if (planned > 0.15) expect(winRate(start, carefulPlayer, 10, 7)).toBeGreaterThan(0.7)
  })
})

it('never strands a player who can still open spaces', () => {
  // Every color keeps a seat for each person still waiting, so more spaces always lead to a win.
  for (const level of LEVELS) {
    const state = startLevel(level)
    for (const space of state.spaces) space.open = true
    while (state.spaces.length < 40) state.spaces.push({ open: true, vehicle: null, freed: 0 })
    const random = seededRandom(11)
    settle(state)
    while (outcome(state) === 'playing') {
      const choices = state.vehicles.flatMap((_, id) => (canTap(state, id) ? [id] : []))
      tap(state, choices[Math.floor(random() * choices.length)]!)
      settle(state)
    }
    expect(outcome(state)).toBe('won')
  }
})

it.each([37, 39])('rewards matching the queue on level %i even with the late convoys', (number) => {
  const state = startLevel(LEVELS[number - 1]!)
  expect(winRate(state, carefulPlayer, 30, 81)).toBeGreaterThan(0.1)
})

it.each([41, 43, 44, 45, 46, 47, 48, 49, 50])('punishes leaving a breakdown for last on level %i', (number) => {
  expect(winRate(startLevel(LEVELS[number - 1]!), lateRepairPlayer, 30, 5)).toBeLessThan(0.5)
})
