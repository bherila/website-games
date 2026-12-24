/**
 * Interface text in the player's language. The English sentence is the key, so code stays
 * readable and a missing translation shows English. See docs/localization.md.
 */
import { currentLocale, type Locale } from './locale'

export type Messages = Record<string, string>

/** Loads one part's text for a language, e.g. `(locale) => import(`./lang/${locale}.json`)`. */
export type MessageLoader = (locale: Exclude<Locale, 'en'>) => Promise<{ default: Messages }>

export type MessageValues = Record<string, string | number>

const messages = new Map<string, string>()

/**
 * Loads the page's language before the first render; later loaders win over earlier ones. When
 * the text can't be loaded (offline, say) the page falls back to English and says so in
 * `<html lang>`, so a screen reader doesn't read English with the wrong voice.
 */
export async function loadMessages(loaders: readonly MessageLoader[]): Promise<void> {
  messages.clear()
  const locale = currentLocale()
  if (locale === 'en') return

  try {
    const loaded = await Promise.all(loaders.map((load) => load(locale)))
    for (const { default: part } of loaded) {
      for (const [english, translated] of Object.entries(part)) messages.set(english, translated)
    }
  } catch (error) {
    console.error('Unable to load the translations. Showing English.', error)
    messages.clear()
    document.documentElement.lang = 'en'
  }
}

/** Translates a sentence. `:name` placeholders are filled from `values`; numbers use the page's format. */
export function t(english: string, values: MessageValues = {}): string {
  return fill(messages.get(english) ?? english, values)
}

/**
 * Translates a sentence that depends on a number, written "one form|other form". `:count` is
 * filled in. A language with a single form, such as Chinese, has no `|`.
 */
export function tn(english: string, count: number, values: MessageValues = {}): string {
  const forms = (messages.get(english) ?? english).split('|')
  const singular = new Intl.PluralRules(currentLocale()).select(count) === 'one'

  return fill((singular ? forms[0] : forms.at(-1)) ?? english, { count, ...values })
}

/** Marks text for translation where it is defined, for a later `t()` where it is shown. */
export function msg(english: string): string {
  return english
}

/** A number in the page's format, such as 12,345 or 12 345. */
export function formatNumber(value: number, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(currentLocale(), options).format(value)
}

function fill(sentence: string, values: MessageValues): string {
  return sentence.replace(/:([a-z][A-Za-z]*)/g, (placeholder, name: string) => {
    const value = values[name]
    if (value === undefined) return placeholder

    return typeof value === 'number' ? formatNumber(value) : value
  })
}
