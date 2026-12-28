import { convoyOf, pathIsClear } from '../engine/rules'
import { LEVELS } from '../levels'
import { Round, UNDOS_PER_LEVEL } from '../play/round'

const STEP = 1 / 30
const start = (number: number, coins = 0): Round => new Round(LEVELS[number - 1]!, coins, true)

function settle(round: Round): void {
  for (let steps = 0; steps < 2700 && !round.playback.isQuiet && !round.status.ending; steps++) round.step(STEP)
  round.step(STEP)
}

const inLot = (round: Round): number[] => round.state.vehicles.flatMap(({ status }, id) => (status === 'lot' ? [id] : []))
const blocked = (round: Round): number => inLot(round).find((id) => !pathIsClear(round.state, id))!

/** Sends whatever can leave, nearest the player first, without looking at the line. */
function jam(round: Round): void {
  for (let tries = 0; tries < 60 && !round.status.ending; tries++) {
    const id = inLot(round)
      .filter((vehicle) => pathIsClear(round.state, vehicle))
      .sort((a, b) => round.state.vehicles[b]!.z - round.state.vehicles[a]!.z)[0]
    if (id !== undefined) round.tap(id)
    settle(round)
  }
}

it('bumps a blocked vehicle without spending a move', () => {
  const round = start(13)
  const id = blocked(round)
  round.tap(id)
  expect(round.status).toMatchObject({ notice: 'blocked', moves: 0, canUndo: false })
  expect(round.state.vehicles[id]!.status).toBe('lot')
})

it('tows a blocked vehicle once, and costs a star', () => {
  const round = start(13)
  const id = blocked(round)
  round.toggleTow()
  expect(round.status).toMatchObject({ towing: true, notice: 'tow-ready' })
  round.tap(id)
  expect(round.state.vehicles[id]!.status).not.toBe('lot')
  expect(round.status).toMatchObject({ towing: false, tows: 0, stars: 2 })
  round.toggleTow()
  expect(round.status.towing).toBe(false)
})

it('goes back one move at a time, a few times', () => {
  const round = start(13)
  const before = round.waiting(100)
  for (let undo = 0; undo < UNDOS_PER_LEVEL; undo++) {
    round.tap(LEVELS[12]!.solution[0]!)
    settle(round)
    round.undo()
    expect(round.waiting(100)).toEqual(before)
    expect(round.playback.vehicles.filter(({ stage }) => stage !== 'lot' && stage !== 'garage')).toEqual([])
  }
  round.tap(LEVELS[12]!.solution[0]!)
  expect(round.status).toMatchObject({ undos: 0, canUndo: false })
})

it('can go on from a jam by undoing or by opening a space', () => {
  const round = start(13, 100)
  jam(round)
  expect(round.status.ending).toBe('jammed')
  const { coins } = round.status
  round.unlock()
  expect(round.status).toMatchObject({ ending: null, notice: 'opened', coins: coins - 100 })
  round.undo()
  expect(round.status.coins).toBe(coins)
  round.undo()
  expect(round.status.ending).toBeNull()
})

it('opens spaces in order, when there are enough coins', () => {
  const poor = start(13)
  poor.unlock()
  expect(poor.status).toMatchObject({ notice: 'cannot-afford', unlockPrice: 100, coins: 0 })
  const rich = start(13, 450)
  rich.unlock(7)
  expect(rich.status).toMatchObject({ notice: 'open-in-order', coins: 450 })
  for (const space of [5, 6, 7]) rich.unlock(space)
  expect(rich.status).toMatchObject({ coins: 0, unlockPrice: null, stars: 1 })
})

it('sends chained vehicles together', () => {
  const round = new Round(LEVELS.find((level) => level.vehicles.some(({ trailer }) => trailer !== undefined))!, 0, true)
  const leader = round.state.vehicles.findIndex(({ trailer }) => trailer !== undefined)
  const pair = convoyOf(round.state, leader)
  expect(pair).toHaveLength(2)
  for (const id of round.level.solution) {
    round.tap(id)
    settle(round)
    if (round.state.vehicles[leader]!.status !== 'lot') break
  }
  for (const id of pair) expect(round.playback.vehicles[id]!.stage).toMatch(/parked|gone/)
})

it('announces only real changes', () => {
  const round = start(1)
  settle(round)
  const calls = jest.fn()
  const stop = round.watch(calls)
  round.step(STEP)
  expect(calls).not.toHaveBeenCalled()
  round.tap(round.level.solution[0]!)
  expect(calls).toHaveBeenCalled()
  stop()
})
