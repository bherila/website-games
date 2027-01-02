import { overlaps } from '../engine/geometry'
import { type Level, VEHICLES } from '../engine/types'
import { LEVELS } from '../levels'
import { Round, type RoundEvent } from '../play/round'
import { boxFor } from '../play/traffic'

const STEP = 1 / 30

interface Showing { events: RoundEvent[], seconds: number, brushes: number }

/** Runs the playback until it finishes, or fails after a minute and a half. */
function watch(round: Round, onStep: () => void = () => {}): Showing {
  const events: RoundEvent[] = []
  round.listen((event) => events.push(event))
  let brushes = 0
  let steps = 0
  while (!round.status.ending && steps * STEP < 90) {
    onStep()
    round.step(STEP)
    steps++
    // Repair trucks wait out of sight, one behind another, until they are needed.
    const shown = round.playback.vehicles.filter(({ kind, stage, lift, emerged }) => !(kind === 'truck' && stage === 'queued') && stage !== 'garage' && stage !== 'gone' && lift === 0 && emerged === 1)
    const boxes = shown.map((view) => boxFor(view.kind, view))
    shown.forEach((view, index) => {
      // Bodies are drawn with rounded corners, so allow a little more than the traffic check does.
      // Each pair counts once, whether one or both of them move.
      boxes.slice(index + 1).forEach((box, offset) => {
        const moves = view.stage === 'moving' || shown[index + 1 + offset]!.stage === 'moving'
        if (moves && overlaps({ ...box, length: box.length - 0.2, width: box.width - 0.2 }, boxes[index]!)) brushes++
      })
    })
  }
  return { events, seconds: steps * STEP, brushes }
}

const count = <T>(items: readonly T[], wanted: T): number => items.filter((item) => item === wanted).length

function expectEveryoneSeated(round: Round, level: Level): void {
  const people = level.lines.flat().length
  const seated = round.playback.vehicles.flatMap((view) => view.seated.map(({ person }) => person))
  expect(new Set(seated).size).toBe(people)
  expect(seated).toHaveLength(people)
  for (const view of round.playback.vehicles) {
    if (view.kind === 'truck') continue
    expect(view.seated.length).toBeLessThanOrEqual(VEHICLES[view.kind].seats)
    // Whoever sits in each vehicle on screen is whoever the rules put there.
    const aboard = view.seated.map(({ person }) => round.state.people[person]!)
    for (const rider of new Set(aboard)) expect(count(aboard, rider)).toBe(count(round.state.vehicles[view.id]!.riders, rider))
    expect(aboard).toHaveLength(round.state.vehicles[view.id]!.riders.length)
  }
  expect(round.playback.left).toBe(0)
  expect(round.playback.coins).toBe(round.state.coins)
}

describe.each(LEVELS.map((level, index) => [index + 1, level] as const))('level %i', (_number, level) => {
  it('shows the whole solution when it is tapped in all at once', () => {
    const round = new Round(level, 0, false)
    for (const id of level.solution) round.tap(id)
    const { brushes } = watch(round)
    expect(round.status).toMatchObject({ ending: 'won', stars: 3 })
    // A corner may cut close for a frame.
    expect(brushes).toBeLessThanOrEqual(2)
    expectEveryoneSeated(round, level)
  })

  it('reaches the same result one move at a time, and under reduced motion', () => {
    for (const calm of [false, true]) {
      const round = new Round(level, 0, calm)
      const moves = [...level.solution]
      watch(round, () => { if (round.playback.isQuiet && moves.length) round.tap(moves.shift()!) })
      expect(round.status.ending).toBe('won')
      expectEveryoneSeated(round, level)
    }
  })
})

it('sends every vehicle away once the level is won', () => {
  const round = new Round(LEVELS[0]!, 0, false)
  for (const id of LEVELS[0]!.solution) round.tap(id)
  const { events } = watch(round)
  expect(round.playback.vehicles.filter(({ stage }) => stage === 'parked' || stage === 'moving')).toEqual([])
  expect(events.filter(({ type }) => type === 'finished')).toEqual([{ type: 'finished', outcome: 'won' }])
})

describe('quick taps', () => {
  it('shows every tap at once, even when a vehicle has to wait to drive', () => {
    const round = new Round(LEVELS[12]!, 0, false)
    const events: RoundEvent[] = []
    round.listen((event) => events.push(event))
    const ids = LEVELS[12]!.solution.slice(0, 3)
    for (const id of ids) round.tap(id)
    expect(events.filter(({ type }) => type === 'chosen')).toEqual(ids.map((vehicle) => ({ type: 'chosen', vehicle })))
    for (const id of ids) expect(round.playback.vehicles[id]).toMatchObject({ stage: 'queued', lift: expect.any(Number) as number })
    for (const id of ids) expect(round.playback.vehicles[id]!.lift).toBeGreaterThan(0)
  })

  it('puts a blocked vehicle back where it stood however often it is tapped', () => {
    const round = new Round(LEVELS[1]!, 0, false)
    const { x, z, angle } = round.state.vehicles[0]!
    for (let taps = 0; taps < 8; taps++) {
      round.tap(0)
      for (let steps = 0; steps < 3; steps++) round.step(STEP)
    }
    for (let steps = 0; steps < 60; steps++) round.step(STEP)
    expect(round.playback.vehicles[0]).toMatchObject({ x, z, angle })
  })
})
