import { inflateSync } from 'node:zlib'

import { expect, type Locator, type Page, test } from '@playwright/test'

const GAME_PROGRESS_STORAGE_KEY = 'bwh.parking-pickup.progress.v1'
const LEVEL_SNAPSHOT_STORAGE_KEY = 'bwh.parking-pickup.round.v1'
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
    const topRegion = regionFor(image, 0, 0, 1, 0.1)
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
    await expect(page.getByTestId('level-tile-40')).toBeVisible()
    await expect(page.getByTestId('level-tile-40')).toHaveAttribute('data-unlocked', 'false')
    await expect(page.getByText(/40 new levels!/)).toBeVisible()
  })

  test('exposes the styled power-up and action controls', async ({ page, isMobile }) => {
    const session = isMobile ? await page.context().newCDPSession(page) : null
    await session?.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 59, bottom: 34 } })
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
    for (const name of ['Undo, 3', 'Tow, 1', 'Open space, 100', 'Restart', 'Level select', 'Show shapes with the colors', 'Mute sound', 'Enter fullscreen']) {
      await expect(page.getByRole('button', { exact: true, name })).toBeVisible()
    }
    if (session) {
      await session.send('Emulation.setSafeAreaInsetsOverride', { insets: { left: 24, right: 24, bottom: 21, top: 0 } })
      await page.setViewportSize({ width: 667, height: 320 })
      await expect(page.locator('canvas')).toHaveCSS('height', '299px')
      const targets = await page.locator('[data-vehicle]').evaluateAll((buttons) => buttons.map((button) => button.getBoundingClientRect().toJSON() as DOMRect))
      expect(targets).toHaveLength(2)
      for (const [index, box] of targets.entries()) {
        expect(box.width).toBeGreaterThanOrEqual(44)
        expect(box.height).toBeGreaterThanOrEqual(44)
        expect(box.left).toBeGreaterThanOrEqual(24)
        expect(box.right).toBeLessThanOrEqual(667 - 24)
        expect(box.bottom).toBeLessThanOrEqual(320 - 21)
        for (const other of targets.slice(index + 1)) {
          expect(box.top >= other.bottom || box.bottom <= other.top || box.right <= other.left || box.left >= other.right).toBe(true)
        }
      }
      const first = page.locator('[data-vehicle="1"]')
      await first.tap()
      await expect(first).toHaveCount(0)
      await expect(page.getByRole('button', { name: 'Undo, 3' })).toBeEnabled()
    }
  })

  test('counts every tap of two quick thumbs', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'Needs a touch screen')
    const session = await page.context().newCDPSession(page)
    await loadRound(page, 3, [])
    for (const viewport of [{ width: 375, height: 812 }, { width: 740, height: 360 }]) {
      await page.setViewportSize(viewport)
      await page.goto('/parking-pickup')
      await waitForCanvasRender(page.locator('canvas'))
      const ids = [3, 2, 5, 1]
      const points = []
      for (const [index, id] of ids.entries()) {
        const box = await page.locator(`[data-vehicle="${id}"]`).boundingBox()
        if (!box) throw new Error('Missing car')
        points.push({ id: index % 2, x: box.x + box.width / 2, y: box.y + box.height / 2 })
      }
      // Each finger lands before the other lifts. `touchEnd` names the finger that lifts.
      for (const [index, point] of points.entries()) {
        await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [...points.slice(Math.max(0, index - 1), index), point] })
        if (index) await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [points[index - 1]!] })
      }
      await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      await expect.poll(() => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}').moves as string[] | undefined, LEVEL_SNAPSHOT_STORAGE_KEY)).toEqual(ids.map(String))
      expect(await page.evaluate(() => window.visualViewport?.scale)).toBe(1)
    }
  })

  test('retries unavailable graphics while preserving the level and safe controls', async ({ page, isMobile }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(String(error)))
    await loadRound(page, 1, [])
    await blockGraphics(page)
    await page.goto('/parking-pickup')
    await expect(page.getByRole('alert')).toContainText('Your level is paused')
    const snapshot = await page.evaluate((key) => localStorage.getItem(key), LEVEL_SNAPSHOT_STORAGE_KEY)
    expect(snapshot).not.toBeNull()
    await page.getByRole('button', { name: 'Try again' }).press('Enter')
    await expect(page.getByRole('alert')).toBeVisible()
    await expect(page.locator('canvas')).toHaveCount(0)
    for (const name of ['Undo, 3', 'Tow, 1', 'Open space, 100', 'Restart']) await expect(page.getByRole('button', { name, exact: true })).toBeDisabled()
    await expect(page.getByRole('button', { name: 'Mute sound' })).toBeEnabled()
    await page.getByRole('button', { name: 'Level select', exact: true }).click()
    await expect(page.getByTestId('level-tile-1')).toBeVisible()
    expect(await page.evaluate((key) => localStorage.getItem(key), LEVEL_SNAPSHOT_STORAGE_KEY)).toBe(snapshot)
    await page.getByTestId('level-tile-1').click()
    await expect(page.getByRole('alert')).toBeVisible()
    await page.evaluate(() => sessionStorage.setItem('parking-block-webgl', '0'))
    await page.getByRole('button', { name: 'Try again' }).press('Enter')
    await expect(page.getByRole('alert')).toHaveCount(0)
    await expect(page.locator('canvas')).toBeVisible()
    expect(await page.evaluate((key) => localStorage.getItem(key), LEVEL_SNAPSHOT_STORAGE_KEY)).toBe(snapshot)
    const hint = page.getByTestId('tap-hint')
    await expect(hint).toBeVisible()
    const box = await hint.boundingBox()
    if (!box) throw new Error('Expected a car hint position')
    if (isMobile) await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
    else await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    await expect.poll(() => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}').moves?.length as number | undefined, LEVEL_SNAPSHOT_STORAGE_KEY)).toBe(1)
    expect(errors).toEqual([])
  })

  test('keeps graphics retry clickable above a saved jam', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await loadRound(page, 13, ['5', '0', '4', '3', '1'])
    await blockGraphics(page)
    await page.goto('/parking-pickup')
    await expect(page.getByRole('alert')).toContainText('Your level is paused')
    await expect(page.getByRole('dialog', { name: 'Jammed' })).toHaveCount(0)
    const saved = await page.evaluate((key) => localStorage.getItem(key), LEVEL_SNAPSHOT_STORAGE_KEY)
    await page.getByRole('button', { name: 'Try again' }).click()
    await expect(page.getByRole('alert')).toBeVisible()
    await page.evaluate(() => sessionStorage.setItem('parking-block-webgl', '0'))
    await page.getByRole('button', { name: 'Try again' }).click()
    await expect(page.getByRole('alert')).toHaveCount(0)
    await expect(page.getByRole('dialog', { name: 'Jammed' })).toBeVisible()
    expect(await page.evaluate((key) => localStorage.getItem(key), LEVEL_SNAPSHOT_STORAGE_KEY)).toBe(saved)
    await page.getByRole('button', { name: 'Undo last move' }).click()
    await expect(page.getByRole('dialog', { name: 'Jammed' })).toHaveCount(0)
  })

  test('reopens a daily round and keeps the playfield stable through a win', async ({ page, isMobile }, testInfo) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/parking-pickup')
    await page.getByTestId('daily-challenge').click()
    const send = async (id: number): Promise<void> => {
      const button = page.locator(`[data-vehicle="${id}"]`)
      if (isMobile) {
        const box = await button.boundingBox()
        if (!box) throw new Error('Missing car')
        await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
      } else {
        await button.press('Enter')
      }
      await expect(button).toHaveCount(0)
    }
    await expect(page.getByTestId('tap-hint')).toBeVisible()
    await send(1)
    await page.reload()
    await expect(page.getByRole('button', { name: 'Undo, 3' })).toBeEnabled()
    await expect(page.getByTestId('tap-hint')).toHaveCount(0)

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

    await send(0)
    await expect(page.getByRole('dialog', { name: 'Everyone’s on the road' })).toBeVisible({ timeout: 45_000 })
    await expect(page.getByText('You earned 10 coins.')).toBeVisible()
    await page.addStyleTag({ content: 'div:has(> [role="dialog"]) { display: none !important; }' })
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
    await page.reload()
    await expect(page.getByTestId('daily-challenge')).toContainText('Three stars earned today!')
    await expect(page.getByTestId('level-tile-1')).toHaveAccessibleName('Level 1, 3 stars')
    await expect(page.getByTestId('level-tile-2')).toBeEnabled()
    await expect(page.getByText('10 coins')).toBeVisible()
    expect(await page.evaluate((key) => localStorage.getItem(key), LEVEL_SNAPSHOT_STORAGE_KEY)).toBeNull()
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

async function loadRound(page: Page, level: number, moves: string[]): Promise<void> {
  await page.addInitScript(({ level, moves, progress, snapshot }) => {
    localStorage.setItem(progress, JSON.stringify({ version: 1, unlockedLevel: level, stars: {} }))
    localStorage.setItem(snapshot, JSON.stringify({ version: 1, campaign_revision: 2, level, coins: 0, undos: 3, moves }))
  }, { level, moves, progress: GAME_PROGRESS_STORAGE_KEY, snapshot: LEVEL_SNAPSHOT_STORAGE_KEY })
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
  return alpha > 240 && red >= 139 && red <= 155 && green >= 145 && green <= 166 && blue >= 157 && blue <= 175 && blue > red
}
