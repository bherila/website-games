import { expect, type Page, test } from '@playwright/test'

const LEARNING_KEY = 'bwh.learning.v1'

const tap = (page: Page, name: string): Promise<void> => page.getByRole('button', { name, exact: true }).first().click()
const pickLevel = (page: Page): Promise<void> => page.getByTestId('level-tile-1').click()

/** Every game with breaks: how to open it, and how a player gives up on the attempt and starts over. */
const GAMES: { path: string, open?: (page: Page) => Promise<void>, startOver: (page: Page) => Promise<void> }[] = [
  { path: '/2048', startOver: (page) => tap(page, 'New game') },
  { path: '/block-blaster', open: pickLevel, startOver: (page) => tap(page, 'Retry') },
  { path: '/chicks-challenge', open: pickLevel, startOver: (page) => tap(page, 'Restart level') },
  {
    path: '/hover',
    open: (page) => tap(page, 'Start Engine'),
    startOver: async (page) => {
      const toLevels = page.getByRole('button', { name: 'LEVEL SELECT' })
      // Pausing only works once the map's introduction is over.
      await expect(async () => {
        await page.keyboard.press('Escape')
        await expect(toLevels).toBeVisible({ timeout: 500 })
      }).toPass()
      await toLevels.click()
      await tap(page, 'Start Engine')
    },
  },
  {
    path: '/klondike',
    startOver: async (page) => {
      await tap(page, 'New game')
      await tap(page, 'Deal')
    },
  },
  { path: '/marble-sort', open: pickLevel, startOver: (page) => tap(page, 'Reset') },
  {
    path: '/marble-works',
    open: async (page) => {
      await pickLevel(page)
      await tap(page, 'Start')
    },
    startOver: async (page) => {
      await tap(page, 'Level select')
      await pickLevel(page)
    },
  },
  {
    path: '/math-horde',
    open: async (page) => {
      await pickLevel(page)
      await tap(page, 'START FIRING')
    },
    startOver: async (page) => {
      await tap(page, 'Level select')
      await pickLevel(page)
    },
  },
  { path: '/parking-pickup', open: pickLevel, startOver: (page) => tap(page, 'Restart') },
  { path: '/plate-escape', open: pickLevel, startOver: (page) => tap(page, 'Restart') },
  {
    path: '/tower-defense',
    open: async (page) => {
      await pickLevel(page)
      await tap(page, 'Start building')
    },
    startOver: async (page) => {
      await tap(page, 'Level select')
      await pickLevel(page)
      await tap(page, 'Start new run')
    },
  },
]

async function learnMandarin(page: Page, change: Record<string, unknown> = {}): Promise<void> {
  await page.addInitScript(({ key, value }) => {
    if (localStorage.getItem(key) === null) localStorage.setItem(key, value)
  }, { key: LEARNING_KEY, value: JSON.stringify({ subject: 'mandarin', cardsPerBreak: 1, gapMinutes: 0, ...change }) })
}

test.describe('Learning Mode', () => {
  for (const { open, path, startOver } of GAMES) {
    test(`${path} shows a card before another attempt, then goes on`, async ({ page }) => {
      const errors: string[] = []
      page.on('pageerror', (error) => errors.push(error.message))
      await learnMandarin(page)
      await page.goto(path)
      await open?.(page)
      const cards = page.getByTestId('card-break')
      // A first attempt is never held up.
      await expect(cards).toHaveCount(0)

      // Giving up at once is not an attempt; half a minute is.
      await page.clock.setSystemTime(Date.now() + 30_000)
      await startOver(page)
      await expect(cards.getByText('你好')).toBeVisible()
      await cards.getByTestId('card-continue').click()
      await expect(cards).toHaveCount(0)
      expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}') as unknown, LEARNING_KEY)).toMatchObject({ points: 1 })
      expect(errors).toEqual([])
    })
  }

  test('sells an extra ball for points, and gives it', async ({ page }) => {
    await learnMandarin(page, { points: 5 })
    await page.goto('/block-blaster')
    await pickLevel(page)
    const balls = page.getByLabel(/^Balls remaining/)
    const usual = Number(/\d+/.exec((await balls.getAttribute('aria-label'))!)![0])
    await page.clock.setSystemTime(Date.now() + 30_000)
    await tap(page, 'Retry')
    await page.getByRole('button', { name: 'Use 6 points: 1 extra ball' }).click()
    await expect(balls).toHaveAccessibleName(`Balls remaining ${usual + 1}`)
  })

  test('is set up on the home page', async ({ page }) => {
    await page.goto('/')
    await tap(page, 'Set up')
    const dialog = page.getByRole('dialog', { name: 'Learning Mode' })
    await dialog.getByText('Mandarin', { exact: true }).click()
    await dialog.getByText('3', { exact: true }).click()
    await dialog.getByRole('button', { name: 'Done' }).click()
    await expect(page.getByText('0 cards learned · 0 learning points')).toBeVisible()
    await page.reload()
    await tap(page, 'Settings')
    await expect(dialog.getByRole('radio', { name: '3', exact: true })).toBeChecked()
  })
})
