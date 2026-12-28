import { readFileSync } from 'node:fs'

import { type BrowserContext, expect, type Page, test } from '@playwright/test'

const ALL_GAMES = [
  ['/math-horde', '#math-horde-root'],
  ['/plate-escape', '#plate-escape-root'],
  ['/parking-pickup', '#parking-pickup-root'],
  ['/marble-sort', '#marble-sort-root'],
  ['/marble-works', '#marble-works-root'],
  ['/tower-defense', '#tower-defense-root'],
  ['/block-blaster', '#block-blaster-root'],
  ['/hover', '#hover-game-root'],
  ['/chicks-challenge', '#chicks-game-root'],
  ['/tower-throwback', '#tower-game-root'],
  ['/2048', '#game-2048-root'],
  ['/klondike', '#klondike-root'],
] as const

const SHARED_STORE_GAMES = ALL_GAMES.filter(([route]) => route !== '/tower-throwback')

test.describe('BWH Games PWA offline reload', () => {
  test('registers one installable app and reloads every visited game while signed out', async ({ context, page }) => {
    await seedPwa(page)

    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/manifest.webmanifest')
    const manifest = await page.request.get('/manifest.webmanifest')
    expect(manifest.ok()).toBe(true)
    expect(manifest.headers()['content-type']).toMatch(/^application\/(?:manifest\+json|json)(?:;|$)/i)
    await expectOfflineReloads(context, page, ALL_GAMES)
  })

  test('reloads shared-store games while signed in and keeps account-backed state playable', async ({ context, page }) => {
    await signInLocally(page)
    await seedPwa(page)

    await expectOfflineReloads(context, page, SHARED_STORE_GAMES)
  })

  test('reopens an unfinished board offline with undo still available', async ({ context, page }) => {
    await seedPwa(page)
    await waitForCachedShell(page, '/chicks-challenge')
    await context.setOffline(true)
    await page.goto('/chicks-challenge', { waitUntil: 'domcontentloaded' })
    await page.getByTestId('level-tile-1').click()
    await expect(page.getByTestId('chips-board')).toHaveAttribute('data-graphics-status', 'ready')
    await page.keyboard.press('ArrowDown')
    await expect(page.getByLabel('1 of 16 moves')).toBeVisible()
    await page.reload({ waitUntil: 'domcontentloaded' })
    await expect(page.getByTestId('chips-board')).toHaveAttribute('data-graphics-status', 'ready')
    await expect(page.getByLabel('1 of 16 moves')).toBeVisible()
    await page.getByRole('button', { name: 'Undo move' }).click()
    await expect(page.getByLabel('0 of 16 moves')).toBeVisible()
  })

  test('resumes an account Parking Pickup move and its undo history offline', async ({ context, page }) => {
    await signInLocally(page)
    await seedPwa(page)
    await waitForCachedShell(page, '/parking-pickup')
    await context.setOffline(true)
    await page.goto('/parking-pickup', { waitUntil: 'domcontentloaded' })
    await page.getByTestId('level-tile-1').click()
    await page.locator('[data-vehicle="1"]').press('Enter')
    await expect(page.getByRole('button', { name: 'Undo, 3' })).toBeEnabled()
    await page.reload({ waitUntil: 'domcontentloaded' })
    await expect(page.getByRole('button', { name: 'Undo, 3' })).toBeEnabled()
    await expect(page.locator('[data-vehicle="1"]')).toHaveCount(0)
    await page.getByRole('button', { name: 'Undo, 3' }).click()
    await expect(page.locator('[data-vehicle="1"]')).toHaveCount(1)
    await expect(page.getByRole('button', { name: 'Undo, 2' })).toBeDisabled()
    expect(await page.evaluate(() => localStorage.getItem('bwh.parking-pickup.round.v1'))).toBeNull()
  })

  test('serves the mascot, icons and unvisited game artwork offline', async ({ context, page }) => {
    await seedPwa(page)
    await context.setOffline(true)

    // Bypass the HTTP cache so the online visit cannot hide a missing worker entry.
    const missing = await page.evaluate(async () => {
      const icons = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="icon"], link[rel="apple-touch-icon"]'), (link) => link.href)
      const images = [
        ...icons,
        '/images/games/mandarin/portrait-guide.webp',
        '/images/games/mandarin/fallback/portrait-guide.svg',
      ]
      const failed = []
      for (const url of images) {
        try {
          const response = await fetch(url, { cache: 'no-store' })
          if (!response.ok || !response.headers.get('Content-Type')?.startsWith('image/')) failed.push(url)
        } catch {
          failed.push(url)
        }
      }

      return failed
    })
    expect(missing).toEqual([])
    await page.reload()
    const mascot = page.locator('#game-select-root img[src="/mascot.svg"]')
    await expect(mascot).toBeVisible()
    await mascot.evaluate((image: HTMLImageElement) => image.decode())
  })

  test('opens every game offline after installing, including games never visited', async ({ context, page }) => {
    await seedPwa(page)
    // Installing caches every game's page and files, so none has to be opened online first.
    for (const [route] of ALL_GAMES) await waitForCachedShell(page, route)

    await context.setOffline(true)
    for (const [route, root] of ALL_GAMES) {
      await page.goto(route, { waitUntil: 'domcontentloaded' })
      await expect(page.locator(`${root} > *`).first()).toBeAttached()
      await expect(page.getByText('Saved game data could not be loaded.')).toHaveCount(0)
    }
    await context.setOffline(false)
  })

  test('starts Mandarin lessons offline without saving account or session data in the course', async ({ context, page }) => {
    const publicCourse: unknown = JSON.parse(readFileSync('resources/data/mandarin/foundations.v1.json', 'utf8'))
    await context.route('**/api/games/mandarin/bootstrap', (route) => route.fulfill({
      json: { runtime: 'live', course: publicCourse, account: { accountPartitionId: 'private-id' } },
      headers: { 'X-CSRF-TOKEN': 'private-token' },
    }))
    await seedPwa(page)
    await expect(page.getByTestId('game-card-mandarin')).toContainText('Available offline')
    await expect(page.getByRole('button', { name: 'Refresh downloads' })).toBeVisible()
    const saved = await page.evaluate(async () => {
      const response = await caches.match('/offline/mandarin-course.json')
      return [response?.headers.get('X-CSRF-TOKEN'), await response?.json()]
    })
    expect(saved).toEqual([null, publicCourse])
    await context.unroute('**/api/games/mandarin/bootstrap')
    await context.setOffline(true)
    await page.goto('/mandarin')
    // The unit lessons come with the page; the story comes from the saved course.
    await expect(page.getByTestId('unit-main')).toBeEnabled()
    await page.getByTestId('continue-button').click()
    await page.getByTestId('onboarding-skip').click()
    await expect(page.getByTestId('teaching-screen')).toHaveAttribute('data-node-id', 's1n1')
  })

  test('detects and repairs a missing game, then survives a Wi-Fi portal and a stalled request', async ({ context, page }) => {
    await seedPwa(page)
    const card = page.getByTestId('game-card-block-blaster')
    await expect(card).toContainText('Available offline')
    await page.evaluate(async () => {
      const name = (await caches.keys()).find((key) => key.startsWith('bwh-games-shells-'))
      if (!name) throw new Error('Missing games cache')
      await (await caches.open(name)).delete('/block-blaster')
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await expect(card).toContainText('Download needed')
    await expect(page.getByTestId('game-card-parking-pickup')).toContainText('Available offline')
    await page.getByRole('button', { name: 'Download all games' }).click()
    await expect(card).toContainText('Available offline')
    await context.route('**/block-blaster', (route) => route.fulfill({ contentType: 'text/html', body: '<html>Buy Wi-Fi</html>' }))
    await page.goto('/block-blaster')
    await expect(page.locator('#block-blaster-root > *').first()).toBeAttached()
    expect(await page.evaluate(() => navigator.onLine)).toBe(true)
    await context.route('**/parking-pickup', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 5000))
      await route.abort().catch(() => undefined)
    })
    await page.goto('/parking-pickup', { waitUntil: 'domcontentloaded' })
    await expect(page.locator('#parking-pickup-root > *').first()).toBeAttached()
    await context.setOffline(true)
    await page.goto('/block-blaster')
    await expect(page.locator('#block-blaster-root > *').first()).toBeAttached()
  })

  test('generates printable Bingo cards offline and clears stale results on edits', async ({ context, page }) => {
    await seedPwa(page)
    await waitForCachedShell(page, '/bingo')
    await context.setOffline(true)
    await page.goto('/bingo')

    const items = page.getByLabel('List of items')
    await items.fill('one\none')
    await page.getByRole('button', { name: 'Generate cards' }).click()
    await expect(page.getByRole('alert')).toHaveText('Enter at least 25 different items.')
    await items.fill(Array.from({ length: 25 }, (_, i) => `<b>${i}</b>`).join('\n'))
    await page.getByLabel('Number of cards').fill('2')
    await page.getByRole('button', { name: 'Generate cards' }).click()
    await expect(page.getByRole('status')).toHaveText('2 cards ready.')
    await expect(page.getByRole('table')).toHaveCount(2)
    await expect(page.getByRole('cell', { name: '<b>0</b>', exact: true })).toHaveCount(2)
    await expect(page.getByRole('button', { name: 'Print cards' })).toBeVisible()
    await page.getByLabel('Use a free space in the center').check()
    await expect(page.getByRole('table')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Print cards' })).toBeHidden()
  })

  test('changes language offline, and leaves the older stored text marked as its own language', async ({ context, page }) => {
    await seedPwa(page)
    await context.setOffline(true)

    const menu = page.locator('#language-menu')
    await menu.locator('summary').click()
    await menu.getByRole('button', { name: 'Français' }).click()

    await expect(page.locator('html')).toHaveAttribute('lang', 'fr')
    await expect(menu.locator('summary')).toContainText('Français')
    await expect(page.locator('#game-select-root')).toContainText('Marble Works')
    await menu.locator('summary').click()
    await expect(menu.getByRole('button', { name: 'Français' })).toHaveAttribute('aria-current', 'true')
    await expect(menu.locator('[aria-current]')).toHaveCount(1)
    expect(await page.getByRole('link', { name: 'Privacy' }).evaluate((link) => link.closest('[lang]')?.getAttribute('lang'))).toBe('en')

    await context.setOffline(false)
    await page.reload()
    const privacy = page.getByRole('link', { name: 'Confidentialité' })
    await expect(privacy).toBeVisible()
    expect(await privacy.evaluate((link) => link.closest('[lang]')?.getAttribute('lang'))).toBe('fr')
  })

  test('saves a clear made offline while signed in and sends it to the account on reconnecting', async ({ context, page }) => {
    test.setTimeout(180_000)
    await signInLocally(page)
    await seedPwa(page)
    await waitForCachedShell(page, '/plate-escape')
    // The seeded account starts with no Plate Escape progress, so the offline clear is new.
    expect(await levelOneStars(page)).toBeNull()

    // On a flight: the installed app opens a game it has not shown since installing.
    await context.setOffline(true)
    await page.goto('/plate-escape', { waitUntil: 'domcontentloaded' })
    await page.getByRole('button', { name: /^Level 1, \d stars$/ }).click()
    const play = page.getByRole('button', { name: "Let's play", exact: true })
    if (await play.isVisible().catch(() => false)) await play.click()
    // The tutorial wins in any legal order: take whatever head is offered, turning when none is.
    const won = page.getByRole('heading', { name: 'All plates free!' })
    for (let step = 0; step < 80 && !await won.isVisible(); step++) {
      const head = page.locator('[data-screw-id]').first()
      if (await head.isVisible().catch(() => false)) {
        await head.click()
        await page.waitForTimeout(700)
      } else {
        await page.getByRole('button', { name: 'Rotate right', exact: true }).click()
        await page.waitForTimeout(300)
      }
    }
    await expect(won).toBeVisible()

    // Back on the ground, the clear made offline reaches the account.
    const saved = page.waitForResponse((response) => response.request().method() === 'PUT'
      && new URL(response.url()).pathname === '/api/games/plate-escape/data', { timeout: 60_000 })
    await context.setOffline(false)
    expect((await saved).ok()).toBe(true)
    expect(await levelOneStars(page)).toBe(3)
  })

  test('stores only sanitized shells and removes game caches before logout', async ({ context, page }) => {
    await signInLocally(page)
    await seedPwa(page)
    await page.goto('/2048')
    await expect(page.locator('#game-2048-root > *').first()).toBeAttached()
    await waitForCachedShell(page, '/2048')

    const initialData = await page.locator('#app-initial-data').textContent()
    const currentUser = initialData
      ? (JSON.parse(initialData) as { currentUser?: { name?: string, email?: string } }).currentUser
      : null
    const cachedShells = await readGameCacheText(page)
    expect(cachedShells).not.toContain(currentUser?.name)
    expect(cachedShells).not.toContain(currentUser?.email)

    await page.goto('/')
    await expect(page.locator('#game-select-root > *').first()).toBeAttached()
    await context.setOffline(true)
    await page.getByRole('button', { name: 'Sign out' }).click()
    await expect(page.getByText(/Sign-out paused/)).toBeVisible()
    await waitForCachedShell(page, '/2048')
    await context.setOffline(false)
    await page.evaluate(() => {
      const formPrototype: { submit: (this: HTMLFormElement) => void } = HTMLFormElement.prototype
      const nativeSubmit = formPrototype.submit
      HTMLFormElement.prototype.submit = function (this: HTMLFormElement): void {
        void caches.keys()
          .then((keys) => sessionStorage.setItem(
            'e2e-game-caches-at-logout',
            JSON.stringify(keys.filter((key) => key.startsWith('bwh-games-'))),
          ))
          .finally(() => nativeSubmit.call(this))
      }
    })

    // Make the browser enforce the same-origin form constraint even on a local server.
    await page.evaluate(() => {
      const policy = document.createElement('meta')
      policy.httpEquiv = 'Content-Security-Policy'
      policy.content = "form-action 'self'"
      document.head.append(policy)
    })
    const origin = new URL(page.url()).origin
    const endpoint = 'https://identity.example.test/oauth/end-session'
    const visits: { method: string, referer: string | undefined, query: string[][] }[] = []
    await page.route(endpoint + '**', async (route) => {
      const request = route.request()
      visits.push({
        method: request.method(), referer: request.headers().referer,
        query: [...new URL(request.url()).searchParams],
      })
      await route.fulfill({ contentType: 'text/html', body: 'Provider sign-out' })
    })
    const logoutResponse = page.waitForResponse((response) => (
      new URL(response.url()).pathname === '/logout'
      && response.request().method() === 'POST'
    ))
    await page.getByRole('button', { name: 'Sign out' }).click()
    expect((await logoutResponse).status()).toBe(200)
    await expect(page.getByText('Provider sign-out')).toBeVisible()
    expect(visits).toEqual([{
      method: 'GET', referer: undefined,
      query: [['client_id', 'games-client'], ['post_logout_redirect_uri', origin]],
    }])
    await page.goto('/')
    await expect(page.getByRole('link', { name: 'Sign in to sync progress' })).toBeVisible()
    const gameCachesAtLogout = await page.evaluate(() => JSON.parse(
      sessionStorage.getItem('e2e-game-caches-at-logout') ?? 'null',
    ) as string[] | null)
    expect(gameCachesAtLogout).toEqual([])

    await page.goto('/login?next=/mandarin')
    await page.getByRole('link', { name: 'Use another account' }).click()
    await expect(page.getByText('Provider sign-out')).toBeVisible()
    expect(visits[1]).toEqual({
      method: 'GET', referer: undefined,
      query: [['client_id', 'games-client'], ['post_logout_redirect_uri', origin + '/oauth/redirect']],
    })
  })
})

async function seedPwa(page: Page): Promise<void> {
  await page.goto('/')
  await expect(page.locator('#game-select-root > *').first()).toBeAttached()
  await page.waitForFunction(async () => {
    if (!('serviceWorker' in navigator)) {
      return false
    }

    const registration = await navigator.serviceWorker.ready

    return registration.active?.state === 'activated' && navigator.serviceWorker.controller !== null
  })
  await waitForCachedShell(page, '/')
}

async function expectOfflineReloads(
  context: BrowserContext,
  page: Page,
  games: ReadonlyArray<readonly [string, string]>,
): Promise<void> {
  for (const [route, root] of games) {
    await page.goto(route)
    await expect(page.locator(`${root} > *`).first()).toBeAttached()
    await waitForCachedShell(page, route)

    await context.setOffline(true)
    await page.reload({ waitUntil: 'domcontentloaded' })
    await expect(page.locator(`${root} > *`).first()).toBeAttached()
    await expect(page.getByText('Saved game data could not be loaded.')).toHaveCount(0)
    await context.setOffline(false)
  }
}

async function waitForCachedShell(page: Page, route: string): Promise<void> {
  await page.waitForFunction(async (expectedRoute) => {
    const shellCacheName = (await caches.keys()).find((key) => key.startsWith('bwh-games-shells-'))
    if (!shellCacheName) {
      return false
    }

    return Boolean(await (await caches.open(shellCacheName)).match(expectedRoute))
  }, route)
}

async function signInLocally(page: Page): Promise<void> {
  const authToken = process.env.E2E_AUTH_TOKEN
  expect(authToken, 'E2E_AUTH_TOKEN must be configured for signed-in PWA checks').toBeTruthy()

  const response = await page.request.post('/__e2e/login', {
    headers: { 'X-E2E-Auth-Token': authToken ?? '' },
  })
  expect(response.ok()).toBe(true)
}

async function readGameCacheText(page: Page): Promise<string> {
  return page.evaluate(async () => {
    const chunks: string[] = []
    for (const cacheName of await caches.keys()) {
      if (!cacheName.startsWith('bwh-games-')) {
        continue
      }
      const cache = await caches.open(cacheName)
      for (const request of await cache.keys()) {
        const response = await cache.match(request)
        if (response?.headers.get('Content-Type')?.includes('text/html')) {
          chunks.push(await response.text())
        }
      }
    }

    return chunks.join('\n')
  })
}

/** Plate Escape level 1 stars as the account's saved data reports them, or null when unsaved. */
async function levelOneStars(page: Page): Promise<number | null> {
  const response = await page.request.get('/api/games/data?games[]=plate-escape', { headers: { Accept: 'application/json' } })
  expect(response.ok()).toBe(true)
  const rows = (await response.json() as { data: { scope: string, slot: string, data: { stars?: number } }[] }).data
  return rows.find((row) => row.scope === 'level' && row.slot === '1')?.data.stars ?? null
}
