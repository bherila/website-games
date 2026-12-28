import { render, screen } from '@testing-library/react'

import { mondayWeek, readWeek, recordWeekly, WeeklyChallenge } from '../WeeklyChallenge'

beforeEach(() => localStorage.clear())

it('rolls over on local Mondays, even across a year boundary', () => {
  expect(mondayWeek(new Date(2027, 0, 3, 23, 59))).toBe(mondayWeek(new Date(2026, 11, 28)))
  expect(mondayWeek(new Date(2027, 0, 4))).toBe(mondayWeek(new Date(2026, 11, 28)) + 1)
})

it('counts improvements exactly once and remembers the best previous week', () => {
  recordWeekly('tower-defense', 1, 2)
  recordWeekly('tower-defense', 1, 3)
  recordWeekly('tower-defense', 1, 1)
  recordWeekly('tower-defense', 2, 2)
  expect(readWeek('tower-defense')).toMatchObject({ stars: { 1: 3, 2: 2 }, best: 5 })
  expect(readWeek('tower-defense', mondayWeek() + 1)).toMatchObject({ stars: {}, best: 5 })
  expect(readWeek('block-blaster').best).toBe(0)
})

it('recognizes achievements from existing stars even before the first weekly score', () => {
  render(<WeeklyChallenge game="parking-pickup" levels={40} stars={{ 1: 3, 2: 3, 3: 3, 4: 3, 5: 3 }} />)
  expect(screen.getByText(/Badges 2\/4/)).toBeTruthy()
})
