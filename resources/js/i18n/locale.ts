/**
 * The interface languages, by their `<html lang>` codes. English is the source text; the
 * others are translated. Keep in step with `App\Support\Locales`.
 */
export const LOCALES = ['en', 'es', 'fr', 'zh-Hans', 'zh-Hant'] as const

export type Locale = (typeof LOCALES)[number]

/**
 * The supported language for a language tag, or null when there is none. Chinese is matched by
 * script: Taiwan, Hong Kong and Macau read Traditional, everywhere else Simplified.
 */
export function matchLocale(tag: string): Locale | null {
  const [language, ...subtags] = tag.toLowerCase().split(/[-_]/)
  if (language === 'zh') {
    if (subtags.includes('hans')) return 'zh-Hans'
    if (subtags.includes('hant')) return 'zh-Hant'

    return subtags.some((subtag) => ['tw', 'hk', 'mo'].includes(subtag)) ? 'zh-Hant' : 'zh-Hans'
  }

  return LOCALES.find((locale) => locale === language) ?? null
}

/** The language this page is shown in. The layout sets it before any game script runs. */
export function currentLocale(): Locale {
  return typeof document === 'undefined' ? 'en' : matchLocale(document.documentElement.lang) ?? 'en'
}

/** Each language's own name, for a menu. */
export const LOCALE_NAMES: Record<Locale, string> = {
  en: 'English',
  es: 'Español',
  fr: 'Français',
  'zh-Hans': '简体中文',
  'zh-Hant': '繁體中文',
}

/** Saves the player's choice and reloads the page in it. The layout script owns the cookie. */
export function chooseLocale(locale: Locale): void {
  (window as Window & { bwhLocale?: { choose: (locale: string) => void } }).bwhLocale?.choose(locale)
}
