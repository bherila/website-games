// Synthetic cache key. Never cache the session-bound bootstrap response itself.
export const OFFLINE_MANDARIN_COURSE = '/offline/mandarin-course.json'
export const GAME_CACHE_PREFIX = 'bwh-games-'
export const LAST_AUTHENTICATED_USER_KEY = 'bwh.games.last-authenticated-user.v1'

export interface GameCacheNames {
  assets: string
  audio: string
  shells: string
}

/**
 * Every page that serves a game shell. The worker caches all of them when it installs, so
 * any game opens offline after an update, not only the ones visited since.
 * tests/Feature/GamePwaRoutesTest.php keeps this in step with the routes.
 */
export const GAME_SHELL_ROUTES = [
  '/',
  '/2048',
  '/bingo',
  '/block-blaster',
  '/chicks-challenge',
  '/hover',
  '/klondike',
  '/mandarin',
  '/marble-sort',
  '/marble-works',
  '/math-horde',
  '/parking-pickup',
  '/plate-escape',
  '/tower-defense',
  '/tower-throwback',
] as const

export interface ViteManifestChunk {
  file: string
  css?: string[]
  /** Files a chunk emits alongside it: fonts, sprite sheets, SVG icons. */
  assets?: string[]
  imports?: string[]
  dynamicImports?: string[]
  isEntry?: boolean
}

/**
 * The build files the games need: every game entry in Vite's manifest with the chunks it
 * imports, their styles and the files they emit (fonts, sprite sheets, icons), plus the site
 * stylesheet and what loads on demand. The operator panel is left out.
 */
export function gameBuildAssets(manifest: Record<string, ViteManifestChunk>, route?: string): string[] {
  const files = new Set<string>()
  const visit = (key: string, seen: Set<string>): void => {
    const chunk = manifest[key]
    if (!chunk || seen.has(key)) {
      return
    }
    seen.add(key)
    files.add(chunk.file)
    for (const css of chunk.css ?? []) files.add(css)
    for (const asset of chunk.assets ?? []) files.add(asset)
    for (const imported of chunk.imports ?? []) visit(imported, seen)
    for (const imported of chunk.dynamicImports ?? []) {
      // Learning Mode's cards have to come up offline as well.
      if (/\/lang\/[^/]+\.json$|\/_shared\/learning\//.test(imported) || imported === 'resources/js/games/mandarin/scene/dioramaRenderer.ts') visit(imported, seen)
    }
  }
  const folder = route === '/' ? 'game-select' : route === '/parking-pickup' ? 'cars' : route?.slice(1)
  const base = `resources/js/games/${folder}/index.ts`
  const entry = manifest[base]?.isEntry ? base : `${base}x`
  if (folder && !manifest[entry]?.isEntry) return []
  const seen = new Set<string>()
  for (const [key, chunk] of Object.entries(manifest)) {
    if (!chunk.isEntry) continue
    if (key.startsWith('resources/css/') || key === 'resources/js/games/pwa/register.ts'
      || (folder ? key === entry : key.startsWith('resources/js/games/'))) visit(key, seen)
  }

  return [...files].sort().map((file) => `/build/${file}`)
}

export function gameCacheNames(version: string): GameCacheNames {
  return {
    assets: `${GAME_CACHE_PREFIX}assets-${version}`,
    audio: `${GAME_CACHE_PREFIX}audio-${version}`,
    shells: `${GAME_CACHE_PREFIX}shells-${version}`,
  }
}

export function isHashedBuildAsset(url: URL, currentOrigin: string): boolean {
  return url.origin === currentOrigin && url.pathname.startsWith('/build/assets/')
}

export function isVersionedGameAudio(url: URL, currentOrigin: string): boolean {
  return url.origin === currentOrigin && url.pathname.startsWith('/audio/games/')
}

/**
 * Mandarin Quest speech, served from `/media/games/mandarin/{asset}/{hash}.{ext}`
 * rather than the static `/audio/games/` tree. The 64-hex hash is the content
 * digest, so a URL that resolves once resolves to those exact bytes forever and
 * is safe to serve cache-first with no revalidation.
 */
export function isMandarinMediaAudio(url: URL, currentOrigin: string): boolean {
  return url.origin === currentOrigin
    && /^\/media\/games\/mandarin\/\d+\/[a-f0-9]{64}\.(mp3|m4a|wav)$/.test(url.pathname)
}

export const PWA_STATIC_ASSETS: ReadonlySet<string> = new Set([
  '/manifest.webmanifest',
  '/favicon.ico',
  '/mascot.svg',
  '/pwa/icon-192.png',
  '/pwa/icon-512.png',
  '/pwa/icon-maskable-192.png',
  '/pwa/icon-maskable-512.png',
])

export function isPwaStaticAsset(url: URL, currentOrigin: string, assets = PWA_STATIC_ASSETS): boolean {
  return url.origin === currentOrigin && assets.has(url.pathname + url.search)
}

/**
 * Sign-in navigations, which must always reach the network.
 *
 * `/oauth/redirect` answers with a cross-origin 302 to the identity provider and
 * `/oauth/callback` exchanges the code and establishes the session — neither has
 * a meaningful cached form. Left to the network-first shell handler they race a
 * 3s timeout and, on a slow connection, fall back to a cached page: the callback
 * never runs, no session is created, and the player lands on a games page that
 * looks signed in only because the account id is still in local storage.
 */
export function isAuthNavigation(url: URL, currentOrigin: string): boolean {
  return url.origin === currentOrigin
    && (url.pathname === '/login' || url.pathname === '/logout' || url.pathname.startsWith('/oauth/'))
}

/**
 * Pages that show a signed-in account's own details: the account page (name, email, pending
 * address, CSRF form fields) and the operator panel. A cached shell only has its initial-data
 * JSON scrubbed, not server-rendered markup, so these must never be stored or served offline.
 */
export function isPrivateNavigation(url: URL, currentOrigin: string): boolean {
  return url.origin === currentOrigin
    && ['/account', '/admin'].some((root) => url.pathname === root || url.pathname.startsWith(`${root}/`))
}

/** Navigations that always go to the network and are never stored as a game shell. */
export function isNetworkOnlyNavigation(url: URL, currentOrigin: string): boolean {
  return isAuthNavigation(url, currentOrigin) || isPrivateNavigation(url, currentOrigin)
}

export function isGameNavigation(request: Request, currentOrigin: string): boolean {
  const url = new URL(request.url)

  // Every page this app serves is a game page — the whole origin is in scope,
  // minus sign-in and account pages, which are never answered from cache.
  return request.mode === 'navigate'
    && url.origin === currentOrigin
    && !isNetworkOnlyNavigation(url, currentOrigin)
}

export function sanitizeGameShellHtml(html: string): string | null {
  const initialDataPattern = /(<script\b[^>]*\bid=(["'])app-initial-data\2[^>]*>)([\s\S]*?)(<\/script>)/i
  const match = initialDataPattern.exec(html)
  if (!match) {
    return null
  }

  try {
    const initialData = JSON.parse(match[3]!.trim()) as Record<string, unknown>
    const sanitized = {
      appName: initialData.appName,
      appUrl: initialData.appUrl,
      authenticated: false,
      isAdmin: false,
      permissions: [],
      clientCompanies: [],
      currentUser: null,
      navItems: [],
      accountMenuItems: [],
      commandDestinations: [],
      pwaCachedShell: true,
    }
    const serialized = JSON.stringify(sanitized)
      .replaceAll('&', '\\u0026')
      .replaceAll('<', '\\u003c')
      .replaceAll('>', '\\u003e')

    return html
      .replace(initialDataPattern, `${match[1]}${serialized}${match[4]}`)
      .replace(
        /(<meta\b[^>]*\bname=(["'])csrf-token\2[^>]*\bcontent=(["']))[^"']*(\3[^>]*>)/i,
        '$1$4',
      )
  } catch {
    return null
  }
}
