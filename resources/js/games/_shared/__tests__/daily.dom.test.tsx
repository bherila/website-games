import { fireEvent, render, screen } from '@testing-library/react'

import { DailyChallenge, readDaily, recordDaily, today } from '../DailyChallenge'

describe('offline daily replays', () => {
  beforeEach(() => localStorage.clear())

  it('visits each unlocked level before repeating, even after the campaign ends', () => {
    const days = Array.from({ length: 30 }, (_, i) => readDaily('block-blaster', 30, today() + i).level)
    expect(new Set(days).size).toBe(30)
    for (let count = 1; count <= 40; count++) {
      const rotation = Array.from({ length: count }, (_, i) => readDaily('parking-pickup', count, today() + i).level)
      expect(new Set(rotation).size).toBe(count)
    }
  })

  it('pins the same choice as levels unlock, keeps the best daily result and rotates at midnight', () => {
    const play = jest.fn()
    const { rerender } = render(<DailyChallenge game="block-blaster" unlocked={3} objective={String} best={String} onPlay={play} />)
    const { level } = readDaily('block-blaster', 3)
    expect(localStorage.length).toBe(0)
    fireEvent.click(screen.getByTestId('daily-challenge'))
    expect(play).toHaveBeenCalledWith(level)
    recordDaily('block-blaster', level, 3, 4)
    recordDaily('block-blaster', level, 1, 4)
    rerender(<DailyChallenge game="block-blaster" unlocked={4} objective={String} best={String} onPlay={play} />)
    expect(readDaily('block-blaster', 4)).toMatchObject({ level, stars: 3 })
    expect(screen.getByText('Three stars earned today!')).toBeVisible()
    expect(readDaily('block-blaster', 4, today() + 1).stars).toBe(0)
    expect(readDaily('parking-pickup', 4).stars).toBe(0)
  })
})
