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

it('comes back from a save exactly as it was, undo included', () => {
  const round = start(13, 100)
  round.unlock()
  round.toggleTow()
  round.tap(blocked(round))
  for (const id of LEVELS[12]!.solution.slice(0, 3)) round.tap(id)
  round.undo()

  const saved = JSON.parse(JSON.stringify(round.save())) as ReturnType<Round['save']>
  const back = Round.resume(LEVELS[12]!, saved, true)!
  expect(back.state).toEqual(round.state)
  expect(back.status).toMatchObject({ moves: 0, undos: 2, canUndo: true, tows: 0, coins: round.state.coins })
  expect(back.save()).toEqual(saved)
  round.undo()
  back.undo()
  expect(back.state).toEqual(round.state)
})

it('comes back from a save anywhere in any level', () => {
  for (const level of LEVELS) {
    const round = new Round(level, 0, true)
    for (const id of level.solution.slice(0, -1)) {
      round.tap(id)
      expect(Round.resume(level, round.save(), true)?.state).toEqual(round.state)
    }
  }
})

it.each([['99'], ['tow 99'], ['open'], ['sideways'], [''], ['1.5']])('refuses a save with the impossible move "%s"', (move) => {
  expect(Round.resume(LEVELS[0]!, { coins: 0, undos: 3, moves: [move] }, true)).toBeNull()
})

it('cannot be changed once the winning tap is made', () => {
  const round = start(1)
  for (const id of round.level.solution) round.tap(id)
  expect(round.isWon).toBe(true)
  expect(round.status).toMatchObject({ ending: null, canUndo: false })
  const saved = round.save()
  round.undo()
  round.unlock()
  round.toggleTow()
  for (const id of inLot(round)) round.tap(id)
  expect(round.save()).toEqual(saved)
})

it('tells listeners what the controls did', () => {
  const round = start(13, 100)
  const heard: string[] = []
  round.listen(({ type }) => heard.push(type))
  round.unlock()
  round.unlock()
  round.undo()
  expect(heard).toEqual(['opened', 'refused', 'undone'])
})

it('calls the repair truck with a tap, and picks a saved repair up again', () => {
  const round = start(41)
  const id = round.state.vehicles.findIndex(({ breakdown }) => breakdown === 0)
  round.tap(id)
  settle(round)
  expect(round.status).toMatchObject({ notice: 'repair-called', moves: 1, stars: 3 })
  expect(round.freeSpaces).toBe(3)
  expect(round.playback.vehicles.at(-1)).toMatchObject({ kind: 'truck', stage: 'parked' })
  round.tap(id)
  expect(round.status).toMatchObject({ notice: 'under-repair', moves: 1 })

  const again = Round.resume(LEVELS[40]!, round.save(), true)!
  expect(again.state).toEqual(round.state)
  expect(again.playback.vehicles.at(-1)).toMatchObject({ kind: 'truck', stage: 'parked' })
  again.undo()
  expect(again.freeSpaces).toBe(4)
})
