import { expect, type Locator, type Page, test } from '@playwright/test'

import { encodeDeck, shuffledDeck } from '../../resources/js/games/klondike/engine/cards'
import { solve } from '../../resources/js/games/klondike/engine/solver'
import { encodeMove, type Move } from '../../resources/js/games/klondike/engine/table'

const SAVE_KEY = 'bwh.klondike.save.v1'
const PROGRESS_KEY = 'bwh.klondike.progress.v1'
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']

/** An ace, a two and a nine that can be played straight away, then the rest of the pack. */
const DEAL = [
  'AS', '2S 9H', '3S 4S 10S', '5S 6S 7S KH', '8S 9S JS QS 4D', 'KS AC 2C 3C 4C 5D', '5C 6C 7C 8C 9C 10C KD',
  'JC QC KC AH 2H 3H 4H 5H 6H 7H 8H 10H JH QH AD 2D 3D 6D 7D 8D 9D 10D JD QD',
].join(' ').split(' ').map((name) => RANKS.indexOf(name.slice(0, -1)) * 4 + 'SHCD'.indexOf(name.slice(-1)))

interface Saved { drawCount: number, winnable: boolean, deck: string, moves: string }

async function openWith(page: Page, deck: readonly number[], moves: readonly Move[] = []): Promise<void> {
  const saved = JSON.stringify({ version: 1, drawCount: 1, winnable: true, deck: encodeDeck(deck), moves: moves.map(encodeMove).join(' '), elapsedSeconds: 30, counted: true })
  await page.addInitScript(({ key, value }) => {
    if (sessionStorage.getItem('seeded') === null) localStorage.setItem(key, value)
    sessionStorage.setItem('seeded', '1')
  }, { key: SAVE_KEY, value: saved })
  await page.goto('/klondike')
}

async function saved(page: Page): Promise<Saved | null> {
  return page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null') as Saved | null, SAVE_KEY)
}

async function dragOnto(page: Page, card: Locator, target: Locator): Promise<void> {
  // A trial click waits for a card that is still gliding to come to rest.
  await card.click({ trial: true, position: { x: 10, y: 8 } })
  const from = (await card.boundingBox())!
  const to = (await target.boundingBox())!
  await page.mouse.move(from.x + from.width / 2, from.y + 8)
  await page.mouse.down()
  await page.mouse.move(to.x + to.width / 2, to.y + 20, { steps: 8 })
  await page.mouse.up()
}

test('plays by tapping and dragging, takes moves back and resumes after a reload', async ({ page }) => {
  await openWith(page, DEAL)
  await page.getByRole('button', { name: 'Ace of spades, column 1' }).click()
  await expect(page.getByRole('button', { name: 'Ace of spades, on its foundation' })).toBeVisible()

  const nine = page.getByRole('button', { name: /^9 of hearts/ })
  await dragOnto(page, nine, page.getByRole('button', { name: 'King of hearts, column 4' }))
  // Not a legal move, so it glides back.
  await expect(nine).toHaveAccessibleName('9 of hearts, column 2')
  await dragOnto(page, nine, page.getByRole('button', { name: '10 of spades, column 3' }))
  await expect(nine).toHaveAccessibleName('9 of hearts, column 3')

  await dragOnto(page, page.getByRole('button', { name: 'King of hearts, column 4' }), page.getByTestId('pile-c0'))
  await expect(page.getByRole('button', { name: 'King of hearts, column 1' })).toBeVisible()
  await expect(page.getByRole('button', { name: '7 of spades, column 4' })).toBeVisible()
  await page.getByTestId('stock').click()
  await expect(page.getByRole('button', { name: 'Queen of diamonds, drawn' })).toBeVisible()
  await expect(page.getByTestId('moves')).toHaveText('4')

  await page.reload()
  await expect(page.getByTestId('moves')).toHaveText('4')
  await expect(page.getByRole('button', { name: 'King of hearts, column 1' })).toBeVisible()
  await page.getByRole('button', { name: 'Undo' }).click()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByRole('button', { name: 'King of hearts, column 4' })).toBeVisible()
  await expect.poll(async () => (await saved(page))?.moves).toBe('c0>f0 c1>c2')
})

test('deals draw 3 with and without the guarantee', async ({ page }) => {
  await openWith(page, DEAL)
  await page.getByRole('button', { name: 'Draw 1 · Winnable deal' }).click()
  const dialog = page.getByRole('dialog', { name: 'New game' })
  await dialog.getByText('Draw 3', { exact: true }).click()
  await expect(dialog.getByRole('switch', { name: 'Guarantee winnable' })).toBeChecked()
  await dialog.getByRole('button', { name: 'Deal', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect.poll(() => saved(page)).toMatchObject({ drawCount: 3, winnable: true, moves: '' })
  const winnable = (await saved(page))!.deck
  await page.getByTestId('stock').click()
  await expect(page.getByTestId('stock')).toHaveAccessibleName('Draw from the stock, 21 cards left')

  await page.getByRole('button', { name: 'Draw 3 · Winnable deal' }).click()
  await dialog.getByRole('switch', { name: 'Guarantee winnable' }).click()
  await dialog.getByRole('button', { name: 'Deal', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Draw 3 · Random deal' })).toBeVisible()
  await expect.poll(async () => (await saved(page))?.deck).not.toBe(winnable)
})

test('plays a solved deal to the win and records it', async ({ page }) => {
  let deck: number[]
  let solution: Move[] | null = null
  do {
    deck = shuffledDeck(Math.random)
    const search = solve(deck, 1)
    let step = search.next()
    while (!step.done) step = search.next()
    solution = step.value
  } while (!solution)

  await openWith(page, deck, solution.slice(0, -2))
  await page.getByRole('button', { name: 'Finish' }).click()
  const won = page.getByRole('dialog', { name: 'You won!' })
  await expect(won).toBeVisible()
  await expect(won.getByTestId('fewest-moves')).toHaveText(String(solution.length))
  expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null') as unknown, PROGRESS_KEY))
    .toMatchObject({ draws: { 1: { gamesWon: 1, bestMoves: solution.length } } })

  await won.getByRole('button', { name: 'Deal again' }).click()
  await expect(won).toHaveCount(0)
  await expect(page.getByTestId('moves')).toHaveText('0')
})

test('suggests turning an upright phone, and plays sideways with bigger cards', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Only a phone gets turned')
  await openWith(page, DEAL)
  const card = page.getByRole('button', { name: 'King of hearts, column 4' })
  const hint = page.getByTestId('rotate-hint')
  await expect(hint).toBeVisible()
  const upright = (await card.boundingBox())!

  await page.setViewportSize({ width: 812, height: 375 })
  await expect(hint).toBeHidden()
  await expect.poll(async () => (await card.boundingBox())!.width).toBeGreaterThan(upright.width * 1.2)
  const toolbar = (await page.getByRole('toolbar', { name: 'Game controls' }).boundingBox())!
  const foundation = (await page.getByTestId('pile-f3').boundingBox())!
  expect(foundation.x + foundation.width).toBeLessThanOrEqual(toolbar.x)
  expect(foundation.y + foundation.height).toBeLessThanOrEqual(375)

  await dragOnto(page, page.getByRole('button', { name: 'Ace of spades, column 1' }), page.getByTestId('pile-f0'))
  await expect(page.getByRole('button', { name: 'Ace of spades, on its foundation' })).toBeVisible()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByTestId('moves')).toHaveText('0')

  // Having turned the phone once, the player knows.
  await page.setViewportSize({ width: 375, height: 812 })
  await page.reload()
  await expect(card).toBeVisible()
  await expect(hint).toHaveCount(0)
})
