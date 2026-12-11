import { act, fireEvent, render, screen, within } from '@testing-library/react'

import { ChicksGame } from '../ChicksGame'
import { solve } from '../engine/solver'
import { PROGRESS_STORAGE_KEY, type SceneProps, STEP_TWEEN_MS, TOTAL_LEVELS } from '../gameTypes'
import { LEVELS } from '../levels'
import { parseLevel } from '../levels/parseLevel'
import { fitCameraView } from '../scene/cameraRig'

const mockSceneProps: { current: SceneProps | null } = { current: null }

jest.mock('../ChicksScene', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react')
  return {
    ChicksScene: (props: SceneProps) => {
      const { onGraphicsStatus } = props
      useEffect(() => onGraphicsStatus?.('ready'), [onGraphicsStatus])
      mockSceneProps.current = props

      return null
    },
  }
})

// Injects one synthetic, guaranteed-to-drown level (id 9001, outside the 1..40
// shipped range) alongside the real pack so the death path doesn't need a
// shipped level's exact input sequence — see docs/games/chicks-challenge.md "Testing".
jest.mock('../levels', () => {
  const actual = jest.requireActual('../levels')
  const deathLevel = {
    id: 9001,
    title: 'Test Drown',
    grid: ['####', '#@~#', '####'],
    par: 1,
    solution: 'R',
  }

  return {
    ...actual,
    getLevelById: (id: number) => (id === deathLevel.id ? deathLevel : actual.getLevelById(id)),
  }
})

const CHAR_TO_KEY: Readonly<Record<string, string>> = {
  U: 'ArrowUp',
  D: 'ArrowDown',
  L: 'ArrowLeft',
  R: 'ArrowRight',
  W: ' ',
}

// Shipped levels carry no solution strings — the solver derives level 1's
// winning input sequence, exactly as the solver gate does (par === length).
const LEVEL1_SOLUTION = solve(parseLevel(LEVELS[0]!)).solution ?? ''

/** Presses one solution char and advances the STEP_TWEEN_MS consumption tick that applies it. */
function pressAndAdvance(char: string): void {
  const key = CHAR_TO_KEY[char]
  fireEvent.keyDown(window, { key })
  fireEvent.keyUp(window, { key })
  act(() => {
    jest.advanceTimersByTime(STEP_TWEEN_MS)
  })
}

function chipCount(grid: readonly string[]): number {
  return grid.join('').split('').filter((char) => char === 'c').length
}

describe('ChicksGame', () => {
  beforeEach(() => {
    jest.useFakeTimers()
    window.localStorage.clear()
    window.history.pushState({}, '', '/chicks-challenge')
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  it('renders the level-select grid with TOTAL_LEVELS tiles and correct lock states', () => {
    render(<ChicksGame />)

    expect(screen.getAllByTestId(/^level-tile-/)).toHaveLength(TOTAL_LEVELS)
    expect(screen.getByTestId('level-tile-1')).toHaveAttribute('data-unlocked', 'true')
    expect(screen.getByTestId('level-tile-2')).toHaveAttribute('data-unlocked', 'false')
  })

  it("shows the HUD with the level's chip count and par after selecting an unlocked level", () => {
    render(<ChicksGame />)

    fireEvent.click(screen.getByTestId('level-tile-1'))

    const level1 = LEVELS[0]!
    expect(screen.getByLabelText(`${chipCount(level1.grid)} chips remaining`)).toBeInTheDocument()
    expect(screen.getByLabelText(`0 of ${level1.par} moves`)).toBeInTheDocument()
    expect(screen.getByLabelText('Level 1')).toBeInTheDocument()
  })

  it('reaches the win overlay with 3 stars and unlocks level 2 after playing the shipped solution', () => {
    render(<ChicksGame />)
    fireEvent.click(screen.getByTestId('level-tile-1'))

    const level1 = LEVELS[0]!
    for (const char of LEVEL1_SOLUTION) {
      pressAndAdvance(char)
    }

    expect(screen.getByLabelText('Level complete')).toBeInTheDocument()
    expect(screen.getByLabelText('3 of 3 stars')).toBeInTheDocument()
    expect(screen.getByText(`${LEVEL1_SOLUTION.length} / ${level1.par} moves`)).toBeInTheDocument()

    const saved = JSON.parse(window.localStorage.getItem(PROGRESS_STORAGE_KEY) ?? '{}') as {
      unlockedLevel: number
      stars: Record<string, number>
    }
    expect(saved.unlockedLevel).toBe(2)
    expect(saved.stars['1']).toBe(3)
  })

  it('shows the hint banner while standing on the hint tile mid-run', () => {
    render(<ChicksGame />)
    fireEvent.click(screen.getByTestId('level-tile-1'))

    const level1 = LEVELS[0]!
    expect(level1.hint).toBeTruthy()

    // Level 1's hint tile sits directly below the start (phase1.ts grid); the
    // solver's winning route may legally skirt it, so step onto it directly.
    pressAndAdvance('D')

    expect(screen.getByTestId('hint-banner')).toHaveTextContent(level1.hint as string)
  })

  it('R restarts the level and resets the move counter', () => {
    render(<ChicksGame />)
    fireEvent.click(screen.getByTestId('level-tile-1'))

    const level1 = LEVELS[0]!
    pressAndAdvance(LEVEL1_SOLUTION[0]!)
    expect(screen.getByLabelText(`1 of ${level1.par} moves`)).toBeInTheDocument()

    fireEvent.keyDown(window, { key: 'r' })

    expect(screen.getByLabelText(`0 of ${level1.par} moves`)).toBeInTheDocument()
    expect(screen.getByLabelText(`${chipCount(level1.grid)} chips remaining`)).toBeInTheDocument()
  })

  it('ignores wait on a level where nothing moves on its own', () => {
    render(<ChicksGame />)
    fireEvent.click(screen.getByTestId('level-tile-1'))
    const level1 = LEVELS[0]!

    pressAndAdvance('W')
    expect(screen.getByLabelText(`0 of ${level1.par} moves`)).toBeInTheDocument()
  })

  it('counts a wait on a level with monsters', () => {
    window.history.pushState({}, '', '/chicks-challenge?level=26')
    render(<ChicksGame />)
    const bugPatrol = LEVELS.find((level) => level.id === 26)!

    pressAndAdvance('W')
    expect(screen.getByLabelText(`1 of ${bugPatrol.par} moves`)).toBeInTheDocument()
  })

  it('waits only when a tap lands on the chick, wherever the fit camera puts it', () => {
    window.history.pushState({}, '', '/chicks-challenge?level=26')
    render(<ChicksGame />)
    const level = LEVELS.find((candidate) => candidate.id === 26)!
    const start = parseLevel(level)
    const width = 600
    const height = 600
    const rotor = screen.getByTestId('chips-board-rotor')
    Object.defineProperty(rotor, 'offsetWidth', { configurable: true, value: width })
    Object.defineProperty(rotor, 'offsetHeight', { configurable: true, value: height })
    jest.spyOn(rotor, 'getBoundingClientRect').mockReturnValue({ bottom: height, height, left: 0, right: width, top: 0, width, x: 0, y: 0, toJSON: () => ({}) })
    const view = fitCameraView({ width, height }, start.width, start.height)
    act(() => {
      mockSceneProps.current!.renderedViewRef!.current = { camera: view, player: start.player.pos }
    })
    const pxPerTile = width / (2 * view.halfWidth)
    const tilePoint = (x: number, y: number): { clientX: number, clientY: number } => ({
      clientX: (x + 0.5 - (view.centerX - view.halfWidth)) * pxPerTile,
      clientY: (y + 0.5 + (view.centerY + view.halfHeight)) * pxPerTile,
    })
    const tap = (point: { clientX: number, clientY: number }): void => {
      const board = screen.getByTestId('chips-board')
      fireEvent.pointerDown(board, { ...point, buttons: 1, pointerId: 1, pointerType: 'mouse' })
      fireEvent.pointerUp(board, { ...point, pointerId: 1, pointerType: 'mouse' })
      act(() => {
        jest.advanceTimersByTime(STEP_TWEEN_MS)
      })
    }

    // The far corner from the chick is a stray tap, not a wait.
    const player = start.player.pos
    tap(tilePoint(player.x < start.width / 2 ? start.width - 1 : 0, player.y < start.height / 2 ? start.height - 1 : 0))
    expect(screen.getByLabelText(`0 of ${level.par} moves`)).toBeInTheDocument()

    tap(tilePoint(player.x, player.y))
    expect(screen.getByLabelText(`1 of ${level.par} moves`)).toBeInTheDocument()

    // Mid-tween the chick is drawn a tile short of its logical position: the
    // drawn chick is the target, the empty logical tile is not.
    const drawn = { x: player.x - 1, y: player.y }
    act(() => {
      mockSceneProps.current!.renderedViewRef!.current = { camera: view, player: drawn }
    })
    tap(tilePoint(player.x, player.y))
    expect(screen.getByLabelText(`1 of ${level.par} moves`)).toBeInTheDocument()
    tap(tilePoint(drawn.x, drawn.y))
    expect(screen.getByLabelText(`2 of ${level.par} moves`)).toBeInTheDocument()
  })

  it('signals the scene to nudge the chick when a move is rejected', () => {
    render(<ChicksGame />)
    fireEvent.click(screen.getByTestId('level-tile-1'))
    const level1 = LEVELS[0]!

    // Level 1 starts two tiles below its top wall.
    pressAndAdvance('U')
    pressAndAdvance('U')
    expect(mockSceneProps.current?.bump ?? null).toBeNull()
    pressAndAdvance('U')

    expect(screen.getByLabelText(`2 of ${level1.par} moves`)).toBeInTheDocument()
    expect(mockSceneProps.current?.bump).toEqual({ seq: 1, dir: 'up' })
    pressAndAdvance('U')
    expect(mockSceneProps.current?.bump).toEqual({ seq: 2, dir: 'up' })
  })

  it('vibrates on a bump unless the game is muted', () => {
    const vibrate = jest.fn(() => true)
    Object.defineProperty(window.navigator, 'vibrate', { configurable: true, value: vibrate })
    try {
      render(<ChicksGame />)
      fireEvent.click(screen.getByTestId('level-tile-1'))
      pressAndAdvance('U')
      pressAndAdvance('U')
      expect(vibrate).not.toHaveBeenCalled()
      pressAndAdvance('U')
      expect(vibrate).toHaveBeenCalledTimes(1)
    } finally {
      Reflect.deleteProperty(window.navigator, 'vibrate')
    }
  })

  it('buzzes once for a held press into a wall, and again for a fresh press', () => {
    const vibrate = jest.fn(() => true)
    Object.defineProperty(window.navigator, 'vibrate', { configurable: true, value: vibrate })
    try {
      render(<ChicksGame />)
      fireEvent.click(screen.getByTestId('level-tile-1'))
      pressAndAdvance('U')
      pressAndAdvance('U')

      // Held against the top wall: the press bumps, the repeats bump again.
      fireEvent.keyDown(window, { key: 'ArrowUp' })
      act(() => {
        jest.advanceTimersByTime(STEP_TWEEN_MS * 10)
      })
      expect(mockSceneProps.current?.bump?.seq).toBeGreaterThan(1)
      expect(vibrate).toHaveBeenCalledTimes(1)
      fireEvent.keyUp(window, { key: 'ArrowUp' })

      pressAndAdvance('U')
      expect(vibrate).toHaveBeenCalledTimes(2)
    } finally {
      Reflect.deleteProperty(window.navigator, 'vibrate')
    }
  })

  it('buzzes for each of two quick presses into a wall queued before a tick', () => {
    const vibrate = jest.fn(() => true)
    Object.defineProperty(window.navigator, 'vibrate', { configurable: true, value: vibrate })
    try {
      render(<ChicksGame />)
      fireEvent.click(screen.getByTestId('level-tile-1'))
      pressAndAdvance('U')
      pressAndAdvance('U')
      pressAndAdvance('U')
      expect(vibrate).toHaveBeenCalledTimes(1)

      // Two fresh presses land in the queue before either is played.
      fireEvent.keyDown(window, { key: 'ArrowUp' })
      fireEvent.keyUp(window, { key: 'ArrowUp' })
      fireEvent.keyDown(window, { key: 'ArrowUp' })
      fireEvent.keyUp(window, { key: 'ArrowUp' })
      act(() => {
        jest.advanceTimersByTime(STEP_TWEEN_MS * 4)
      })
      expect(vibrate).toHaveBeenCalledTimes(3)
    } finally {
      Reflect.deleteProperty(window.navigator, 'vibrate')
    }
  })

  it('stays still on a bump while muted', () => {
    const vibrate = jest.fn(() => true)
    Object.defineProperty(window.navigator, 'vibrate', { configurable: true, value: vibrate })
    window.localStorage.setItem('bwh.chicks-challenge.muted.v1', 'true')
    try {
      render(<ChicksGame />)
      fireEvent.click(screen.getByTestId('level-tile-1'))
      pressAndAdvance('U')
      pressAndAdvance('U')
      pressAndAdvance('U')
      expect(vibrate).not.toHaveBeenCalled()
    } finally {
      Reflect.deleteProperty(window.navigator, 'vibrate')
    }
  })

  it('undo takes back the last move, and stays disabled with nothing to undo', () => {
    render(<ChicksGame />)
    fireEvent.click(screen.getByTestId('level-tile-1'))
    const level1 = LEVELS[0]!
    expect(screen.getByTestId('undo-button')).toBeDisabled()

    pressAndAdvance('D')
    expect(screen.getByTestId('hint-banner')).toBeInTheDocument()
    expect(screen.getByTestId('undo-button')).toBeEnabled()

    fireEvent.click(screen.getByTestId('undo-button'))
    expect(screen.getByLabelText(`0 of ${level1.par} moves`)).toBeInTheDocument()
    expect(screen.queryByTestId('hint-banner')).not.toBeInTheDocument()
    expect(screen.getByTestId('undo-button')).toBeDisabled()
  })

  it('a restart mid-run can be undone with Z', () => {
    render(<ChicksGame />)
    fireEvent.click(screen.getByTestId('level-tile-1'))
    const level1 = LEVELS[0]!

    pressAndAdvance('U')
    pressAndAdvance('U')
    fireEvent.keyDown(window, { key: 'r' })
    expect(screen.getByLabelText(`0 of ${level1.par} moves`)).toBeInTheDocument()

    fireEvent.keyDown(window, { key: 'z' })
    expect(screen.getByLabelText(`2 of ${level1.par} moves`)).toBeInTheDocument()
    fireEvent.keyDown(window, { key: 'Backspace' })
    expect(screen.getByLabelText(`1 of ${level1.par} moves`)).toBeInTheDocument()
  })

  it('a restart after an undone restart still redraws the board', () => {
    render(<ChicksGame />)
    fireEvent.click(screen.getByTestId('level-tile-1'))
    pressAndAdvance('U')
    fireEvent.keyDown(window, { key: 'r' })
    fireEvent.keyDown(window, { key: 'z' })
    const before = { ...mockSceneProps.current! }

    // Undo left the move sequence at the restart's 0, so the scene can tell only by a new reset key.
    fireEvent.keyDown(window, { key: 'r' })
    const after = mockSceneProps.current!
    expect(after.resetKey !== before.resetKey || after.moveSeq < before.moveSeq).toBe(true)
    expect(after.state.moves).toBe(0)
  })

  it('undo from the death overlay revives the chick before the fatal step', () => {
    window.history.pushState({}, '', '/chips?level=9001')
    render(<ChicksGame />)

    pressAndAdvance('R')
    act(() => {
      jest.advanceTimersByTime(600)
    })
    const dialog = screen.getByRole('dialog', { name: 'You died' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Undo move' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByLabelText('0 of 1 moves')).toBeInTheDocument()
  })

  it('undo cancels a pending death overlay', () => {
    window.history.pushState({}, '', '/chips?level=9001')
    render(<ChicksGame />)

    pressAndAdvance('R')
    fireEvent.keyDown(window, { key: 'z' })
    act(() => {
      jest.advanceTimersByTime(600)
    })

    // (The synthetic level is unsolvable by design, so the stuck probe may still flag it.)
    expect(screen.queryByRole('dialog', { name: 'You died' })).not.toBeInTheDocument()
    expect(screen.getByLabelText('0 of 1 moves')).toBeInTheDocument()
  })

  it('Escape returns to level select', () => {
    render(<ChicksGame />)
    fireEvent.click(screen.getByTestId('level-tile-1'))
    expect(screen.getByLabelText('Level 1')).toBeInTheDocument()

    fireEvent.keyDown(window, { key: 'Escape' })

    expect(screen.getAllByTestId(/^level-tile-/)).toHaveLength(TOTAL_LEVELS)
  })

  it('dies on drowning and shows the death overlay after the death delay', () => {
    window.history.pushState({}, '', '/chips?level=9001')
    render(<ChicksGame />)

    pressAndAdvance('R')

    expect(screen.queryByLabelText('You died')).not.toBeInTheDocument()

    act(() => {
      jest.advanceTimersByTime(600)
    })

    expect(screen.getByLabelText('You died')).toBeInTheDocument()
  })

  it('restarting from the death overlay resets the move counter', () => {
    window.history.pushState({}, '', '/chips?level=9001')
    render(<ChicksGame />)

    pressAndAdvance('R')
    act(() => {
      jest.advanceTimersByTime(600)
    })
    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveAccessibleName('You died')

    // Both the HUD and the death overlay expose a "Restart level" button —
    // scope to the overlay to disambiguate.
    fireEvent.click(within(dialog).getByRole('button', { name: 'Restart level' }))

    expect(screen.getByLabelText('0 of 1 moves')).toBeInTheDocument()
  })

  it('jumps straight into a level via the ?level= dev jump without touching persisted unlock', () => {
    window.history.pushState({}, '', '/chips?level=2')
    render(<ChicksGame />)

    expect(screen.getByLabelText('Level 2')).toBeInTheDocument()

    fireEvent.keyDown(window, { key: 'Escape' })

    expect(screen.getByTestId('level-tile-2')).toHaveAttribute('data-unlocked', 'false')
  })
})
