import { fireEvent, render, screen } from '@testing-library/react'

import { INPUT_REPEAT_DELAY_MS, INPUT_REPEAT_MS } from '../gameTypes'
import { TouchDpad } from '../hud/TouchDpad'

/** jsdom doesn't implement the Pointer Events capture API; stub it per house convention (see hover/__tests__/touchInput.dom.test.tsx). */
function stubPointerCapture(element: HTMLElement): void {
  element.setPointerCapture = jest.fn()
  element.releasePointerCapture = jest.fn()
  element.hasPointerCapture = jest.fn(() => true)
}

describe('TouchDpad', () => {
  beforeEach(() => {
    jest.useFakeTimers()
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  it('renders all five direction buttons at >=48px with accessible labels', () => {
    render(<TouchDpad onIntent={jest.fn()} />)

    for (const [intent, label] of [
      ['up', 'Step up'],
      ['down', 'Step down'],
      ['left', 'Step left'],
      ['right', 'Step right'],
      ['wait', 'Wait'],
    ] as const) {
      const button = screen.getByTestId(`touch-dpad-${intent}`)
      expect(button).toHaveAccessibleName(label)
      expect(button.className).toMatch(/size-full/)
    }
    // Each button fills a 3.5rem (56px) cell in portrait, 3rem (48px) in landscape.
    expect(screen.getByTestId('touch-dpad').className).toMatch(/grid-cols-\[repeat\(3,min\(3\.5rem,15vw\)\)\]/)
    expect(screen.getByTestId('touch-dpad').className).toMatch(/landscape:grid-cols-\[repeat\(3,3rem\)\]/)
  })

  it('only stops the newest hold when its own pointer ends or loses capture', () => {
    const onIntent = jest.fn()
    render(<TouchDpad onIntent={onIntent} />)
    const up = screen.getByTestId('touch-dpad-up')
    const right = screen.getByTestId('touch-dpad-right')
    stubPointerCapture(up)
    stubPointerCapture(right)
    // The jsdom MouseEvent fallback discards pointerId in constructor options.
    function pointer(button: HTMLElement, type: string, pointerId: number): void {
      fireEvent(button, Object.assign(new MouseEvent(type, { bubbles: true }), { pointerId }))
    }
    pointer(up, 'pointerdown', 1)
    pointer(right, 'pointerdown', 2)
    pointer(up, 'pointerup', 1)
    pointer(up, 'lostpointercapture', 1)
    jest.advanceTimersByTime(INPUT_REPEAT_DELAY_MS)
    expect(onIntent.mock.calls).toEqual([['up', false], ['right', false], ['right', true]])
    pointer(right, 'lostpointercapture', 2)
    jest.advanceTimersByTime(INPUT_REPEAT_MS * 3)
    expect(onIntent).toHaveBeenCalledTimes(3)
  })

  it('accepts keyboard and assistive clicks without duplicating pointer presses', () => {
    const onIntent = jest.fn()
    render(<TouchDpad onIntent={onIntent} />)
    const up = screen.getByTestId('touch-dpad-up')
    stubPointerCapture(up)
    fireEvent.pointerDown(up, { button: 2 })
    expect(onIntent).not.toHaveBeenCalled()
    fireEvent.pointerDown(up, { button: 0 })
    fireEvent.pointerUp(up)
    fireEvent.click(up, { detail: 1 })
    expect(onIntent).toHaveBeenCalledTimes(1)
    fireEvent.click(up, { detail: 0 })
    expect(onIntent.mock.calls).toEqual([['up', false], ['up', false]])
  })

  it('fires the intent immediately on press', () => {
    const onIntent = jest.fn()
    render(<TouchDpad onIntent={onIntent} />)

    const up = screen.getByTestId('touch-dpad-up')
    stubPointerCapture(up)
    fireEvent.pointerDown(up, { pointerId: 1 })

    expect(onIntent).toHaveBeenCalledTimes(1)
    expect(onIntent).toHaveBeenCalledWith('up', false)
  })

  it('keeps a press shorter than the repeat delay to exactly one step', () => {
    const onIntent = jest.fn()
    render(<TouchDpad onIntent={onIntent} />)

    const right = screen.getByTestId('touch-dpad-right')
    stubPointerCapture(right)
    fireEvent.pointerDown(right, { pointerId: 1 })
    // A deliberate thumb press (~200-300 ms) used to repeat at 150 ms.
    jest.advanceTimersByTime(INPUT_REPEAT_DELAY_MS - 1)
    fireEvent.pointerUp(right, { pointerId: 1 })
    jest.advanceTimersByTime(INPUT_REPEAT_DELAY_MS * 2)

    expect(onIntent).toHaveBeenCalledTimes(1)
  })

  it('auto-repeats at the keyboard cadence once held past the repeat delay', () => {
    const onIntent = jest.fn()
    render(<TouchDpad onIntent={onIntent} />)

    const right = screen.getByTestId('touch-dpad-right')
    stubPointerCapture(right)
    fireEvent.pointerDown(right, { pointerId: 1 })
    expect(onIntent).toHaveBeenCalledTimes(1)

    jest.advanceTimersByTime(INPUT_REPEAT_DELAY_MS)
    expect(onIntent).toHaveBeenCalledTimes(2)
    jest.advanceTimersByTime(INPUT_REPEAT_MS * 2)
    expect(onIntent).toHaveBeenCalledTimes(4)
    // Only the press is a fresh input; the rest are repeats.
    expect(onIntent.mock.calls.map((call) => call[1])).toEqual([false, true, true, true])
  })

  it('stops repeating and releases pointer capture on release', () => {
    const onIntent = jest.fn()
    render(<TouchDpad onIntent={onIntent} />)

    const down = screen.getByTestId('touch-dpad-down')
    stubPointerCapture(down)
    fireEvent.pointerDown(down, { pointerId: 1 })
    fireEvent.pointerUp(down, { pointerId: 1 })

    jest.advanceTimersByTime(INPUT_REPEAT_DELAY_MS + INPUT_REPEAT_MS * 3)

    expect(onIntent).toHaveBeenCalledTimes(1)
    expect(down.releasePointerCapture).toHaveBeenCalledTimes(1)
  })

  it('stops repeating and releases pointer capture on cancel', () => {
    const onIntent = jest.fn()
    render(<TouchDpad onIntent={onIntent} />)

    const left = screen.getByTestId('touch-dpad-left')
    stubPointerCapture(left)
    fireEvent.pointerDown(left, { pointerId: 1 })
    fireEvent.pointerCancel(left, { pointerId: 1 })

    jest.advanceTimersByTime(INPUT_REPEAT_DELAY_MS + INPUT_REPEAT_MS * 3)

    expect(onIntent).toHaveBeenCalledTimes(1)
    expect(left.releasePointerCapture).toHaveBeenCalledTimes(1)
  })

  it('does not throw releasing capture it never held', () => {
    const onIntent = jest.fn()
    render(<TouchDpad onIntent={onIntent} />)

    const wait = screen.getByTestId('touch-dpad-wait')
    wait.setPointerCapture = jest.fn()
    wait.releasePointerCapture = jest.fn()
    wait.hasPointerCapture = jest.fn(() => false)

    fireEvent.pointerDown(wait, { pointerId: 1 })
    expect(() => fireEvent.pointerUp(wait, { pointerId: 1 })).not.toThrow()
    expect(wait.releasePointerCapture).not.toHaveBeenCalled()
  })

  it('renders wait inert on a level where waiting cannot matter', () => {
    const onIntent = jest.fn()
    render(<TouchDpad waitEnabled={false} onIntent={onIntent} />)

    const wait = screen.getByTestId('touch-dpad-wait')
    expect(wait).toBeDisabled()
    stubPointerCapture(wait)
    fireEvent.pointerDown(wait, { pointerId: 1 })
    jest.advanceTimersByTime(1000)

    expect(onIntent).not.toHaveBeenCalled()
  })
})
