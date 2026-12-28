import { shuffledDeck } from '../engine/cards'
import { applyMove, bestMove, type CardMove, type Column, dealTable, decodeMove, DRAW, encodeMove, finishingMoves, isLegal, isWon, type Move, type Table } from '../engine/table'
import { cards, seededRandom } from './testCards'

function table(overrides: { stock?: string, waste?: string, foundations?: number[], columns?: ([string, string] | string)[] }): Table {
  const columns = Array.from({ length: 7 }, (_, index): Column => {
    const column = overrides.columns?.[index] ?? ''
    const [down, up] = typeof column === 'string' ? ['', column] : column

    return { down: cards(down), up: cards(up) }
  })

  return { stock: cards(overrides.stock ?? ''), waste: cards(overrides.waste ?? ''), foundations: overrides.foundations ?? [0, 0, 0, 0], columns }
}

function move(from: CardMove['from'], to: CardMove['to'], count = 1): CardMove {
  return { type: 'cards', from, to, count }
}

function allCards({ stock, waste, foundations, columns }: Table): number[] {
  return [
    ...stock, ...waste, ...columns.flatMap(({ down, up }) => [...down, ...up]),
    ...foundations.flatMap((height, suit) => Array.from({ length: height }, (_, rank) => rank * 4 + suit)),
  ].sort((a, b) => a - b)
}

const PACK = Array.from({ length: 52 }, (_, card) => card)

describe('the deal', () => {
  it('puts one to seven cards in the columns, only the last face up, and 24 in the stock', () => {
    const dealt = dealTable(shuffledDeck(seededRandom(1)))

    expect(dealt.columns.map(({ down }) => down.length)).toEqual([0, 1, 2, 3, 4, 5, 6])
    expect(dealt.columns.map(({ up }) => up.length)).toEqual([1, 1, 1, 1, 1, 1, 1])
    expect(dealt.stock).toHaveLength(24)
    expect(allCards(dealt)).toEqual(PACK)
  })
})

describe('drawing', () => {
  const start = table({ stock: 'AS 2S 3S 4S 5S' })

  it('turns one card in draw 1', () => {
    expect(applyMove(start, DRAW, 1)).toEqual(table({ stock: 'AS 2S 3S 4S', waste: '5S' }))
  })

  it('turns three in draw 3, leaving the last one in play, and what is left when there are fewer', () => {
    const once = applyMove(start, DRAW, 3)!
    expect(once).toEqual(table({ stock: 'AS 2S', waste: '5S 4S 3S' }))
    expect(applyMove(once, DRAW, 3)).toEqual(table({ waste: '5S 4S 3S 2S AS' }))
  })

  it('turns the waste over into the same stock, as often as wanted', () => {
    let current = start
    for (let pass = 0; pass < 5; pass++) {
      while (current.stock.length > 0) current = applyMove(current, DRAW, 3)!
      current = applyMove(current, DRAW, 3)!
      expect(current).toEqual(start)
    }
  })

  it('is refused when no card is left to draw', () => {
    expect(applyMove(table({}), DRAW, 1)).toBeNull()
  })
})

describe('moving cards', () => {
  it('builds columns down in alternating colors', () => {
    const start = table({ waste: '6H', columns: ['7S', '7D', '7C', '6S', '8S'] })

    expect(isLegal(start, move('waste', 'c0'))).toBe(true)
    expect(isLegal(start, move('waste', 'c1'))).toBe(false)
    expect(isLegal(start, move('waste', 'c2'))).toBe(true)
    expect(isLegal(start, move('waste', 'c3'))).toBe(false)
    expect(isLegal(start, move('waste', 'c4'))).toBe(false)
  })

  it('takes only a king, or a run from a king, into an empty column', () => {
    const start = table({ waste: 'QH', columns: [['2C', 'KS QD'], 'JS'] })

    expect(isLegal(start, move('waste', 'c3'))).toBe(false)
    expect(isLegal(start, move('c0', 'c3', 1))).toBe(false)
    expect(applyMove(start, move('c0', 'c3', 2), 1)).toEqual(table({ waste: 'QH', columns: ['2C', 'JS', '', 'KS QD'] }))
  })

  it('moves part of a run and turns over the card it uncovers', () => {
    const start = table({ columns: [['3H 4H', '9S 8H 7S'], '8D', '10D'] })

    expect(applyMove(start, move('c0', 'c1', 1), 1)).toEqual(table({ columns: [['3H 4H', '9S 8H'], '8D 7S', '10D'] }))
    expect(applyMove(start, move('c0', 'c2', 3), 1)).toEqual(table({ columns: [['3H', '4H'], '8D', '10D 9S 8H 7S'] }))
    expect(applyMove(start, move('c0', 'c2', 4), 1)).toBeNull()
  })

  it('builds foundations up by suit from the ace, one card at a time, and lets the top card come back', () => {
    const start = table({ waste: '2H', foundations: [1, 1, 0, 0], columns: ['2S', '3S', 'AC'] })

    expect(isLegal(start, move('c0', 'f0'))).toBe(true)
    expect(isLegal(start, move('c0', 'f2'))).toBe(false)
    expect(isLegal(start, move('c1', 'f0'))).toBe(false)
    expect(isLegal(start, move('c2', 'f2'))).toBe(true)
    const played = applyMove(start, move('waste', 'f1'), 1)!
    expect(played.foundations).toEqual([1, 2, 0, 0])
    expect(applyMove(played, move('f1', 'c1'), 1)).toEqual(table({ foundations: [1, 1, 0, 0], columns: ['2S', '3S 2H', 'AC'] }))
  })
})

describe('tapping a card', () => {
  it('prefers the foundation, then a column with cards, then an empty column', () => {
    expect(bestMove(table({ waste: '2S', foundations: [1, 0, 0, 0], columns: ['3H'] }), cards('2S')[0]!)).toEqual(move('waste', 'f0'))
    expect(bestMove(table({ waste: '2S', columns: ['', '3H'] }), cards('2S')[0]!)).toEqual(move('waste', 'c1'))
    expect(bestMove(table({ waste: 'KS', columns: ['3H'] }), cards('KS')[0]!)).toEqual(move('waste', 'c1'))
  })

  it('takes the cards on top along', () => {
    expect(bestMove(table({ columns: ['8D 7S 6H', '9C'] }), cards('8D')[0]!)).toEqual(move('c0', 'c1', 3))
  })

  it('leaves a king that already has a column, a foundation card and a card with nowhere to go', () => {
    expect(bestMove(table({ columns: ['KS QH'] }), cards('KS')[0]!)).toBeNull()
    expect(bestMove(table({ foundations: [2, 0, 0, 0], columns: ['3H'] }), cards('2S')[0]!)).toBeNull()
    expect(bestMove(table({ columns: ['9S', '9H'] }), cards('9S')[0]!)).toBeNull()
  })
})

describe('finishing by itself', () => {
  const play = (start: Table, moves: readonly Move[], drawCount: 1 | 3): Table => moves.reduce((current, next) => applyMove(current, next, drawCount)!, start)

  it('waits until every card is face up', () => {
    expect(finishingMoves(table({ foundations: [13, 13, 13, 11], columns: [['QD', 'KD']] }), 1)).toBeNull()
  })

  it('plays out the columns and the stock', () => {
    const start = table({ stock: 'QS KS', waste: 'JS', foundations: [10, 11, 13, 11], columns: ['KH QD', 'KD QH'] })
    for (const drawCount of [1, 3] as const) {
      const moves = finishingMoves(start, drawCount)
      expect(moves).not.toBeNull()
      expect(isWon(play(start, moves!, drawCount))).toBe(true)
    }
  })

  it('leaves the game to the player when drawing three cannot reach the next card', () => {
    const start = table({ stock: 'KS JS QS', foundations: [10, 13, 13, 13] })

    expect(finishingMoves(start, 1)).not.toBeNull()
    expect(finishingMoves(start, 3)).toBeNull()
  })
})

it('writes every move as text and reads it back', () => {
  const moves: Move[] = [DRAW, move('waste', 'f3'), move('waste', 'c6'), move('c0', 'c1', 12), move('c2', 'f0'), move('f1', 'c4')]

  expect(moves.map(encodeMove)).toEqual(['d', 'w>f3', 'w>c6', 'c0>c1*12', 'c2>f0', 'f1>c4'])
  expect(moves.map(encodeMove).map(decodeMove)).toEqual(moves)
  for (const text of ['', 'x', 'c7>c1', 'f4>c1', 'c1>w', 'd d']) expect(decodeMove(text)).toBeNull()
})
