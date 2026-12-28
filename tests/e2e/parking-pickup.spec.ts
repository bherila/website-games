import { readFileSync } from 'node:fs'

import { expect, type Page, test } from '@playwright/test'

const PROGRESS_KEY = 'bwh.parking-pickup.progress.v1'
const ROUND_KEY = 'bwh.parking-pickup.round.v1'
const LEVELS = JSON.parse(readFileSync('resources/js/games/parking-pickup/levels/levels.json', 'utf8')) as { solution: number[], vehicles: string[] }[]
const LEVEL_ONE = LEVELS[0]!

test.setTimeout(180_000)

const vehicles = (page: Page) => page.getByRole('group', { name: 'Vehicles in the lot' }).getByRole('button')
const savedMoves = (page: Page): Promise<string[] | undefined> => page.evaluate((key) => (JSON.parse(localStorage.getItem(key) ?? 'null') as { moves?: string[] } | null)?.moves, ROUND_KEY)

/** Touches or clicks the picture where a vehicle stands, as a player does. */
async function tapVehicle(page: Page, id: number, isMobile: boolean): Promise<void> {
  const box = (await page.locator(`[data-vehicle="${id}"]`).boundingBox())!
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
  if (isMobile) await page.touchscreen.tap(x, y)
  else await page.mouse.click(x, y)
  await expect(page.locator(`[data-vehicle="${id}"]`)).toHaveCount(0)
}

async function openLevelOne(page: Page): Promise<void> {
  await page.goto('/parking-pickup')
  await page.getByTestId('level-tile-1').click()
  await expect(vehicles(page)).toHaveCount(LEVEL_ONE.vehicles.length)
}

test('starts at the level select, whatever the first Parking Pickup left behind', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('bwh.cars-game.progress.v3', JSON.stringify({ version: 3, unlockedLevel: 20, stars: { 1: 3 } })))
  await page.goto('/parking-pickup')
  await expect(page.getByRole('heading', { name: 'Parking Pickup' })).toBeVisible()
  await expect(page.getByTestId('level-tile-1')).toHaveAttribute('data-unlocked', 'true')
  await expect(page.getByTestId('level-tile-2')).toHaveAttribute('data-unlocked', 'false')
  await expect(page.getByTestId(/^level-tile-\d+$/)).toHaveCount(LEVELS.length)
  await page.getByTestId('daily-challenge').click()
  await expect(page.getByRole('heading', { name: 'Level 1' })).toBeAttached()
})

test('wins the first level by tapping vehicles, and keeps the win', async ({ page, isMobile }, testInfo) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(String(error)))
  await openLevelOne(page)
  const picture = await page.locator('canvas').screenshot()
  await testInfo.attach('level-1.png', { body: picture, contentType: 'image/png' })
  // An empty canvas compresses to next to nothing.
  expect(picture.length).toBeGreaterThan(15_000)

  for (const id of LEVEL_ONE.solution) await tapVehicle(page, id, isMobile)
  const won = page.getByRole('dialog', { name: 'Everyone’s on the road' })
  await expect(won).toBeVisible({ timeout: 90_000 })
  await expect(won.getByRole('img', { name: '3 of 3 stars' })).toBeVisible()
  await won.getByRole('button', { name: 'Next level' }).click()
  await expect(page.getByRole('heading', { name: 'Level 2' })).toBeAttached()

  await page.reload()
  await expect(page.getByRole('heading', { name: 'Level 2' })).toBeAttached()
  await page.getByRole('button', { name: 'Level select' }).click()
  await expect(page.getByRole('button', { name: 'Level 1, 3 stars' })).toBeVisible()
  expect(errors).toEqual([])
})

test('picks an unfinished level up after a reload, undo included', async ({ page, isMobile }) => {
  await openLevelOne(page)
  await tapVehicle(page, LEVEL_ONE.solution[0]!, isMobile)
  expect(await savedMoves(page)).toEqual([String(LEVEL_ONE.solution[0])])
  await page.reload()
  await expect(vehicles(page)).toHaveCount(LEVEL_ONE.vehicles.length - 1)
  await page.getByRole('button', { name: 'Undo, 3' }).click()
  await expect(vehicles(page)).toHaveCount(LEVEL_ONE.vehicles.length)
  expect(await savedMoves(page)).toEqual([])
})

test('keeps the controls clear of phone cutouts', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Only phones have cutouts.')
  const session = await page.context().newCDPSession(page)
  await session.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 59, bottom: 34 } })
  await openLevelOne(page)
  const top = (await page.getByRole('button', { name: 'Level select' }).boundingBox())!
  const bottom = (await page.getByRole('toolbar', { name: 'Game controls' }).boundingBox())!
  const board = (await page.locator('canvas').boundingBox())!
  const height = page.viewportSize()!.height
  expect(top.y).toBeGreaterThanOrEqual(59)
  expect(board.y).toBeGreaterThanOrEqual(59)
  expect(board.y + board.height).toBeLessThanOrEqual(height - 34)
  expect(bottom.y + bottom.height).toBeLessThanOrEqual(height - 34)
})

test('retries unavailable graphics without losing the level', async ({ page, isMobile }) => {
  await openLevelOne(page)
  await tapVehicle(page, LEVEL_ONE.solution[0]!, isMobile)
  await page.addInitScript(() => {
    const original = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'getContext')!.value as (this: HTMLCanvasElement, ...args: unknown[]) => unknown
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: unknown[]) {
      return String(args[0]).includes('webgl') && sessionStorage.getItem('webgl') !== 'on' ? null : original.apply(this, args)
    } as typeof HTMLCanvasElement.prototype.getContext
  })
  await page.reload()
  await expect(page.getByRole('alert')).toContainText('Your level is paused')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('alert')).toBeVisible()
  await page.evaluate(() => sessionStorage.setItem('webgl', 'on'))
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(page.locator('canvas')).toBeVisible()
  await expect(vehicles(page)).toHaveCount(LEVEL_ONE.vehicles.length - 1)
})

test('remembers sound and shapes on this device', async ({ page }) => {
  await openLevelOne(page)
  await page.getByRole('button', { name: 'Mute sound' }).click()
  await page.getByRole('button', { name: 'Show shapes with the colors' }).click()
  await page.reload()
  await page.getByTestId('level-tile-1').click()
  await expect(page.getByRole('button', { name: 'Unmute sound' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Show shapes with the colors' })).toHaveAttribute('aria-pressed', 'true')
  expect(await page.evaluate((key) => localStorage.getItem(key), PROGRESS_KEY)).toBeNull()
})
