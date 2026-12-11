import { BUMP_VIBRATION_MS, DEATH_VIBRATION_PATTERN, hapticPatternForEvents, vibrate } from '../audio/haptics'
import type { EngineEvent } from '../engine/types'

const at = { x: 1, y: 1 }

describe('hapticPatternForEvents', () => {
  it('ticks on a bump', () => {
    expect(hapticPatternForEvents([{ type: 'bumped', at, dir: 'up' }])).toBe(BUMP_VIBRATION_MS)
  })

  it('pulses on a death, whatever else happened that move', () => {
    const events: EngineEvent[] = [{ type: 'playerMoved', from: at, to: { x: 2, y: 1 }, forced: false }, { type: 'died', cause: 'monster', at }]
    expect(hapticPatternForEvents(events)).toBe(DEATH_VIBRATION_PATTERN)
  })

  it('stays still on ordinary moves', () => {
    expect(hapticPatternForEvents([])).toBeNull()
    expect(hapticPatternForEvents([{ type: 'waited' }])).toBeNull()
  })
})

describe('vibrate', () => {
  it('passes the pattern to navigator.vibrate', () => {
    const target = { vibrate: jest.fn(() => true) }
    vibrate(DEATH_VIBRATION_PATTERN, target)
    vibrate(BUMP_VIBRATION_MS, target)
    expect(target.vibrate).toHaveBeenNthCalledWith(1, [...DEATH_VIBRATION_PATTERN])
    expect(target.vibrate).toHaveBeenNthCalledWith(2, BUMP_VIBRATION_MS)
  })

  it('is a no-op where vibrate is missing (iOS Safari) or throws', () => {
    expect(() => vibrate(10, {})).not.toThrow()
    expect(() => vibrate(10, undefined)).not.toThrow()
    expect(() => vibrate(10, { vibrate: () => { throw new Error('no activation') } })).not.toThrow()
  })
})
