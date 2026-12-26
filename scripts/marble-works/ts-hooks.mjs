/**
 * Node module hooks that let the Marble Works search import the game's TypeScript
 * directly: Node strips the types itself; this only resolves the imports Vite allows,
 * extensionless ('../board/grid' → '../board/grid.ts') and from the source root
 * ('@/i18n/translate' → 'resources/js/i18n/translate.ts').
 */
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const SOURCE = new URL('../../resources/js/', import.meta.url)

export async function resolve(request, context, next) {
  const specifier = request.startsWith('@/') ? new URL(request.slice(2), SOURCE).href : request
  if (/^(\.|file:)/.test(specifier) && !/\.[cm]?[jt]sx?$/.test(specifier) && context.parentURL) {
    for (const suffix of ['.ts', '.tsx', '/index.ts']) {
      const url = new URL(specifier + suffix, context.parentURL)
      if (existsSync(fileURLToPath(url))) {
        return next(url.href, context)
      }
    }
  }

  return next(specifier, context)
}
