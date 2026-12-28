import AxeBuilder from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'

// The accessibility statement promises these pages are checked against WCAG 2.1 AA on every change.
const WCAG_21_AA = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']
const SITE_PAGES = ['/', '/login', '/privacy', '/accessibility']
/** Games with a `lang` folder; docs/localization.md says how to add one. */
const TRANSLATED_GAMES = [
  '/2048', '/bingo', '/block-blaster', '/chicks-challenge', '/hover', '/klondike', '/mandarin', '/marble-sort', '/marble-works',
  '/math-horde', '/parking-pickup', '/plate-escape', '/tower-defense', '/tower-throwback',
]
const GAME_PAGES = [
  '/2048', '/bingo', '/block-blaster', '/chicks-challenge', '/hover', '/klondike', '/mandarin', '/marble-sort', '/marble-works',
  '/math-horde', '/parking-pickup', '/plate-escape', '/tower-2', '/tower-defense', '/tower-throwback',
]

async function expectNoViolations(page: Page, path: string): Promise<void> {
  const results = await new AxeBuilder({ page }).withTags(WCAG_21_AA).analyze()
  const summary = results.violations.map((violation) => `${violation.id} (${violation.impact}): ${violation.nodes.map((node) => node.target.join(' ')).join(', ')}`)
  expect(summary, `${path} WCAG 2.1 AA violations`).toEqual([])
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`site pages meet WCAG 2.1 AA (${scheme})`, () => {
    test.use({ colorScheme: scheme })

    for (const path of SITE_PAGES) {
      test(path, async ({ page }) => {
        await page.goto(path)
        await page.waitForLoadState('networkidle')
        // One main landmark per page: components inside the layout must not add their own.
        await expect(page.getByRole('main')).toHaveCount(1)
        await expectNoViolations(page, path)
      })
    }

    test('/account', async ({ page }) => {
      const authToken = process.env.E2E_AUTH_TOKEN
      expect(authToken, 'E2E_AUTH_TOKEN must be configured for the signed-in check').toBeTruthy()
      expect((await page.request.post('/__e2e/login', { headers: { 'X-E2E-Auth-Token': authToken ?? '' } })).ok()).toBe(true)
      await page.goto('/account')
      await expect(page.getByRole('heading', { name: 'Account', exact: true })).toBeVisible()
      await expectNoViolations(page, '/account')
    })
  })
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`game opening screens meet WCAG 2.1 AA (${scheme})`, () => {
    test.use({ colorScheme: scheme, contextOptions: { reducedMotion: 'reduce' } })

    for (const path of GAME_PAGES) {
      test(path, async ({ page }) => {
        await page.goto(path)
        await expect(page.getByRole('main').getByRole('button').first()).toBeVisible()
        await expectNoViolations(page, path)
      })
    }
  })
}

test.describe('site pages at 400% zoom', () => {
  // WCAG 1.4.10: a 1280px window at 400% leaves 320 CSS pixels.
  test.use({ viewport: { width: 320, height: 640 } })

  for (const path of SITE_PAGES) {
    test(`${path} needs no sideways scrolling`, async ({ page }) => {
      await page.goto(path)
      await page.waitForLoadState('networkidle')
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
      await expectNoViolations(page, path)
    })
  }
})

test('a game page keeps a single main landmark around its playfield', async ({ page }) => {
  await page.goto('/plate-escape')
  await page.getByRole('button', { name: /Level 1/ }).click()
  await expect(page.getByRole('region', { name: 'Plate puzzle' })).toBeVisible()
  await expect(page.getByRole('main')).toHaveCount(1)
})

test('the privacy request form can be completed with a keyboard and reports errors on the field', async ({ page }) => {
  await page.goto('/privacy#request')
  const form = page.locator('#request')
  if (await form.getByRole('button', { name: 'Send request' }).count() === 0) {
    // Mail is not configured in this environment; the section must say how else to make requests.
    await expect(form.getByRole('link', { name: 'Account page' })).toBeVisible()
    return
  }
  await form.getByLabel('Your email address').fill('not-an-address')
  await form.getByRole('button', { name: 'Send request' }).press('Enter')
  const email = page.getByLabel('Your email address')
  await expect(email).toHaveAttribute('aria-invalid', 'true')
  await expect(page.locator(`#${await email.getAttribute('aria-describedby')}`)).toBeVisible()
})

test.describe('interface languages', () => {
  for (const [language, name] of [['es', 'Español'], ['fr', 'Français'], ['zh-Hans', '简体中文'], ['zh-Hant', '繁體中文']] as const) {
    test(`a player can choose ${language}, and translated pages keep it`, async ({ page }) => {
      await page.goto('/')
      await page.locator('#language-menu summary').click()
      await page.getByRole('button', { name, exact: true }).click()

      for (const path of ['/', '/login', '/2048']) {
        await page.goto(path)
        await expect(page.locator('html')).toHaveAttribute('lang', language)
        await page.waitForLoadState('networkidle')
        await expectNoViolations(page, `${path} in ${language}`)
      }
      await expect(page.getByRole('button', { name: 'New game' })).toHaveCount(0)

      // A page that is not translated yet says that it is in English.
      await page.goto('/privacy')
      await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    })
  }

  test.describe('in the browser\'s language', () => {
    test.use({ locale: 'zh-CN', contextOptions: { reducedMotion: 'reduce' } })

    for (const path of TRANSLATED_GAMES) {
      test(`${path} opens in Chinese`, async ({ page }) => {
        await page.goto(path)
        await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hans')
        await expect(page.getByRole('main').getByRole('button', { name: /\p{Script=Han}/u }).first()).toBeVisible()
        await expectNoViolations(page, `${path} in Chinese`)
      })
    }
  })

  test.describe('at 400% zoom', () => {
    test.use({ viewport: { width: 320, height: 640 }, locale: 'fr-FR' })

    test('the home page in the browser\'s language needs no sideways scrolling', async ({ page }) => {
      await page.goto('/')
      await page.waitForLoadState('networkidle')
      await expect(page.locator('html')).toHaveAttribute('lang', 'fr')
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
      await page.locator('#language-menu summary').click()
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
    })
  })
})
