import { fireEvent, render, screen } from '@testing-library/react'

import { SpeedControls } from '../SpeedControls'

describe('SpeedControls', () => {
  it('offers 1×/2×/4×/8×/16× (plus pause) and fires onSetSpeed', () => {
    const onSetSpeed = jest.fn()
    render(
      <SpeedControls speed={8} fastMode={false} fastModeActive={false} onSetSpeed={onSetSpeed} onSetFastMode={jest.fn()} />,
    )

    expect(screen.getByTestId('speed-8')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('speed-1')).toHaveAttribute('aria-pressed', 'false')
    for (const speed of [2, 4]) {
      fireEvent.click(screen.getByTestId(`speed-${speed}`))
      expect(onSetSpeed).toHaveBeenLastCalledWith(speed)
    }

    fireEvent.click(screen.getByTestId('speed-0'))
    expect(onSetSpeed).toHaveBeenCalledWith(0)
    fireEvent.click(screen.getByTestId('speed-16'))
    expect(onSetSpeed).toHaveBeenCalledWith(16)
  })

  it.each([
    [0, false, 'Paused'],
    [1, false, 'Use 8× or 16×'],
    [8, false, 'Waiting for quiet'],
    [16, true, 'Active'],
  ] as const)('explains Fast at %i×', (speed, active, hint) => {
    render(<SpeedControls speed={speed} fastMode fastModeActive={active} onSetSpeed={jest.fn()} onSetFastMode={jest.fn()} />)
    expect(screen.getByRole('switch', { name: 'Fast mode' })).toHaveAccessibleDescription(hint)
    expect(screen.getByText(hint)).toBeVisible()
  })

  it('toggles fast mode and reflects checked/active state', () => {
    const onSetFastMode = jest.fn()
    const { rerender } = render(
      <SpeedControls speed={16} fastMode={false} fastModeActive={false} onSetSpeed={jest.fn()} onSetFastMode={onSetFastMode} />,
    )

    const toggle = screen.getByTestId('fast-mode-toggle')
    expect(toggle).toHaveAttribute('aria-checked', 'false')
    fireEvent.click(toggle)
    expect(onSetFastMode).toHaveBeenCalledWith(true)

    rerender(
      <SpeedControls speed={16} fastMode={true} fastModeActive={true} onSetSpeed={jest.fn()} onSetFastMode={onSetFastMode} />,
    )
    expect(screen.getByTestId('fast-mode-toggle')).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(screen.getByTestId('fast-mode-toggle'))
    expect(onSetFastMode).toHaveBeenCalledWith(false)
  })
})
