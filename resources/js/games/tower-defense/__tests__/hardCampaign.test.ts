import { buildWaves, levelById, LEVELS } from '../levels'
import { runPilot } from './pilot'

it.each(LEVELS)('Hard $id adds a boss finale with room for delayed decisions and missed coins', (base) => {
  const hard = levelById(base.id, true)!
  expect(hard.waves).toBeGreaterThan(base.waves)
  expect(hard.waves).toBeLessThanOrEqual(Math.min(30, base.waves + 5))
  expect(buildWaves(hard).at(-1)?.boss).toBe(true)

  // Two ordinary approaches, with no early waves or frame-by-frame control.
  // At least one must clear the map with a few lives to spare.
  const settings = { thinkSeconds: 2.5, coinEffort: 0.65, seed: 1 }
  for (const style of ['plain', 'maze-covering-flyers'] as const) {
    const { state } = runPilot(hard, { ...settings, style })
    if (state.status === 'won' && state.lives >= 3) return
  }
  throw new Error(`No forgiving route through Hard map ${hard.id}`)
})
