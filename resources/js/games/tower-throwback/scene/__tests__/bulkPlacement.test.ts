import { bulkPlacementGrid } from '../bulkPlacement'

describe('bulkPlacementGrid', () => {
  it('tiles horizontally by item width', () => {
    expect(bulkPlacementGrid(6, 1, { floor: 3, x: 0 }, { floor: 3, x: 17 }).cells).toEqual([
      { floor: 3, x: 0 },
      { floor: 3, x: 6 },
      { floor: 3, x: 12 },
    ])
  })

  it('steps floors by storeys for two-storey units', () => {
    expect(bulkPlacementGrid(20, 2, { floor: 0, x: 0 }, { floor: 5, x: 39 }).cells).toEqual([
      { floor: 0, x: 0 },
      { floor: 0, x: 20 },
      { floor: 2, x: 0 },
      { floor: 2, x: 20 },
      { floor: 4, x: 0 },
      { floor: 4, x: 20 },
    ])
  })

  it('normalizes reversed drags across both axes', () => {
    expect(bulkPlacementGrid(4, 1, { floor: 4, x: 12 }, { floor: 2, x: 1 }).cells).toEqual([
      { floor: 2, x: 1 },
      { floor: 2, x: 5 },
      { floor: 2, x: 9 },
      { floor: 3, x: 1 },
      { floor: 3, x: 5 },
      { floor: 3, x: 9 },
      { floor: 4, x: 1 },
      { floor: 4, x: 5 },
      { floor: 4, x: 9 },
    ])
  })

  it('returns one anchor cell for a degenerate drag', () => {
    expect(bulkPlacementGrid(6, 1, { floor: 7, x: 9 }, { floor: 7, x: 9 }).cells).toEqual([{ floor: 7, x: 9 }])
  })

  it('returns one full-row cell per floor when the caller passes a per-tile row width', () => {
    expect(bulkPlacementGrid(12, 1, { floor: 1, x: 4 }, { floor: 3, x: 15 }).cells).toEqual([
      { floor: 1, x: 4 },
      { floor: 2, x: 4 },
      { floor: 3, x: 4 },
    ])
  })

  it.each([399, 400, 401])('reports truncation only when %i full cells exceed the limit', (count) => {
    const { cells, truncated } = bulkPlacementGrid(1, 1, { floor: 0, x: count - 1 }, { floor: 0, x: 0 })
    expect(truncated).toBe(count > 400)
    expect(cells).toHaveLength(Math.min(count, 400))
    expect(cells.at(-1)?.x).toBe(Math.min(count, 400) - 1)
  })

  it('ignores incomplete extra footprints on a reversed multi-storey grid', () => {
    const anchor = { x: 0, floor: 0 }
    const exact = bulkPlacementGrid(6, 2, { x: 124, floor: 40 }, anchor)
    expect(exact.cells).toHaveLength(400)
    expect(exact.truncated).toBe(false)
    const over = bulkPlacementGrid(6, 2, { x: 125, floor: 40 }, anchor)
    expect(over.truncated).toBe(true)
    expect(over.cells).toHaveLength(400)
  })

  it('caps large drags at 400 cells', () => {
    const { cells, truncated } = bulkPlacementGrid(1, 1, { floor: 0, x: 0 }, { floor: 99, x: 99 })

    expect(truncated).toBe(true)
    expect(cells).toHaveLength(400)
    expect(cells[0]).toEqual({ floor: 0, x: 0 })
    expect(cells.at(-1)).toEqual({ floor: 3, x: 99 })
  })
})
