import { act, fireEvent, render, screen } from '@testing-library/react'

import { makeTestState, placeShaft, placeSlabRow } from '../engine/__tests__/testState'
import type { EngineCommand } from '../gameTypes'
import type { SelectedTool } from '../hud/BuildPalette'
import { TowerScene } from '../TowerScene'

const createSceneController = jest.fn()
jest.mock('../scene/sceneController', () => ({
  createSceneController: (canvas: HTMLCanvasElement) => createSceneController(canvas) as unknown,
}))

function stubController() {
  return {
    render: jest.fn(),
    setOverlay: jest.fn(),
    setEvalOverlay: jest.fn(),
    setCatchment: jest.fn(),
    setDiagnosticPalette: jest.fn(),
    setReducedMotion: jest.fn(),
    fitTower: jest.fn(),
    screenToTile: jest.fn(() => null),
    screenToWorld: jest.fn(() => ({ x: 0, y: 0 })),
    setGhost: jest.fn(),
    setPlacementRange: jest.fn(),
    panBy: jest.fn(),
    goToFloor: jest.fn(),
    getViewport: jest.fn(() => ({ centerFloor: 0, minFloor: 0, maxFloor: 1 })),
    getRenderMetrics: jest.fn(() => ({ drawCalls: 0, frameMs: 0, triangles: 0 })),
    zoomBy: jest.fn(),
    resize: jest.fn(),
    setContextLossHandlers: jest.fn<void, [{ onLost: () => void; onRestored: () => void }]>(),
    isReady: jest.fn(() => true),
    dispose: jest.fn(),
  }
}


function setup(tool: SelectedTool | null = { kind: 'officeS', isShaft: false }, shaftTop = 1) {
  const state = makeTestState()
  for (let floor = 0; floor <= shaftTop; floor += 1) placeSlabRow(state, floor, 0, 40)
  placeShaft(state, 'standard', 10, 0, shaftTop)
  const controller = stubController()
  const tile = { floor: 1, x: 10 }
  controller.screenToTile.mockImplementation(() => ({ ...tile }) as never)
  createSceneController.mockReturnValue(controller)
  const onPlaceCommand = jest.fn()
  const onSelectTile = jest.fn()
  const onToggleStop = jest.fn()
  const props = {
    engineState: state,
    commandQueueRef: { current: [] as EngineCommand[] },
    buildToolRef: { current: tool },
    onPlaceCommand, onSelectTile, onToggleStop,
  }
  const view = render(<TowerScene {...props} />)
  const canvas = screen.getByLabelText(/^Tower playfield/) as HTMLCanvasElement
  const captured = new Set<number>()
  canvas.setPointerCapture = (id) => { captured.add(id) }
  canvas.hasPointerCapture = (id) => captured.has(id)
  canvas.releasePointerCapture = (id) => { captured.delete(id) }
  return { ...view, props, controller, tile, onPlaceCommand, onSelectTile, onToggleStop, canvas }
}

function pointer(canvas: HTMLElement, type: string, pointerType = 'mouse', pointerId = 1): void {
  const event = new MouseEvent(type, { bubbles: true, button: 0, clientX: 20, clientY: type === 'pointermove' ? 40 : 20 })
  Object.defineProperties(event, { pointerId: { value: pointerId }, pointerType: { value: pointerType } })
  fireEvent(canvas, event)
}

beforeEach(() => createSceneController.mockReset())

describe('interrupted canvas gestures', () => {
  it.each(['mouse', 'touch', 'pen'])('cancels a captured %s placement when paused, including release after reopening', (pointerType) => {
    const scene = setup()
    pointer(scene.canvas!, 'pointerdown', pointerType)
    expect(scene.canvas!.hasPointerCapture(1)).toBe(true)
    scene.rerender(<TowerScene {...scene.props} paused />)
    expect(scene.canvas!.hasPointerCapture(1)).toBe(false)
    expect(scene.controller.setGhost).toHaveBeenLastCalledWith(null)
    scene.rerender(<TowerScene {...scene.props} />)
    pointer(scene.canvas!, 'pointerup', pointerType)
    expect(scene.onPlaceCommand).not.toHaveBeenCalled()
    pointer(scene.canvas!, 'pointerdown', pointerType)
    pointer(scene.canvas!, 'pointerup', pointerType)
    expect(scene.onPlaceCommand).toHaveBeenCalledTimes(1)
  })

  it.each(['Help', 'Loan', 'Inventory'])('cancels on a semantic %s modal even without a paused prop', async (label) => {
    const scene = setup()
    pointer(scene.canvas!, 'pointerdown')
    const modal = document.createElement('div')
    modal.setAttribute('aria-modal', 'true')
    modal.setAttribute('aria-label', label)
    await act(async () => { document.body.append(modal) })
    expect(scene.canvas!.hasPointerCapture(1)).toBe(false)
    await act(async () => { modal.remove() })
    pointer(scene.canvas!, 'pointerup')
    expect(scene.onPlaceCommand).not.toHaveBeenCalled()
  })

  it('blocks late resize, stop toggle, selection and camera input while covered', () => {
    const scene = setup(null)
    pointer(scene.canvas!, 'pointerdown')
    scene.rerender(<TowerScene {...scene.props} paused />)
    scene.tile.floor = 2
    pointer(scene.canvas!, 'pointermove')
    pointer(scene.canvas!, 'pointerup')
    fireEvent.wheel(scene.canvas!, { deltaY: 100 })
    expect(scene.onPlaceCommand).not.toHaveBeenCalled()
    expect(scene.onSelectTile).not.toHaveBeenCalled()
    expect(scene.onToggleStop).not.toHaveBeenCalled()
    expect(scene.controller.panBy).not.toHaveBeenCalled()
    expect(scene.controller.zoomBy).not.toHaveBeenCalled()
  })

  it.each(['pointercancel', 'lostpointercapture'])('cancels mouse gestures on %s', (eventName) => {
    const scene = setup()
    pointer(scene.canvas!, 'pointerdown')
    pointer(scene.canvas!, eventName)
    pointer(scene.canvas!, 'pointerup')
    expect(scene.onPlaceCommand).not.toHaveBeenCalled()
    expect(scene.canvas!.hasPointerCapture(1)).toBe(false)
  })

  it('cancels pending input on renderer context loss and requires a fresh gesture after recovery', () => {
    const scene = setup()
    pointer(scene.canvas!, 'pointerdown', 'touch')
    const handlers = scene.controller.setContextLossHandlers.mock.calls[0]![0] as { onLost: () => void; onRestored: () => void }
    act(() => handlers.onLost())
    pointer(scene.canvas!, 'pointerup', 'touch')
    expect(scene.onPlaceCommand).not.toHaveBeenCalled()
    act(() => handlers.onRestored())
    pointer(scene.canvas!, 'pointerdown', 'touch')
    pointer(scene.canvas!, 'pointerup', 'touch')
    expect(scene.onPlaceCommand).toHaveBeenCalledTimes(1)
  })
})

describe('deliberate placement', () => {
  it.each([false, true])('abandons an escaped drag even with focus off canvas (bulk %s)', (bulk) => {
    const { canvas, controller, onPlaceCommand } = setup()
    if (bulk) fireEvent.keyDown(window, { key: 'Shift' })
    pointer(canvas, 'pointerdown')
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(canvas.hasPointerCapture(1)).toBe(false)
    expect(controller.setGhost).toHaveBeenLastCalledWith(null)
    expect(controller.setPlacementRange).toHaveBeenLastCalledWith([])
    pointer(canvas, 'pointerup')
    expect(onPlaceCommand).not.toHaveBeenCalled()
    pointer(canvas, 'pointerdown')
    pointer(canvas, 'pointerup')
    expect(onPlaceCommand).toHaveBeenCalledTimes(1)
  })

  it.each([false, true])('discards off-map releases but permits dragging back inside (bulk %s)', (bulk) => {
    const { canvas, controller, onPlaceCommand } = setup()
    if (bulk) fireEvent.keyDown(window, { key: 'Shift' })
    pointer(canvas, 'pointerdown')
    controller.screenToTile.mockReturnValueOnce(null)
    pointer(canvas, 'pointerup')
    expect(onPlaceCommand).not.toHaveBeenCalled()
    expect(controller.setGhost).toHaveBeenLastCalledWith(null)
    pointer(canvas, 'pointerdown')
    controller.screenToTile.mockReturnValueOnce(null)
    pointer(canvas, 'pointermove')
    expect(controller.setGhost).toHaveBeenLastCalledWith(null)
    pointer(canvas, 'pointermove')
    pointer(canvas, 'pointerup')
    expect(onPlaceCommand).toHaveBeenCalledTimes(1)
  })

  it('leaves modified browser keys alone and still pans on held Shift + arrow', () => {
    const { canvas, controller, onPlaceCommand } = setup()
    for (const key of ['+', '-', 's', 'ArrowLeft', 'Enter']) {
      for (const modifier of ['ctrlKey', 'metaKey', 'altKey']) {
        expect(fireEvent.keyDown(canvas, { key, [modifier]: true })).toBe(true)
      }
    }
    expect(controller.panBy).not.toHaveBeenCalled()
    expect(controller.zoomBy).not.toHaveBeenCalled()
    expect(onPlaceCommand).not.toHaveBeenCalled()
    fireEvent.keyDown(canvas, { key: 'ArrowLeft', shiftKey: true, repeat: true })
    expect(controller.panBy).toHaveBeenCalledWith(120, 0)
  })

  it('projects the center after camera input and commits only once per Enter press', () => {
    const { canvas, tile, controller, onPlaceCommand } = setup()
    jest.spyOn(canvas, 'getBoundingClientRect').mockReturnValue(new DOMRect(12, 10, 600, 300))
    fireEvent.focus(canvas)
    expect(controller.screenToTile).toHaveBeenLastCalledWith(300, 150)
    expect(controller.setGhost).toHaveBeenLastCalledWith(expect.objectContaining(tile))
    tile.x = 14
    fireEvent.keyDown(canvas, { key: 'ArrowRight' })
    expect(canvas.dataset.towerTargetX).toBe('14')
    tile.x = 16
    fireEvent.keyDown(canvas, { key: '+' })
    expect(controller.setGhost).toHaveBeenLastCalledWith(expect.objectContaining(tile))
    fireEvent.keyDown(canvas, { key: 'Enter' })
    for (let i = 0; i < 3; i++) fireEvent.keyDown(canvas, { key: 'Enter', repeat: true })
    expect(onPlaceCommand).toHaveBeenCalledTimes(1)
    expect(onPlaceCommand).toHaveBeenLastCalledWith(expect.objectContaining(tile))
    fireEvent.keyDown(canvas, { key: 'Enter' })
    expect(onPlaceCommand).toHaveBeenCalledTimes(2)
    fireEvent.blur(canvas)
    expect(controller.setGhost).toHaveBeenLastCalledWith(null)
    expect(canvas.dataset.towerTargetX).toBeUndefined()
  })
})

describe('shaft resize preview', () => {
  function startResize() {
    const scene = setup(null, 5)
    scene.tile.floor = 6
    pointer(scene.canvas, 'pointerdown')
    scene.tile.floor = 4
    pointer(scene.canvas, 'pointermove')
    return scene
  }

  it('warns before losing stops and clears the warning on extension, invalid targets and Escape', () => {
    const { canvas, tile, onPlaceCommand } = startResize()
    const readout = screen.getByTestId('shaft-resize-readout')
    expect(readout).toHaveTextContent('refund')
    expect(readout).toHaveTextContent('Removes 2 stops. Tenants who lose access to the lobby may move out.')
    tile.floor = 5
    pointer(canvas, 'pointermove')
    expect(readout).toHaveTextContent('Removes 1 stop.')
    tile.floor = 7
    pointer(canvas, 'pointermove')
    expect(readout).toHaveTextContent('cost')
    expect(readout).not.toHaveTextContent('Tenants')
    tile.floor = 0
    pointer(canvas, 'pointermove')
    expect(readout).not.toHaveTextContent(/Tenants|refund|cost/)
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByTestId('shaft-resize-readout')).toBeNull()
    pointer(canvas, 'pointerup')
    expect(onPlaceCommand).not.toHaveBeenCalled()
  })

  it.each([true, false])('clears an off-map quote without dropping capture (return inside %s)', (returns) => {
    const { canvas, controller, tile, onPlaceCommand } = startResize()
    expect(screen.getByTestId('shaft-resize-readout')).toHaveTextContent('refund')
    controller.screenToTile.mockReturnValueOnce(null)
    pointer(canvas, 'pointermove')
    expect(screen.queryByTestId('shaft-resize-readout')).toBeNull()
    expect(controller.setGhost).toHaveBeenLastCalledWith(null)
    expect(controller.setPlacementRange).toHaveBeenLastCalledWith([])
    if (returns) {
      tile.floor = 5
      pointer(canvas, 'pointermove')
      expect(screen.getByTestId('shaft-resize-readout')).toHaveTextContent('Removes 1 stop.')
    } else {
      controller.screenToTile.mockReturnValueOnce(null)
    }
    pointer(canvas, 'pointerup')
    expect(onPlaceCommand).toHaveBeenCalledTimes(returns ? 1 : 0)
    if (returns) expect(onPlaceCommand).toHaveBeenCalledWith(expect.objectContaining({ type: 'resizeShaft', topFloor: 4 }))
    expect(screen.queryByTestId('shaft-resize-readout')).toBeNull()
  })
})

describe('construction quotes', () => {
  it('clears the hover quote when moving back to the palette but keeps a captured drag', () => {
    const { canvas, controller } = setup({ kind: 'slab', isShaft: false })
    pointer(canvas, 'pointermove')
    pointer(canvas, 'pointermove')
    expect(screen.getByTestId('placement-readout')).toHaveTextContent('Overlaps an existing floor')
    pointer(canvas, 'pointerleave')
    expect(screen.queryByTestId('placement-readout')).toBeNull()
    expect(controller.setGhost).toHaveBeenLastCalledWith(null)
    pointer(canvas, 'pointerdown')
    pointer(canvas, 'pointerleave')
    expect(screen.getByTestId('placement-readout')).toBeVisible()
    pointer(canvas, 'pointercancel')
    expect(screen.queryByTestId('placement-readout')).toBeNull()
  })

  it('quotes a shaft span, updates the shortfall and clears after release', () => {
    const { props, tile, canvas, rerender, onPlaceCommand } = setup({ kind: 'standard', isShaft: true })
    tile.x = 20
    tile.floor = 0
    pointer(canvas, 'pointerdown')
    tile.floor = 4
    pointer(canvas, 'pointermove')
    const quote = screen.getByTestId('placement-readout')
    expect(quote).toHaveTextContent('$70,000 cost')
    expect(quote).not.toHaveTextContent('Short by')
    props.engineState.funds = 60_000
    rerender(<TowerScene {...props} />)
    expect(quote).toHaveTextContent('Short by $10,000')
    pointer(canvas, 'pointerup')
    expect(onPlaceCommand).toHaveBeenCalledTimes(1)
    expect(screen.queryByTestId('placement-readout')).toBeNull()
  })

  it('shows the validator reason before keyboard activation and updates it when panning', () => {
    const { tile, canvas, onPlaceCommand } = setup({ kind: 'slab', isShaft: false })
    tile.floor = 3
    fireEvent.focus(canvas)
    const quote = screen.getByTestId('placement-readout')
    expect(quote).toHaveTextContent(/below/)
    expect(onPlaceCommand).not.toHaveBeenCalled()
    tile.floor = 2
    fireEvent.keyDown(canvas, { key: 'ArrowDown' })
    expect(quote).toHaveTextContent('$50 cost')
    expect(quote).not.toHaveTextContent(/below/)
    fireEvent.blur(canvas)
    expect(screen.queryByTestId('placement-readout')).toBeNull()
  })

  it('warns only when more than 400 full cells fit and submits the same ordered prefix', () => {
    const { tile, canvas, onPlaceCommand } = setup({ kind: 'officeS', isShaft: false })
    tile.floor = 1
    tile.x = 0
    fireEvent.keyDown(window, { key: 'Shift' })
    pointer(canvas, 'pointerdown')
    tile.floor = 20
    tile.x = 119
    pointer(canvas, 'pointermove')
    const quote = screen.getByTestId('placement-readout')
    expect(quote).not.toHaveTextContent('Grid limited')
    tile.floor = 21
    pointer(canvas, 'pointermove')
    expect(quote).toHaveTextContent('Grid limited to 400 cells')
    pointer(canvas, 'pointerup')
    expect(onPlaceCommand).toHaveBeenCalledTimes(400)
    expect(onPlaceCommand).toHaveBeenLastCalledWith({ type: 'place', kind: 'officeS', floor: 20, x: 114 })
    expect(screen.queryByTestId('placement-readout')).toBeNull()
  })

  it('quotes only valid bulk rows, counts blocked cells and preserves the submitted batch', () => {
    const { tile, canvas, onPlaceCommand } = setup({ kind: 'slab', isShaft: false })
    fireEvent.keyDown(window, { key: 'Shift' })
    pointer(canvas, 'pointerdown')
    tile.floor = 3
    pointer(canvas, 'pointermove')
    const quote = screen.getByTestId('placement-readout')
    expect(quote).toHaveTextContent('$100 cost')
    expect(quote).toHaveTextContent('1 blocked cell')
    pointer(canvas, 'pointerup')
    expect(onPlaceCommand).toHaveBeenCalledTimes(3)
    expect(screen.queryByTestId('placement-readout')).toBeNull()
  })
})

describe('keyboard heatmap inspection', () => {
  it.each(['noise', 'congestion', null] as const)('samples %s at the center without toggling a stop', (overlay) => {
    jest.useFakeTimers()
    try {
      const { props, rerender, canvas, onToggleStop, onSelectTile, tile } = setup(null)
      const onOverlaySample = jest.fn()
      rerender(<TowerScene {...props} overlay={overlay} onOverlaySample={onOverlaySample} />)
      act(() => jest.advanceTimersByTime(20))
      fireEvent.keyDown(canvas, { key: 'Enter' })
      fireEvent.keyDown(canvas, { key: 'Enter', repeat: true })
      expect(onOverlaySample).toHaveBeenCalledTimes(1)
      expect(onOverlaySample).toHaveBeenCalledWith(overlay ? expect.objectContaining({ ...tile, kind: overlay }) : null)
      expect(onSelectTile).toHaveBeenCalledWith(tile)
      expect(onToggleStop).not.toHaveBeenCalled()
    } finally {
      jest.useRealTimers()
    }
  })

  it('keeps building separate from heatmap inspection', () => {
    const { props, rerender, canvas, onPlaceCommand } = setup()
    const onOverlaySample = jest.fn()
    rerender(<TowerScene {...props} overlay="noise" onOverlaySample={onOverlaySample} />)
    fireEvent.keyDown(canvas, { key: 'Enter' })
    expect(onPlaceCommand).toHaveBeenCalledTimes(1)
    expect(onOverlaySample).not.toHaveBeenCalled()
  })
})
