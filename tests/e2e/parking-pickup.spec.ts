import { inflateSync } from 'node:zlib'

import { expect, type Locator, type Page, test } from '@playwright/test'

const GAME_PROGRESS_STORAGE_KEY = 'bwh.cars-game.progress.v3'
const LEVEL_SNAPSHOT_STORAGE_KEY = 'bwh.cars-game.snapshot.v3'
const LEVEL_ONE_INTRO = /Tap a car with a clear road/

interface PngImage {
  height: number
  pixels: Uint8Array
  width: number
}

interface Region {
  height: number
  width: number
  x: number
  y: number
}

test.describe('Parking Pickup visual smoke', () => {
  test.setTimeout(300_000)

  test.beforeEach(async ({ page }) => {
    await resetGameStorage(page)
  })

  test('renders the parking, feeder, and board regions without the tutorial overlay', async ({ page }, testInfo) => {
    await page.goto('/parking-pickup')

    await expect(page.getByText('Parking Pickup')).toBeVisible()
    await page.getByTestId('level-tile-1').click()

    await expect(page.getByText(LEVEL_ONE_INTRO)).toBeVisible()
    await expect(page.getByRole('dialog')).toHaveCount(0)

    const canvas = page.locator('canvas').first()
    await expect(canvas).toBeVisible()
    await waitForCanvasRender(canvas)

    const screenshot = await canvas.screenshot()
    await testInfo.attach(`parking-pickup-${testInfo.project.name}.png`, {
      body: screenshot,
      contentType: 'image/png',
    })

    const image = parsePng(screenshot)
    const topRegion = regionFor(image, 0, 0, 1, 0.42)
    const parkingRegion = regionFor(image, 0, 0.34, 1, 0.24)
    const boardRegion = regionFor(image, 0.08, 0.58, 0.84, 0.32)

    expect(pixelRatio(image, topRegion, isGrassPixel)).toBeGreaterThan(0.35)
    expect(pixelRatio(image, parkingRegion, isAsphaltPixel)).toBeGreaterThan(0.18)
    expect(pixelRatio(image, boardRegion, isLotAsphaltPixel)).toBeGreaterThan(0.2)
  })

  test('boots to the level select with star tiles', async ({ page }) => {
    await page.goto('/parking-pickup')

    await expect(page.getByText('Parking Pickup')).toBeVisible()
    await expect(page.getByTestId('level-tile-1')).toHaveAttribute('data-unlocked', 'true')
    await expect(page.getByTestId('level-tile-2')).toHaveAttribute('data-unlocked', 'false')
    await expect(page.getByTestId('level-tile-25')).toBeVisible()
  })

  test('exposes the styled power-up and action controls', async ({ page, isMobile }) => {
    if (isMobile) {
      const session = await page.context().newCDPSession(page)
      await session.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 59, bottom: 34 } })
    }
    await page.goto('/parking-pickup')
    await page.getByTestId('level-tile-1').click()

    await expect(page.getByText(LEVEL_ONE_INTRO)).toBeVisible()
    if (isMobile) {
      const header = await page.locator('header').boundingBox()
      const toolbar = await page.getByRole('toolbar', { name: 'Game controls' }).boundingBox()
      await expect(page.locator('canvas')).toBeVisible()
      const board = await page.locator('canvas').boundingBox()
      expect(header!.y).toBeGreaterThanOrEqual(59)
      expect(board!.y).toBeGreaterThanOrEqual(header!.y + header!.height)
      expect(board!.y + board!.height).toBeLessThanOrEqual(page.viewportSize()!.height - 34)
      expect(toolbar!.y + toolbar!.height).toBeLessThanOrEqual(page.viewportSize()!.height - 34)
    }
    for (const name of [/^VIP, \d+$/, /^Shuffle, \d+$/, /^Fill, \d+$/, 'Open Spot', 'Reset', 'Level select', 'Tutorial']) {
      await expect(page.getByRole('button', { exact: true, name })).toBeVisible()
    }
  })

  test('retries unavailable graphics while preserving the level and safe controls', async ({ page, isMobile }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(String(error)))
    await blockGraphics(page)
    await page.goto('/parking-pickup')
    await page.getByTestId('level-tile-1').click()
    await expect(page.getByRole('alert')).toContainText('Your level is paused')
    const snapshot = await page.evaluate((key) => localStorage.getItem(key), LEVEL_SNAPSHOT_STORAGE_KEY)
    expect(snapshot).not.toBeNull()
    await page.getByRole('button', { name: 'Retry graphics' }).press('Enter')
    await expect(page.getByRole('alert')).toBeVisible()
    await expect(page.locator('canvas')).toHaveCount(0)
    for (const name of [/^VIP, \d+$/, /^Shuffle, \d+$/, /^Fill, \d+$/, 'Open Spot', 'Reset']) await expect(page.getByRole('button', { name, exact: true })).toBeDisabled()
    await expect(page.getByRole('button', { name: 'Mute sound' })).toBeEnabled()
    await page.getByRole('button', { name: 'Level select', exact: true }).click()
    await expect(page.getByTestId('level-tile-1')).toBeVisible()
    expect(await page.evaluate((key) => localStorage.getItem(key), LEVEL_SNAPSHOT_STORAGE_KEY)).toBe(snapshot)
    await page.getByTestId('level-tile-1').click()
    await expect(page.getByRole('alert')).toBeVisible()
    await page.evaluate(() => sessionStorage.setItem('parking-block-webgl', '0'))
    await page.getByRole('button', { name: 'Retry graphics' }).press('Enter')
    await expect(page.getByRole('alert')).toHaveCount(0)
    await expect(page.locator('canvas')).toBeVisible()
    expect(await page.evaluate((key) => localStorage.getItem(key), LEVEL_SNAPSHOT_STORAGE_KEY)).toBe(snapshot)
    const hint = page.getByTestId('tap-hint')
    await expect(hint).toBeVisible()
    const box = await hint.boundingBox()
    if (!box) throw new Error('Expected a car hint position')
    if (isMobile) await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
    else await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    await expect.poll(() => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}').state?.moves as number | undefined, LEVEL_SNAPSHOT_STORAGE_KEY)).toBe(1)
    expect(errors).toEqual([])
  })

  test('keeps graphics retry clickable above a saved failed level', async ({ page }) => {
    await loadNearCompleteLevel(page)
    await blockGraphics(page)
    await page.addInitScript((key) => {
      const snapshot = JSON.parse(localStorage.getItem(key)!)
      snapshot.state.failedLevel = { level: 1, reason: 'No matching car can board.' }
      localStorage.setItem(key, JSON.stringify(snapshot))
    }, LEVEL_SNAPSHOT_STORAGE_KEY)
    await page.goto('/parking-pickup')
    await expect(page.getByRole('alert')).toContainText('Your level is paused')
    await expect(page.getByRole('dialog', { name: 'Level 1 Failed' })).toHaveCount(0)
    const saved = await page.evaluate((key) => localStorage.getItem(key), LEVEL_SNAPSHOT_STORAGE_KEY)
    await page.getByRole('button', { name: 'Retry graphics' }).click()
    await expect(page.getByRole('alert')).toBeVisible()
    await page.evaluate(() => sessionStorage.setItem('parking-block-webgl', '0'))
    await page.getByRole('button', { name: 'Retry graphics' }).click()
    await expect(page.getByRole('alert')).toHaveCount(0)
    await expect(page.getByRole('dialog', { name: 'Level 1 Failed' })).toBeVisible()
    expect(await page.evaluate((key) => localStorage.getItem(key), LEVEL_SNAPSHOT_STORAGE_KEY)).toBe(saved)
    await page.getByRole('button', { name: 'Restart Level' }).click()
    await expect(page.getByRole('dialog', { name: 'Level 1 Failed' })).toHaveCount(0)
  })

  test('keeps playfield framing stable through confirmed Fill completion', async ({ page }, testInfo) => {
    await loadNearCompleteLevel(page)
    await page.goto('/parking-pickup')

    const canvas = page.locator('canvas').first()
    await expect(canvas).toBeVisible()
    await waitForCanvasRender(canvas)

    const beforeBox = await canvas.boundingBox()
    const beforeScreenshot = await canvas.screenshot()
    const beforeMetrics = visualLayoutMetrics(parsePng(beforeScreenshot))
    await testInfo.attach(`parking-pickup-before-complete-${testInfo.project.name}.png`, {
      body: beforeScreenshot,
      contentType: 'image/png',
    })

    await page.getByRole('button', { name: /^Fill, \d+$/ }).click()
    await expect(page.getByRole('heading', { name: 'Use Fill power-up?' })).toBeVisible()
    await page.getByRole('button', { name: 'Use Fill' }).click()
    await expect(page.getByRole('heading', { name: 'Level 1 Complete' })).toBeVisible({ timeout: 45_000 })
    await page.addStyleTag({ content: '[role="dialog"] { display: none !important; }' })
    await page.waitForTimeout(700)

    const afterBox = await canvas.boundingBox()
    const afterScreenshot = await canvas.screenshot()
    const afterMetrics = visualLayoutMetrics(parsePng(afterScreenshot))
    await testInfo.attach(`parking-pickup-after-complete-${testInfo.project.name}.png`, {
      body: afterScreenshot,
      contentType: 'image/png',
    })

    expect(afterBox?.width).toBeCloseTo(beforeBox?.width ?? 0, 0)
    expect(afterBox?.height).toBeCloseTo(beforeBox?.height ?? 0, 0)
    expect(afterMetrics.asphaltRatio).toBeGreaterThan(0.18)
    expect(afterMetrics.boardRatio).toBeGreaterThan(0.2)
    expect(Math.abs(afterMetrics.asphaltRatio - beforeMetrics.asphaltRatio)).toBeLessThan(0.08)
    expect(Math.abs(afterMetrics.boardRatio - beforeMetrics.boardRatio)).toBeLessThan(0.1)
  })
})

async function blockGraphics(page: Page): Promise<void> {
  await page.addInitScript(() => {
    sessionStorage.setItem('parking-block-webgl', '1')
    const original = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'getContext')!.value as typeof HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: Parameters<typeof original>) {
      if (['webgl', 'webgl2', 'experimental-webgl'].includes(args[0]) && sessionStorage.getItem('parking-block-webgl') === '1') return null
      return original.apply(this, args)
    } as typeof original
  })
}

async function resetGameStorage(page: Page): Promise<void> {
  await page.addInitScript(
    ({ progressKey, snapshotKey }) => {
      window.localStorage.removeItem(progressKey)
      window.localStorage.removeItem(snapshotKey)
    },
    {
      progressKey: GAME_PROGRESS_STORAGE_KEY,
      snapshotKey: LEVEL_SNAPSHOT_STORAGE_KEY,
    },
  )
}

async function loadNearCompleteLevel(page: Page): Promise<void> {
  await page.addInitScript(
    ({ progressKey, snapshotKey }) => {
      const parkingSlots = [
        { id: 'vip', kind: 'vip', unlocked: true, occupiedCarId: null, index: -1 },
        { id: 'slot-1', kind: 'regular', unlocked: true, occupiedCarId: 'red-car', index: 0 },
        { id: 'slot-2', kind: 'regular', unlocked: true, occupiedCarId: null, index: 1 },
        { id: 'slot-3', kind: 'regular', unlocked: true, occupiedCarId: null, index: 2 },
        { id: 'slot-4', kind: 'regular', unlocked: true, occupiedCarId: null, index: 3 },
        { id: 'slot-5', kind: 'regular', unlocked: false, occupiedCarId: null, index: 4 },
        { id: 'slot-6', kind: 'regular', unlocked: false, occupiedCarId: null, index: 5 },
        { id: 'slot-7', kind: 'regular', unlocked: false, occupiedCarId: null, index: 6 },
      ]
      const state = {
        version: 2,
        level: 1,
        seed: 12345,
        boardWidth: 24,
        boardHeight: 16,
        cars: [{
          id: 'red-car',
          color: 'red',
          colorHidden: false,
          direction: 'right',
          capacity: 4,
          length: 2,
          position: { x: 0, y: 0 },
          status: 'parked',
          parkingSlotId: 'slot-1',
          boarded: 0,
          tunnelId: null,
          sequence: 0,
        }],
        tunnels: [],
        passengerQueue: ['blue', 'yellow', 'purple', 'green'].map((color, index) => ({
          id: `red-passenger-${index}`,
          color,
        })),
        parkingSlots,
        powerUps: { vip: 0, shuffle: 0, fill: 1 },
        levelScore: 0,
        totalScore: 0,
        highScore: 0,
        moves: 1,
        maxRegularSlotsUsed: 1,
        maxRegularSlotsUnlocked: 4,
        powerUpsUsed: 0,
        lastMessage: 'Ready to complete.',
        completedLevel: null,
        failedLevel: null,
      }

      window.localStorage.setItem(progressKey, JSON.stringify({
        version: 3,
        unlockedLevel: 1,
        stars: {},
        totalScore: 0,
        highScore: 0,
        powerUps: { vip: 0, shuffle: 0, fill: 1 },
      }))
      window.localStorage.setItem(snapshotKey, JSON.stringify({ version: 3, state }))
    },
    {
      progressKey: GAME_PROGRESS_STORAGE_KEY,
      snapshotKey: LEVEL_SNAPSHOT_STORAGE_KEY,
    },
  )
}

async function waitForCanvasRender(canvas: Locator): Promise<void> {
  await expect
    .poll(async () => {
      const box = await canvas.boundingBox()

      return box === null ? 0 : Math.min(box.width, box.height)
    }, { timeout: 60_000 })
    .toBeGreaterThan(100)
}

function parsePng(buffer: Buffer): PngImage {
  const signature = buffer.subarray(0, 8)

  if (!signature.equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    throw new Error('Invalid PNG signature')
  }

  let offset = 8
  let width = 0
  let height = 0
  let bitDepth = 0
  let colorType = 0
  const idatChunks: Buffer[] = []

  while (offset < buffer.length) {
    const length = buffer.readUInt32BE(offset)
    const type = buffer.subarray(offset + 4, offset + 8).toString('ascii')
    const data = buffer.subarray(offset + 8, offset + 8 + length)

    if (type === 'IHDR') {
      width = data.readUInt32BE(0)
      height = data.readUInt32BE(4)
      bitDepth = data[8] ?? 0
      colorType = data[9] ?? 0
    } else if (type === 'IDAT') {
      idatChunks.push(data)
    } else if (type === 'IEND') {
      break
    }

    offset += length + 12
  }

  if (bitDepth !== 8 || (colorType !== 2 && colorType !== 6)) {
    throw new Error(`Unsupported PNG format: bit depth ${bitDepth}, color type ${colorType}`)
  }

  return unpackPngPixels(inflateSync(Buffer.concat(idatChunks)), width, height, colorType === 6 ? 4 : 3)
}

function unpackPngPixels(raw: Buffer, width: number, height: number, bytesPerPixel: number): PngImage {
  const stride = width * bytesPerPixel
  const pixels = new Uint8Array(width * height * 4)
  let rawOffset = 0
  let previous = Buffer.alloc(stride)

  for (let y = 0; y < height; y += 1) {
    const filter = raw[rawOffset] ?? 0
    rawOffset += 1

    const scanline = Buffer.from(raw.subarray(rawOffset, rawOffset + stride))
    rawOffset += stride

    unfilterScanline(scanline, previous, bytesPerPixel, filter)

    for (let x = 0; x < width; x += 1) {
      const source = x * bytesPerPixel
      const target = (y * width + x) * 4

      pixels[target] = scanline[source] ?? 0
      pixels[target + 1] = scanline[source + 1] ?? 0
      pixels[target + 2] = scanline[source + 2] ?? 0
      pixels[target + 3] = bytesPerPixel === 4 ? (scanline[source + 3] ?? 255) : 255
    }

    previous = scanline
  }

  return { height, pixels, width }
}

function unfilterScanline(scanline: Buffer, previous: Buffer, bytesPerPixel: number, filter: number): void {
  for (let index = 0; index < scanline.length; index += 1) {
    const left = index >= bytesPerPixel ? (scanline[index - bytesPerPixel] ?? 0) : 0
    const up = previous[index] ?? 0
    const upLeft = index >= bytesPerPixel ? (previous[index - bytesPerPixel] ?? 0) : 0
    const value = scanline[index] ?? 0

    if (filter === 1) {
      scanline[index] = (value + left) & 0xff
    } else if (filter === 2) {
      scanline[index] = (value + up) & 0xff
    } else if (filter === 3) {
      scanline[index] = (value + Math.floor((left + up) / 2)) & 0xff
    } else if (filter === 4) {
      scanline[index] = (value + paeth(left, up, upLeft)) & 0xff
    } else if (filter !== 0) {
      throw new Error(`Unsupported PNG filter: ${filter}`)
    }
  }
}

function paeth(left: number, up: number, upLeft: number): number {
  const estimate = left + up - upLeft
  const leftDistance = Math.abs(estimate - left)
  const upDistance = Math.abs(estimate - up)
  const upLeftDistance = Math.abs(estimate - upLeft)

  if (leftDistance <= upDistance && leftDistance <= upLeftDistance) {
    return left
  }

  return upDistance <= upLeftDistance ? up : upLeft
}

function regionFor(image: PngImage, x: number, y: number, width: number, height: number): Region {
  return {
    height: Math.max(1, Math.floor(image.height * height)),
    width: Math.max(1, Math.floor(image.width * width)),
    x: Math.floor(image.width * x),
    y: Math.floor(image.height * y),
  }
}

function pixelRatio(
  image: PngImage,
  region: Region,
  predicate: (red: number, green: number, blue: number, alpha: number) => boolean,
): number {
  let matching = 0
  let total = 0

  for (let y = region.y; y < Math.min(image.height, region.y + region.height); y += 1) {
    for (let x = region.x; x < Math.min(image.width, region.x + region.width); x += 1) {
      const index = (y * image.width + x) * 4
      const red = image.pixels[index] ?? 0
      const green = image.pixels[index + 1] ?? 0
      const blue = image.pixels[index + 2] ?? 0
      const alpha = image.pixels[index + 3] ?? 0

      total += 1

      if (predicate(red, green, blue, alpha)) {
        matching += 1
      }
    }
  }

  return total === 0 ? 0 : matching / total
}

function visualLayoutMetrics(image: PngImage): { asphaltRatio: number, boardRatio: number } {
  return {
    asphaltRatio: pixelRatio(image, regionFor(image, 0, 0.34, 1, 0.24), isAsphaltPixel),
    boardRatio: pixelRatio(image, regionFor(image, 0.08, 0.58, 0.84, 0.32), isLotAsphaltPixel),
  }
}

function isGrassPixel(red: number, green: number, blue: number, alpha: number): boolean {
  return alpha > 240 && green > 145 && green > red + 25 && green > blue + 25
}

function isAsphaltPixel(red: number, green: number, blue: number, alpha: number): boolean {
  return alpha > 240 && red >= 70 && red <= 170 && green >= 80 && green <= 180 && blue >= 95 && blue <= 200
}

function isLotAsphaltPixel(red: number, green: number, blue: number, alpha: number): boolean {
  return alpha > 240 && red >= 140 && red <= 215 && green >= 150 && green <= 220 && blue >= 165 && blue <= 235 && blue > red
}
