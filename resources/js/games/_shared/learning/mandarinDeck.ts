import { targets } from '../../../../data/mandarin/foundations.v2.json'
import type { DeckItem } from './deck'

/** The course explains usage after a comma or in brackets. An answer button needs the word alone. */
const shortMeaning = (gloss: string): string => gloss.replace(/\s*[,(].*$/, '').replace(/\.$/, '')

/**
 * Mandarin Quest's words, in the order it teaches them. Only the words are used, not the lessons
 * around them, so the lessons are free to change. A player's memory is kept by word id.
 */
export const MANDARIN_DECK: readonly DeckItem[] = targets.map(({ en, id, pinyin, zh }) => ({
  id: `mandarin:${id}`,
  term: { text: zh, lang: 'zh-Hans' },
  reading: { text: pinyin.replace(/\.$/, '').toLowerCase(), lang: 'zh-Latn-pinyin' },
  meaning: { text: shortMeaning(en), lang: 'en' },
}))
