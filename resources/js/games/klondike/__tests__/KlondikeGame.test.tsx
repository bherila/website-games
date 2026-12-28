import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'

import { decodeDeck, encodeDeck, shuffledDeck } from '../engine/cards'
import { solve } from '../engine/solver'
import { decodeMove, encodeMove, type Move } from '../engine/table'
import { loadOptions, loadProgress, loadSavedRun } from '../gameProgress'
import { KLONDIKE_SAVE_STORAGE_KEY } from '../gameTypes'
import { KlondikeGame } from '../KlondikeGame'
import { cards, seededRandom } from './testCards'

/** Dealt so that the first column's ace can go up and the red nine fits the black ten. */
const DEAL = cards([
  'AS', '2S 9H', '3S 4S 10S', '5S 6S 7S KH', '8S 9S JS QS 4D', 'KS AC 2C 3C 4C 5D', '5C 6C 7C 8C 9C 10C KD',
  'JC QC KC AH 2H 3H 4H 5H 6H 7H 8H 10H JH QH AD 2D 3D 6D 7D 8D 9D 10D JD QD',
].join(' '))

function save(moves: readonly Move[], deck = DEAL): void {
  window.localStorage.setItem(KLONDIKE_SAVE_STORAGE_KEY, JSON.stringify({
    version: 1, drawCount: 1, winnable: true, deck: encodeDeck(deck), moves: moves.map(encodeMove).join(' '), elapsedSeconds: 30, counted: true,
  }))
}

function moves(): string | null {
  return screen.getByTestId('moves').textContent
}

beforeEach(() => window.localStorage.clear())

it('deals a winnable draw 1 game on the first visit, and saves it', async () => {
  render(<KlondikeGame random={seededRandom(11)} />)

  await waitFor(() => expect(loadSavedRun()).not.toBeNull())
  const run = loadSavedRun()!
  expect(run.options).toEqual({ drawCount: 1, winnable: true })
  const search = solve(decodeDeck(run.deck)!, 1)
  let step = search.next()
  while (!step.done) step = search.next()
  expect(step.value).not.toBeNull()
  expect(screen.getByRole('button', { name: 'Draw 1 · Winnable deal' })).toBeVisible()
  // Nothing has been played yet, so it is not a game played.
  expect(loadProgress().draws[1].gamesPlayed).toBe(0)
})

it('plays a tapped card, draws, and takes moves back', () => {
  save([])
  render(<KlondikeGame />)

  fireEvent.click(screen.getByRole('button', { name: 'Ace of spades, column 1' }))
  expect(screen.getByRole('button', { name: 'Ace of spades, on its foundation' })).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: '9 of hearts, column 2' }))
  expect(screen.getByRole('button', { name: '9 of hearts, column 3' })).toBeVisible()
  // The card it uncovered goes up on the ace.
  fireEvent.click(screen.getByRole('button', { name: '2 of spades, column 2' }))
  fireEvent.click(screen.getByRole('button', { name: 'Draw from the stock, 24 cards left' }))
  expect(screen.getByRole('button', { name: 'Queen of diamonds, drawn' })).toBeVisible()
  expect(screen.getByTestId('announcement')).toHaveTextContent('Drew Queen of diamonds')
  expect(moves()).toBe('4')

  for (let undo = 0; undo < 4; undo++) fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
  expect(moves()).toBe('0')
  expect(screen.getByRole('button', { name: 'Ace of spades, column 1' })).toBeVisible()
  expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled()
})

it('can be played from the keyboard', () => {
  save([])
  render(<KlondikeGame />)

  screen.getByTestId('stock').focus()
  fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' })
  expect(screen.getByRole('button', { name: 'Ace of spades, column 1' })).toHaveFocus()
  fireEvent.keyDown(document.activeElement!, { key: '0' })
  fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' })
  fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' })
  expect(screen.getByRole('button', { name: '10 of spades, column 3' })).toHaveFocus()
  fireEvent.keyDown(document.activeElement!, { key: 'ArrowLeft' })
  fireEvent.keyDown(document.activeElement!, { key: '3' })
  expect(screen.getByRole('button', { name: '9 of hearts, column 3' })).toBeVisible()
  // The focus stays where the card came from.
  expect(screen.getByRole('button', { name: '2 of spades, column 2' })).toHaveFocus()
  fireEvent.keyDown(document.activeElement!, { key: 'd' })
  expect(moves()).toBe('3')
  fireEvent.keyDown(document.activeElement!, { key: 'z' })
  expect(moves()).toBe('2')
})

it('changes the draw count and the guarantee with a new deal, and remembers them', async () => {
  save([])
  render(<KlondikeGame random={seededRandom(4)} />)
  fireEvent.click(screen.getByRole('button', { name: 'New game' }))
  fireEvent.click(await screen.findByRole('radio', { name: 'Draw 3' }))
  fireEvent.click(screen.getByRole('switch', { name: 'Guarantee winnable' }))
  expect(screen.getByText('Cards are shuffled at random. Some deals cannot be won.')).toBeInTheDocument()
  // Choosing changes nothing until the cards are dealt.
  expect(loadSavedRun()!.options).toEqual({ drawCount: 1, winnable: true })
  fireEvent.click(screen.getByRole('button', { name: 'Deal' }))

  await waitFor(() => expect(loadSavedRun()!.options).toEqual({ drawCount: 3, winnable: false }))
  expect(loadOptions()).toEqual({ drawCount: 3, winnable: false })
  fireEvent.click(await screen.findByRole('button', { name: 'Draw from the stock, 24 cards left' }))
  expect(screen.getByRole('button', { name: 'Draw from the stock, 21 cards left' })).toBeVisible()
})

it('restarts the same deal', async () => {
  save([decodeMove('c0>f0')!, decodeMove('d')!])
  render(<KlondikeGame />)
  fireEvent.click(screen.getByRole('button', { name: 'New game' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Restart this deal' }))

  expect(moves()).toBe('0')
  expect(loadSavedRun()!.deck).toBe(encodeDeck(DEAL))
})

it('finishes a game that has nothing left to decide, and records the win once', () => {
  jest.useFakeTimers()
  try {
    const random = seededRandom(11)
    let deck: number[] = []
    let solution: Move[] | null = null
    while (!solution) {
      deck = shuffledDeck(random)
      const search = solve(deck, 1)
      let step = search.next()
      while (!step.done) step = search.next()
      solution = step.value
    }
    save(solution.slice(0, -3), deck)
    render(<KlondikeGame />)
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }))
    for (let step = 0; step < 5; step++) act(() => { jest.advanceTimersByTime(100) })

    expect(screen.getByRole('dialog', { name: 'You won!' })).toBeVisible()
    expect(loadProgress().draws[1]).toMatchObject({ gamesWon: 1, bestMoves: solution.length })
    expect(window.localStorage.getItem(KLONDIKE_SAVE_STORAGE_KEY)).toBeNull()
  } finally {
    jest.useRealTimers()
  }
})
