import { LANGUAGES, matchLocale, pageLocale } from 'bwh-ui/locale'

/**
 * The interface languages, by their `<html lang>` codes, with each one's own name for a menu.
 * They are the ones the BWH sites share. English is the source text; the others are translated.
 * Keep in step with `App\Support\Locales`.
 */
export { LANGUAGES }

export type Locale = (typeof LANGUAGES)[number]['locale']

export const LOCALES: readonly Locale[] = LANGUAGES.map(({ locale }) => locale)

/** The language this page is shown in. The layout sets it before any game script runs. */
export function currentLocale(): Locale {
  return typeof document === 'undefined' ? 'en' : matchLocale(pageLocale(), LOCALES) ?? 'en'
}

/** Saves the player's choice and reloads the page in it. The layout script owns the cookie. */
export function chooseLocale(locale: Locale): void {
  (window as Window & { bwhLocale?: { choose: (locale: string) => void } }).bwhLocale?.choose(locale)
}
