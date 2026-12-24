import { currentLocale, matchLocale } from '../locale'
import { formatNumber, loadMessages, type Messages, t, tn } from '../translate'

const SENTENCES: Record<string, Messages> = {
  es: { 'Hello, :name': 'Hola, :name', ':count star|:count stars': ':count estrella|:count estrellas' },
  fr: { ':count star|:count stars': ':count étoile|:count étoiles' },
  'zh-Hans': { ':count star|:count stars': ':count 颗星' },
}

async function show(lang: string): Promise<void> {
  document.documentElement.lang = lang
  await loadMessages([(locale) => Promise.resolve({ default: SENTENCES[locale] ?? {} })])
}

afterEach(() => show('en'))

it.each([
  ['fr', 'fr'],
  ['es-MX', 'es'],
  ['da', null],
  ['', null],
  ['zh', 'zh-Hans'],
  ['zh-CN', 'zh-Hans'],
  ['zh_SG', 'zh-Hans'],
  ['zh-TW', 'zh-Hant'],
  ['zh_HK', 'zh-Hant'],
  ['zh-Hant', 'zh-Hant'],
  ['zh-Hans-HK', 'zh-Hans'],
])('matches %p to %p', (tag, locale) => {
  expect(matchLocale(tag)).toBe(locale)
})

it('translates into the page language and keeps English for a missing sentence', async () => {
  await show('es')

  expect(t('Hello, :name', { name: 'Ana' })).toBe('Hola, Ana')
  expect(t('Not translated')).toBe('Not translated')
})

it('uses the plural form and number format of the language', async () => {
  expect([0, 1, 2].map((count) => tn(':count star|:count stars', count))).toEqual(['0 stars', '1 star', '2 stars'])

  await show('fr')
  expect([0, 1, 2].map((count) => tn(':count star|:count stars', count))).toEqual(['0 étoile', '1 étoile', '2 étoiles'])
  expect(formatNumber(12345)).toBe(new Intl.NumberFormat('fr').format(12345))

  await show('zh-Hans')
  expect(tn(':count star|:count stars', 1)).toBe('1 颗星')
})

it('leaves a colon that is not a placeholder alone', () => {
  expect(t('Time 1:30, :left left', { left: 2 })).toBe('Time 1:30, 2 left')
})

it('shows the page in English, and says so, when the translations cannot be loaded', async () => {
  const report = jest.spyOn(console, 'error').mockImplementation(() => undefined)
  document.documentElement.lang = 'fr'

  await loadMessages([() => Promise.reject(new Error('offline'))])

  expect(currentLocale()).toBe('en')
  expect(document.documentElement.lang).toBe('en')
  expect(report).toHaveBeenCalled()
  report.mockRestore()
})
