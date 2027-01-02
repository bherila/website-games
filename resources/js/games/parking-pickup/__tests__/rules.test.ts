import {
  blockerOf, board, callRepair, canRepair, canSend, canTap, copyState, depart, isFree, isFull, join, joinOrder, outcome, peopleLeft, rideFor, send, settle, starsFor, startLevel, tap, tow, unlockSpace,
} from '../engine/rules'
import { replay, seededRandom } from '../engine/solver'
import type { GameState, Level, LevelVehicle, RideColor,Rider } from '../engine/types'

/** Vehicles in separate columns, all facing the player, so nothing blocks anything. */
const column = (index: number, kind: LevelVehicle['kind'], color: RideColor | null): LevelVehicle => ({ kind, color, x: -3.9 + index * 1.2, z: 3, angle: 90 })
const people = (...runs: [Rider, number][]): Rider[] => runs.flatMap(([rider, count]) => Array.from({ length: count }, () => rider))
const level = (parts: Partial<Level>): Level => ({ boarding: 'loop', places: 4, lines: [[]], vehicles: [], solution: [], ...parts })
const inLoop = (state: GameState): (Rider | null)[] => state.loop.map((person) => (person === null ? null : state.people[person]!))

describe('joining', () => {
  it('lets two lines take turns until one runs out', () => {
    expect(joinOrder([people(['red', 3]), people(['blue', 1])])).toEqual(['red', 'blue', 'red', 'red'])
  })

  it('fills the loop at the start and refills a gap from the line', () => {
    const state = startLevel(level({ places: 2, lines: [people(['red', 1], ['blue', 1], ['green', 1])], vehicles: [column(0, 'car', 'red')] }))
    expect(inLoop(state)).toEqual(['red', 'blue'])
    send(state, 0)
    expect(board(state, 0)).toBe(0)
    expect(inLoop(state)).toEqual([null, 'blue'])
    expect(join(state, 1)).toBe(false)
    expect(join(state, 0)).toBe(true)
    expect(inLoop(state)).toEqual(['green', 'blue'])
  })

  it('lets only the front person of a strict line board', () => {
    const lines = [people(['blue', 1], ['red', 4])]
    const vehicles = [column(0, 'car', 'red')]
    const strict = startLevel(level({ boarding: 'strict', places: 1, lines, vehicles }))
    send(strict, 0)
    settle(strict)
    expect(strict.vehicles[0]!.riders).toEqual([])

    const loop = startLevel(level({ places: 2, lines, vehicles }))
    send(loop, 0)
    settle(loop)
    expect(loop.vehicles[0]!.status).toBe('gone')
  })
})

describe('boarding', () => {
  it('fills the earliest arrival first and never overfills', () => {
    const state = startLevel(level({ lines: [people(['red', 5])], vehicles: [column(0, 'car', 'red'), column(1, 'car', 'red')] }))
    send(state, 1)
    send(state, 0)
    settle(state)
    expect(state.vehicles.map(({ riders }) => riders.length)).toEqual([1, 4])
  })

  it('prefers a matching ride over a taxi', () => {
    const state = startLevel(level({ lines: [people(['red', 1])], vehicles: [column(0, 'taxi', null), column(1, 'car', 'red')] }))
    send(state, 0)
    send(state, 1)
    expect(rideFor(state, 0)).toBe(1)
  })

  it('gives a taxi to whoever has waited longest', () => {
    const state = startLevel(level({ places: 3, lines: [people(['vip', 1], ['blue', 1], ['green', 1])], vehicles: [column(0, 'taxi', null)] }))
    send(state, 0)
    expect([0, 1, 2].map((place) => rideFor(state, place))).toEqual([null, 0, null])
  })

  it('keeps a VIP circling until the limo is on the red carpet', () => {
    const state = startLevel(level({ places: 2, lines: [people(['vip', 1], ['red', 4])], vehicles: [column(0, 'car', 'red'), column(1, 'limo', null)] }))
    send(state, 0)
    settle(state)
    expect(inLoop(state)).toEqual(['vip', null])
    send(state, 1)
    expect(state.vehicles[1]!.space).toBe(0)
    settle(state)
    expect(outcome(state)).toBe('won')
    expect(state.coins).toBe(55)
  })
})

describe('leaving the lot', () => {
  const pair = [{ ...column(0, 'car', 'red'), z: 1 }, { ...column(0, 'car', 'blue'), z: 4 }] satisfies LevelVehicle[]

  it('blocks a vehicle until the way out is clear', () => {
    const state = startLevel(level({ vehicles: pair, lines: [people(['red', 1])] }))
    expect(send(state, 0)).toBe(false)
    expect(send(state, 1)).toBe(true)
    expect(send(state, 0)).toBe(true)
  })

  it('lifts a tarp once the way out is clear', () => {
    const state = startLevel(level({ vehicles: [{ ...pair[0]!, tarp: true }, pair[1]!], lines: [people(['red', 1])] }))
    send(state, 1)
    expect(state.vehicles[0]!.tarp).toBe(false)
  })

  it('brings out the next vehicle of a garage, which stands until it is empty', () => {
    const garage = [0, 1].map(() => ({ ...pair[1]!, garage: 0 }))
    const state = startLevel(level({ vehicles: [pair[0]!, ...garage], lines: [people(['red', 1])] }))
    expect(state.vehicles.map(({ status }) => status)).toEqual(['lot', 'lot', 'garage'])
    expect(canSend(state, 2)).toBe(false)
    send(state, 1)
    expect(state.vehicles[2]!.status).toBe('lot')
    expect(canSend(state, 0)).toBe(false)
    send(state, 2)
    expect(canSend(state, 0)).toBe(true)
  })

  it('sends a convoy together, only when both have a space', () => {
    const convoy = [{ ...pair[1]!, trailer: 1 }, { ...pair[1]!, z: 2 }]
    const others = [1, 2, 3].map((index) => column(index, 'car', 'green'))
    const state = startLevel(level({ vehicles: [...convoy, ...others], lines: [people(['red', 1])] }))
    const crowded = copyState(state)
    for (const id of [2, 3, 4]) send(crowded, id)
    expect(send(crowded, 0)).toBe(false)
    expect(crowded.vehicles[1]!.status).toBe('lot')
    expect(send(state, 1)).toBe(true)
    expect(state.vehicles.slice(0, 2).map(({ status, space }) => [status, space])).toEqual([['parked', 1], ['parked', 2]])
  })

  it('tows a blocked vehicle once and unhooks it from its convoy', () => {
    const state = startLevel(level({ vehicles: [{ ...pair[1]!, trailer: 1 }, { ...pair[1]!, z: 2 }], lines: [people(['red', 1])] }))
    expect(tow(state, 1)).toBe(true)
    expect(state.vehicles.map(({ status }) => status)).toEqual(['lot', 'parked'])
    expect(tow(state, 0)).toBe(false)
    expect(send(state, 0)).toBe(true)
  })
})

describe('spaces, coins and endings', () => {
  const crowd = level({ places: 1, boarding: 'strict', lines: [people(['pink', 4])], vehicles: Array.from({ length: 5 }, (_, index) => column(index, 'car', index === 4 ? 'pink' : 'red')) })

  it('jams when every space is taken, and an opened space rescues it at the cost of a star', () => {
    const state = startLevel(crowd, 100)
    for (const id of [0, 1, 2, 3]) send(state, id)
    expect(outcome(state)).toBe('jammed')
    expect(unlockSpace(state)).toBe(true)
    expect(state.coins).toBe(0)
    expect(outcome(state)).toBe('playing')
    send(state, 4)
    settle(state)
    expect(outcome(state)).toBe('won')
    expect(starsFor(state)).toBe(2)
  })

  it('does not open a space without the coins', () => {
    const state = startLevel(crowd, 99)
    expect(unlockSpace(state)).toBe(false)
    expect(state.spaces.filter(({ open }) => open)).toHaveLength(5)
  })

  it('is not jammed while a full vehicle has yet to leave', () => {
    const state = startLevel({ ...crowd, lines: [people(['red', 4], ['pink', 4])] })
    for (const id of [0, 1, 2, 3]) send(state, id)
    for (let count = 0; count < 4; count++) {
      board(state, 0)
      join(state, 0)
    }
    expect(isFull(state.vehicles[0]!)).toBe(true)
    expect(outcome(state)).toBe('playing')
    expect(depart(state, 0)).toBe(5)
    expect(canSend(state, 4)).toBe(true)
  })

  it('undoes by restoring a copy', () => {
    const state = startLevel(crowd)
    const before = copyState(state)
    send(state, 4)
    settle(state)
    expect(before).toEqual(startLevel(crowd))
    expect(peopleLeft(state)).toBe(0)
  })
})

it('reports a losing order as unsolved', () => {
  const start = startLevel(level({ places: 1, boarding: 'strict', lines: [people(['red', 4])], vehicles: [column(0, 'car', 'red'), column(1, 'car', 'blue')] }))
  expect(replay(start, [1])).toBe(false)
  expect(replay(start, [1, 0], seededRandom(3))).toBe(true)
})

it('names the nearest vehicle in the way', () => {
  const inLine = (z: number): LevelVehicle => ({ kind: 'car', color: 'red', x: 0, z, angle: 90 })
  const state = startLevel(level({ vehicles: [inLine(0), inLine(5), inLine(2.5)] }))
  expect(blockerOf(state, 0)).toBe(2)
  expect(blockerOf(state, 2)).toBe(1)
  expect(blockerOf(state, 1)).toBeNull()
})

it('uses the space that has been free longest', () => {
  const vehicles = Array.from({ length: 6 }, (_, index) => column(index, 'car', index ? 'blue' : 'red'))
  const state = startLevel(level({ lines: [people(['red', 4], ['blue', 20])], vehicles }))
  send(state, 0)
  const first = state.vehicles[0]!.space
  settle(state)
  expect(state.vehicles[0]!.status).toBe('gone')
  send(state, 1)
  expect(state.vehicles[1]!.space).not.toBe(first)
})

describe('breakdowns', () => {
  const stopped = (index: number, color: RideColor, breakdown: number): LevelVehicle => ({ ...column(index, 'car', color), breakdown })
  const waiting = [people(['red', 1], ['blue', 1], ['green', 1], ['violet', 1])]
  const playing = (vehicles: LevelVehicle[], parts: Partial<Level> = {}): GameState => {
    const state = startLevel(level({ lines: waiting, vehicles, ...parts }))
    settle(state)
    return state
  }
  const move = (state: GameState, id: number): void => {
    expect(tap(state, id)).toBe(true)
    settle(state)
  }

  it('counts down with every move, and only stops a vehicle that is still in the lot', () => {
    const state = playing([stopped(0, 'red', 2), column(1, 'car', 'blue'), column(2, 'car', 'green'), stopped(3, 'violet', 1)])
    move(state, 3)
    expect(state.vehicles[3]!.status).toBe('parked')
    expect(state.vehicles[0]!.breakdown).toBe(1)
    expect(canSend(state, 0)).toBe(true)
    move(state, 1)
    expect(canSend(state, 0)).toBe(false)
    expect(send(state, 0)).toBe(false)
    expect(canRepair(state, 0)).toBe(true)
  })

  it('keeps a space for the repair truck for three moves, then the vehicle drives again', () => {
    const vehicles = [stopped(0, 'red', 0), ...(['blue', 'green', 'violet', 'orange'] as const).map((color, index) => column(index + 1, 'car', color))]
    const state = playing(vehicles)
    move(state, 0)
    const { space } = state.repairs[0]!
    expect(isFree(state, space)).toBe(false)
    expect(canTap(state, 0)).toBe(false)
    for (const id of [1, 2]) move(state, id)
    expect(state.repairs[0]).toMatchObject({ vehicle: 0, left: 1 })
    move(state, 3)
    expect(state.repairs).toEqual([])
    expect(isFree(state, space)).toBe(true)
    expect(canSend(state, 0)).toBe(true)
  })

  it('needs a free space, and can jam a level that has none', () => {
    const state = playing([stopped(0, 'red', 0), ...(['orange', 'pink', 'orange', 'pink'] as const).map((color, index) => column(index + 1, 'car', color))])
    for (const id of [1, 2, 3, 4]) move(state, id)
    expect(callRepair(state, 0)).toBe(false)
    expect(outcome(state)).toBe('jammed')
    unlockSpace(Object.assign(state, { coins: 100 }))
    expect(outcome(state)).toBe('playing')
  })

  it('does not wait for moves that nobody can make', () => {
    const state = playing([stopped(0, 'red', 0)])
    move(state, 0)
    expect(state.repairs).toEqual([])
    expect(canSend(state, 0)).toBe(true)
  })

  it('tows a broken vehicle out from under the repair truck', () => {
    const state = playing([stopped(0, 'red', 0), column(1, 'car', 'blue')])
    move(state, 0)
    expect(tow(state, 0)).toBe(true)
    expect(state.repairs).toEqual([])
    expect(state.vehicles[0]).toMatchObject({ status: 'parked' })
  })

  it('copies repairs, so undo gets them back', () => {
    const state = playing([stopped(0, 'red', 0), column(1, 'car', 'blue'), column(2, 'car', 'green')])
    move(state, 0)
    const before = copyState(state)
    move(state, 1)
    expect(before.repairs[0]!.left).toBe(3)
    expect(state.repairs[0]!.left).toBe(2)
  })
})
