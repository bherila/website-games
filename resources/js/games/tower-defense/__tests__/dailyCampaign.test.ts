import { CHALLENGES } from '../campaign'
import { levelById } from '../levels'
import { runPilot } from './pilot'

it.each(CHALLENGES)('daily $id can be cleared using its loaned towers', ({ id, roster }) => {
  const { state } = runPilot(levelById(id)!, { roster, thinkSeconds: 2.5, coinEffort: 0.65, seed: 1 })
  expect(state.status).toBe('won')
  expect(state.lives).toBeGreaterThanOrEqual(3)
  expect(state.unlocked.every((element) => roster.includes(element))).toBe(true)
})
