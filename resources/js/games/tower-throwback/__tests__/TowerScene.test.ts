import { injectUnit, makeTestState, placeShaft, placeSlabRow } from '../engine/__tests__/testState'
import { stepEngine } from '../engine/engine'
import { geometryFor, oneDimensionalGeometry, setTowerGeometry } from '../engine/towerGeometry'
import {
  beginPlacementDrag,
  bulkPlacementPreview,
  hoverPreviewRequiresClear,
  keyboardActionForKey,
  keyboardPlacementCommand,
  overlayRefreshRequired,
  towerSceneKeyboardBlocked,
} from '../TowerScene'

describe('bulkPlacementPreview', () => {
  it('leaves elevator landings and the entire live state unchanged until a drag is committed', () => {
    const state = makeTestState()
    placeSlabRow(state, 0, 0, 30)
    placeShaft(state, 'standard', 10, 0, 2)
    const shaft = state.shafts[0]
    if (!shaft) throw new Error('Expected the fixture elevator')
    const stops = shaft.stops
    const enabledStops = shaft.enabledStops
    const before = structuredClone({ ...state, rng: state.rng.state() })
    const command = { type: 'place', kind: 'slab', floor: 1, x: 10, widthTiles: 2 } as const

    // Moving over valid and invalid cells, then cancelling the preview, must
    // not paint a real floor or add an unsupported saved elevator landing.
    expect(bulkPlacementPreview(state, [command]).ghosts.map((ghost) => ghost.valid)).toEqual([true])
    const mixed = bulkPlacementPreview(state, [command, command])
    expect(mixed.ghosts.map((ghost) => ghost.valid)).toEqual([true, false])
    expect(mixed.quote).toEqual({ amount: 100, blockedCells: 1, reason: expect.any(String) })
    expect(bulkPlacementPreview(state, []).ghosts).toEqual([])

    expect({ ...state, rng: state.rng.state() }).toEqual(before)
    expect(state.shafts[0]).toBe(shaft)
    expect(shaft.stops).toBe(stops)
    expect(shaft.enabledStops).toBe(enabledStops)

    // The actual release still goes through the engine and adds its landing.
    expect(stepEngine(state, [command], 0)).toEqual(expect.arrayContaining([
      expect.objectContaining({ type: 'placed', kind: 'slab' }),
    ]))
    expect(shaft.stops).toEqual([0, 1])
    expect(shaft.enabledStops).toEqual([0, 1])
  })

  it('simulates bottom-to-top slab commands without mutating the live state', () => {
    const state = makeTestState()
    const { ghosts, quote } = bulkPlacementPreview(state, [
      { type: 'place', kind: 'slab', floor: 0, x: 0, widthTiles: 10 },
      { type: 'place', kind: 'slab', floor: 1, x: 0, widthTiles: 10 },
      { type: 'place', kind: 'slab', floor: 2, x: 0, widthTiles: 10 },
    ])

    expect(quote).toEqual({ amount: 1500, blockedCells: 0, reason: null })
    expect(ghosts.map((ghost) => ghost.valid)).toEqual([true, true, true])
    expect(state.units).toEqual([])
    expect(state.structureVersion).toBe(0)
    expect(state.grid.slab.some((cell) => cell !== 0)).toBe(false)
  })

  it('uses the validator prices for excavations and tall lobbies', () => {
    const state = makeTestState({ star: 3, maxStarReached: 3, lobbyHeight: 3 })
    placeSlabRow(state, 0, 0, 4)
    expect(bulkPlacementPreview(state, [{ type: 'place', kind: 'slab', floor: -1, x: 0, widthTiles: 5 }]).quote.amount).toBe(2500)
    expect(bulkPlacementPreview(state, [{ type: 'place', kind: 'lobby', floor: 0, x: 12, widthTiles: 20 }]).quote.amount).toBe(18_000)
  })

  it('validates on a scratch copy that keeps the live state’s geometry', () => {
    // Every private planning copy must carry the geometry: the engine's loan
    // planning clone, placement's floor-landing prediction, and this preview.
    // A slab added across an express shaft predicts new landings, which reads segments.
    const state = makeTestState({ star: 5, maxStarReached: 5 })
    injectUnit(state, { kind: 'slab', floor: 0, x: 0, width: 60, storeys: 1 })
    injectUnit(state, { kind: 'slab', floor: 2, x: 0, width: 60, storeys: 1 })
    placeShaft(state, 'express', 20, 0, 2)
    const segments = jest.fn(oneDimensionalGeometry.segments)
    const custom = { ...oneDimensionalGeometry, segments }
    setTowerGeometry(state, custom)
    bulkPlacementPreview(state, [{ type: 'place', kind: 'slab', floor: 1, x: 20, widthTiles: 2 }])
    const copies = segments.mock.calls.map(([queried]) => queried).filter((queried) => queried !== state)
    expect(copies.length).toBeGreaterThan(0)
    for (const copy of copies) expect(geometryFor(copy)).toBe(custom)
  })
})

describe('overlay refresh cadence', () => {
  it('refreshes on selection, every two seconds, or a structure change', () => {
    expect(overlayRefreshRequired('noise', null, 0, 1, 1)).toBe(true)
    expect(overlayRefreshRequired('noise', 'noise', 1.99, 1, 1)).toBe(false)
    expect(overlayRefreshRequired('noise', 'noise', 2, 1, 1)).toBe(true)
    expect(overlayRefreshRequired('noise', 'noise', 0, 2, 1)).toBe(true)
    expect(overlayRefreshRequired(null, 'noise', 0, 2, 1)).toBe(true)
    expect(overlayRefreshRequired(null, null, 10, 2, 1)).toBe(false)
  })
})

describe('canvas keyboard navigation', () => {
  it('maps navigation keys to encapsulated scene actions', () => {
    expect(keyboardActionForKey('ArrowLeft')).toEqual({ type: 'pan', dx: 40, dy: 0 })
    expect(keyboardActionForKey('D', true)).toEqual({ type: 'pan', dx: -120, dy: 0 })
    expect(keyboardActionForKey('+')).toEqual({ type: 'zoom', factor: 0.8 })
    expect(keyboardActionForKey('-')).toEqual({ type: 'zoom', factor: 1.25 })
    expect(keyboardActionForKey('Escape')).toEqual({ type: 'cancel' })
    expect(keyboardActionForKey('Enter')).toEqual({ type: 'activate' })
    expect(keyboardActionForKey('Tab')).toBeNull()
  })

  it('blocks canvas keyboard actions while play is paused or the renderer is unavailable', () => {
    expect(towerSceneKeyboardBlocked(false, false)).toBe(false)
    expect(towerSceneKeyboardBlocked(true, false)).toBe(true)
    expect(towerSceneKeyboardBlocked(false, true)).toBe(true)
    expect(towerSceneKeyboardBlocked(false, false, true)).toBe(true)
  })

  it('routes invalid keyboard placement through the engine rejection seam', () => {
    const state = makeTestState()
    const command = keyboardPlacementCommand(
      { isShaft: false, kind: 'officeS' },
      { floor: 20, x: 10 },
    )

    const events = stepEngine(state, [command], 0)

    expect(events).toEqual(expect.arrayContaining([
      expect.objectContaining({ type: 'placementRejected' }),
    ]))
    expect(state.units).toHaveLength(0)
  })
})

describe('placement drag sessions', () => {
  const officeTool = { isShaft: false, kind: 'officeS' } as const

  it('latches Shift bulk mode independently for consecutive drags', () => {
    const first = beginPlacementDrag(officeTool, { floor: 1, x: 10 }, 1, true)
    const second = beginPlacementDrag(officeTool, { floor: 2, x: 20 }, 2, true)

    expect(first).toMatchObject({ bulkMode: true, pointerId: 1 })
    expect(second).toMatchObject({ bulkMode: true, pointerId: 2 })
  })

  it('snapshots the selected tool and never enables grids for shafts', () => {
    const session = beginPlacementDrag(officeTool, { floor: 1, x: 10 }, 3, false)
    const shaft = beginPlacementDrag({ isShaft: true, kind: 'standard' }, { floor: 0, x: 5 }, 4, true)

    expect(session.tool).not.toBe(officeTool)
    expect(session.bulkMode).toBe(false)
    expect(shaft.bulkMode).toBe(false)
  })

  it('preserves an active drag but clears stale hover previews after a tool change', () => {
    expect(hoverPreviewRequiresClear(true, 'item:restroom', null)).toBe(false)
    expect(hoverPreviewRequiresClear(false, 'item:restroom', officeTool)).toBe(true)
    expect(hoverPreviewRequiresClear(false, 'item:officeS', officeTool)).toBe(false)
  })
})
