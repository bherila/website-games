/// <reference lib="webworker" />

import {
  GAME_CACHE_PREFIX,
  GAME_SHELL_ROUTES,
  gameBuildAssets,
  gameCacheNames,
  isGameNavigation,
  isHashedBuildAsset,
  isMandarinMediaAudio,
  isNetworkOnlyNavigation,
  isPwaStaticAsset,
  isVersionedGameAudio,
  OFFLINE_MANDARIN_COURSE,
  PWA_STATIC_ASSETS,
  sanitizeGameShellHtml,
  type ViteManifestChunk,
} from './serviceWorkerPolicy'

declare const __PWA_CACHE_VERSION__: string

const worker = self as unknown as ServiceWorkerGlobalScope
const cacheNames = gameCacheNames(__PWA_CACHE_VERSION__)

// Games opt in public images served outside Vite's build manifest. Use the
// same exact URLs for installation, page messages and offline requests.
const gameImages = import.meta.glob<string[]>('../*/assets/offlineImages.ts', { eager: true, import: 'default' })
const staticAssets = new Set([...PWA_STATIC_ASSETS, ...Object.values(gameImages).flat()])

worker.addEventListener('install', (event: ExtendableEvent) => {
  event.waitUntil((async () => {
    await cachePwaBootstrap()
    // An interrupted update must not retire the player's working offline installation.
    if (worker.registration.active && !(await downloadStatus()).complete) throw new Error('Incomplete offline update')
    await worker.skipWaiting()
  })())
})

worker.addEventListener('activate', (event: ExtendableEvent) => {
  event.waitUntil((async () => {
    const currentCaches = new Set(Object.values(cacheNames))
    const existingCaches = await caches.keys()
    await Promise.all(existingCaches
      .filter((cacheName) => cacheName.startsWith(GAME_CACHE_PREFIX) && !currentCaches.has(cacheName))
      .map((cacheName) => caches.delete(cacheName)))
    await worker.clients.claim()
  })())
})

worker.addEventListener('message', (event: ExtendableMessageEvent) => {
  if (event.data === 'GAME_DOWNLOAD_STATUS' || event.data === 'DOWNLOAD_GAMES') {
    const reply = event.ports[0]
    if (!reply) return
    event.waitUntil((async () => {
      if (event.data === 'DOWNLOAD_GAMES') await cachePwaBootstrap()
      reply.postMessage(await downloadStatus())
    })().catch(() => reply.postMessage(null)))

    return
  }

  if (event.data === 'CLEAR_GAME_CACHES') {
    event.waitUntil(clearGameCaches())

    return
  }

  // The language changed: the cached pages were rendered in the previous one.
  if (event.data === 'REFRESH_GAME_SHELLS') {
    event.waitUntil(cacheEveryGameShell())

    return
  }

  if (isCacheAssetsMessage(event.data)) {
    event.waitUntil(cacheGameAssets(event.data.urls))

    return
  }

  if (isCacheShellMessage(event.data)) {
    event.waitUntil(cacheGameShellUrl(event.data.url))
  }
})

worker.addEventListener('fetch', (event: FetchEvent) => {
  const request = event.request
  if (request.method !== 'GET') {
    return
  }

  const url = new URL(request.url)
  if (isGameNavigation(request, worker.location.origin)) {
    event.respondWith(networkFirstGameShell(request))

    return
  }

  if (isVersionedGameAudio(url, worker.location.origin)) {
    event.respondWith(staleWhileRevalidate(request, cacheNames.audio))

    return
  }

  // Content-hashed, so there is nothing to revalidate: a line the learner has
  // heard once stays playable with no connection. Without this Mandarin Quest
  // had no offline story at all — every prompt is audio.
  if (isMandarinMediaAudio(url, worker.location.origin)) {
    event.respondWith(cacheFirst(request, cacheNames.audio))

    return
  }

  if (isHashedBuildAsset(url, worker.location.origin) || isPwaStaticAsset(url, worker.location.origin, staticAssets)) {
    event.respondWith(cacheFirst(request, cacheNames.assets))
  }
})

function isUsableAsset(response: Response): boolean {
  // A captive portal sometimes substitutes its login form for every asset.
  return response.ok && !response.redirected && !response.headers.get('Content-Type')?.includes('text/html')
}

async function cacheFirst(request: Request, cacheName: string): Promise<Response> {
  const cache = await caches.open(cacheName)
  const cached = await cache.match(request)
  if (cached) {
    return cached
  }

  const response = await fetch(request)
  if (isUsableAsset(response)) {
    await cache.put(request, response.clone())
  }

  return response
}

async function staleWhileRevalidate(request: Request, cacheName: string): Promise<Response> {
  const cache = await caches.open(cacheName)
  const cached = await cache.match(request)
  const network = fetch(request).then(async (response) => {
    if (isUsableAsset(response)) {
      await cache.put(request, response.clone())
    }

    return response
  })

  if (cached) {
    void network.catch(() => undefined)
    return cached
  }
  return network
}

async function clearGameCaches(): Promise<void> {
  const cacheKeys = await caches.keys()
  await Promise.all(cacheKeys
    .filter((cacheName) => cacheName.startsWith(GAME_CACHE_PREFIX))
    .map((cacheName) => caches.delete(cacheName)))
}

async function cachePwaBootstrap(): Promise<void> {
  const assets = [
    ...staticAssets,
    '/audio/games/cars/car-blocked.mp3',
    '/audio/games/cars/car-park-success.mp3',
    '/audio/games/cars/level-complete.mp3',
    '/audio/games/cars/passenger-board.mp3',
  ]
  await Promise.all([cacheGameAssets(assets), cachePublishedCourse()])
  await precacheEveryGame()
}

async function cachePublishedCourse(): Promise<void> {
  try {
    const response = await fetch('/api/games/mandarin/bootstrap', {
      credentials: 'omit', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(15_000),
      headers: { Accept: 'application/json' },
    })
    if (!response.ok || !response.headers.get('Content-Type')?.includes('application/json')) return
    const data = await response.json() as { runtime?: string, course?: Record<string, unknown> }
    const course = data.course
    if (data.runtime !== 'live' || !course || ![1, 2].includes(Number(course.schemaVersion))
      || typeof course.courseId !== 'string' || typeof course.contentVersion !== 'string'
      || !Array.isArray(course.scenes) || !Array.isArray(course.nodes)) return
    // Keep only public learning material. Drop cookies, tokens, permissions and account details.
    await (await caches.open(cacheNames.assets)).put(OFFLINE_MANDARIN_COURSE, Response.json(course))
  } catch { /* Leave any existing course intact for the next retry. */ }
}

/**
 * Caches every game's page and build files before this version takes over. Each deploy
 * starts fresh caches, so without this only games opened since the last update would load
 * offline; a player who installed the app expects all of them on a flight.
 */
const MANIFEST = '/build/manifest.json'
type Manifest = Record<string, ViteManifestChunk>

async function downloadStatus() {
  const assets = await caches.open(cacheNames.assets)
  const shells = await caches.open(cacheNames.shells)
  const index = await assets.match(MANIFEST)
  const manifest = index ? await index.json() as Manifest : {}
  const paths = new Set((await assets.keys()).map(({ url }) => new URL(url).pathname))
  const ready: string[] = []
  for (const route of GAME_SHELL_ROUTES) {
    const files = gameBuildAssets(manifest, route)
    if (!files.length || !files.every((file) => paths.has(file))) continue
    const shell = await shells.match(route)
    if (!shell) continue
    // A tab can receive newer HTML before its new worker takes over.
    const html = await shell.text()
    if (route === '/mandarin' && !html.includes('data-runtime="preview"') && !paths.has(OFFLINE_MANDARIN_COURSE)) continue
    const linked = [...html.matchAll(/(?:src|href)=["'](?:https?:\/\/[^/]+)?(\/build\/assets\/[^"']+)["']/g)]
    if (linked.length && linked.every((match) => paths.has(match[1] ?? ''))) ready.push(route)
  }

  return {
    ready,
    complete: GAME_SHELL_ROUTES.every((route) => ready.includes(route)),
    bytes: Number(index?.headers.get('X-Offline-Bytes') ?? 0),
  }
}

async function precacheEveryGame(): Promise<void> {
  try {
    const response = await fetch(MANIFEST, { cache: 'no-cache', redirect: 'error', signal: AbortSignal.timeout(20_000) })
    if (isUsableAsset(response)) {
      const manifest = await response.json() as Manifest
      const files = gameBuildAssets(manifest)
      if (files.length && files.every((file) => file.startsWith('/build/assets/'))) {
        await cacheGameAssets(files)
        const assets = await caches.open(cacheNames.assets)
        let bytes = 0
        for (const request of await assets.keys()) {
          const item = await assets.match(request)
          if (item && new URL(request.url).pathname !== MANIFEST) bytes += (await item.blob()).size
        }
        await assets.put(MANIFEST, new Response(JSON.stringify(manifest), { headers: { 'X-Offline-Bytes': String(bytes) } }))
      }
    }
  } catch {
    // Each page still caches its own files when it is opened.
  }
  await cacheEveryGameShell()
}

async function cacheEveryGameShell(): Promise<void> {
  await Promise.all(GAME_SHELL_ROUTES.map((route) => cacheGameShellUrl(route)))
}

async function cacheGameShellUrl(candidate: string): Promise<void> {
  const url = new URL(candidate, worker.location.origin)
  // A page may ask to be cached, but account and sign-in pages are refused here too.
  if (!isGamesUrl(url) || isNetworkOnlyNavigation(url, worker.location.origin)) {
    return
  }

  try {
    const request = new Request(url, { credentials: 'include' })
    const response = await fetch(request, { signal: AbortSignal.timeout(20_000) })
    const html = await sanitizedShell(response)
    if (html !== null) await cacheSanitizedGameShell(request, response, html)
  } catch {
    // NetworkFirst will retry on the next controlled navigation.
  }
}

async function networkFirstGameShell(request: Request): Promise<Response> {
  const networkRequest = fetch(request).then(async (response) => {
    const html = await sanitizedShell(response)
    if (html === null) {
      const url = new URL(request.url)
      const isGame = GAME_SHELL_ROUTES.some((route) => route === url.pathname)
      // Keep ordinary 404s and access control responses authoritative. Use only
      // the matching game for a portal, transient outage or gateway error.
      if (isGame && (response.ok || response.redirected || response.status >= 500 || [408, 429].includes(response.status))) {
        const cache = await caches.open(cacheNames.shells)
        const cached = await cache.match(url.pathname)
        if (cached) return cached
      }
      return response
    }
    try {
      await cacheSanitizedGameShell(request, response, html)
    } catch {
      // Cache quota or storage failures must never block a live navigation.
    }

    return response
  })
  let timeoutId: number | undefined
  const timeout = new Promise<never>((_resolve, reject) => {
    timeoutId = worker.setTimeout(() => reject(new Error('Game shell network timeout.')), 3_000)
  })

  try {
    return await Promise.race([networkRequest, timeout])
  } catch {
    const cache = await caches.open(cacheNames.shells)
    const cached = await cache.match(request)
      ?? await cache.match(new URL(request.url).pathname)
      ?? await cache.match('/')
    if (cached) {
      return cached
    }

    return networkRequest
  } finally {
    if (timeoutId !== undefined) {
      worker.clearTimeout(timeoutId)
    }
  }
}

async function sanitizedShell(response: Response): Promise<string | null> {
  if (!response.ok || response.redirected || !response.headers.get('Content-Type')?.includes('text/html')) return null

  return sanitizeGameShellHtml(await response.clone().text())
}

async function cacheSanitizedGameShell(request: Request, response: Response, sanitizedHtml: string): Promise<void> {
  const headers = new Headers(response.headers)
  headers.delete('Content-Encoding')
  headers.delete('Content-Length')
  const cache = await caches.open(cacheNames.shells)
  await cache.put(request, new Response(sanitizedHtml, {
    headers,
    status: response.status,
    statusText: response.statusText,
  }))
}

async function cacheGameAssets(urls: readonly string[]): Promise<void> {
  await Promise.all(urls.map(async (candidate) => {
    const url = new URL(candidate, worker.location.origin)
    if (isVersionedGameAudio(url, worker.location.origin) || isMandarinMediaAudio(url, worker.location.origin)) {
      await fetchAndCache(url, cacheNames.audio)
    } else if (isHashedBuildAsset(url, worker.location.origin) || isPwaStaticAsset(url, worker.location.origin, staticAssets)) {
      await fetchAndCache(url, cacheNames.assets)
    }
  }))
}

async function fetchAndCache(url: URL, cacheName: string): Promise<void> {
  try {
    const cache = await caches.open(cacheName)
    if (await cache.match(url)) return
    const response = await fetch(url, { signal: AbortSignal.timeout(20_000) })
    if (isUsableAsset(response)) {
      await cache.put(url, response)
    }
  } catch {
    // A later controlled visit will retry through the runtime cache.
  }
}

function isCacheAssetsMessage(value: unknown): value is { type: 'CACHE_GAME_ASSETS', urls: string[] } {
  if (!value || typeof value !== 'object') {
    return false
  }

  const candidate = value as { type?: unknown, urls?: unknown }

  return candidate.type === 'CACHE_GAME_ASSETS'
    && Array.isArray(candidate.urls)
    && candidate.urls.every((url) => typeof url === 'string')
}

function isCacheShellMessage(value: unknown): value is { type: 'CACHE_GAME_SHELL', url: string } {
  if (!value || typeof value !== 'object') {
    return false
  }

  const candidate = value as { type?: unknown, url?: unknown }

  return candidate.type === 'CACHE_GAME_SHELL' && typeof candidate.url === 'string'
}

function isGamesUrl(url: URL): boolean {
  // Every page this app serves is a game page — see isGameNavigation in
  // serviceWorkerPolicy.ts for why this no longer checks a '/games' prefix.
  return url.origin === worker.location.origin
}
