/**
 * PROTOTYPE. The first Mandarin Quest words as silent cards, with a pretend day held in memory:
 * meet a word, read it in a later break, then pick its characters in the one after. The real
 * version asks the scheduler what is due and sends each answer to the player's account.
 */
import type { CardAnswer, CardText, ChoiceCard, LearningCard, LearningSubject } from './subject'

export interface Word {
  id: string
  zh: string
  pinyin: string
  en: string
}

const NEW_WORDS_A_DAY = 5

interface Studied {
  word: Word
  /** Answered checks: 0 has been met, 1 has been read, 2 is finished for today. */
  stage: number
  /** The break this word was last shown in; it is never asked twice in one. */
  shownIn: number
}

const zh = (text: string): CardText => ({ text, lang: 'zh-Hans' })
/** The course's glosses explain usage after a comma or bracket; an answer button needs the word alone. */
const en = (gloss: string): CardText => ({ text: gloss.replace(/\s*[,(].*$/, '').replace(/\.$/, ''), lang: 'en' })

function shuffled<Item>(items: readonly Item[]): Item[] {
  const result = [...items]
  for (let index = result.length - 1; index > 0; index -= 1) {
    const other = Math.floor(Math.random() * (index + 1))
    ;[result[index], result[other]] = [result[other]!, result[index]!]
  }

  return result
}

export function createMandarinSubject(words: readonly Word[]): LearningSubject {
  const studied: Studied[] = []
  let breakNumber = 0

  const back = (word: Word): Pick<LearningCard, 'id' | 'term' | 'reading' | 'meaning'> => ({
    id: word.id, term: zh(word.zh), reading: { text: word.pinyin.replace(/\.$/, '').toLowerCase(), lang: 'zh-Latn-pinyin' }, meaning: en(word.en),
  })

  const choice = (entry: Studied): ChoiceCard => {
    const ask = entry.stage === 0 ? 'meaning' : 'term'
    const label = (word: Word): CardText => ask === 'meaning' ? en(word.en) : zh(word.zh)
    const at = words.indexOf(entry.word)
    const nearby = words.slice(Math.max(0, at - 4), at + 5).filter((word) => word !== entry.word && !word.zh.includes(entry.word.zh) && !entry.word.zh.includes(word.zh))
    const options = shuffled([entry.word, ...shuffled(nearby).slice(0, 2)])

    return { ...back(entry.word), kind: 'choice', ask, options: options.map(label), correct: options.indexOf(entry.word) }
  }

  return {
    nextCards: (count) => {
      breakNumber += 1
      const checks = studied.filter((entry) => entry.stage < 2 && entry.shownIn < breakNumber).sort((a, b) => a.shownIn - b.shownIn)
      const fresh = words.slice(studied.length, NEW_WORDS_A_DAY)
      // Reviews first, keeping one place in a longer break for a new word.
      const reviewPlaces = fresh.length === 0 ? count : Math.max(1, count - 1)
      const reviews = checks.slice(0, reviewPlaces)
      const cards: LearningCard[] = [
        ...reviews.map(choice),
        ...fresh.slice(0, count - reviews.length).map((word) => ({ ...back(word), kind: 'meet' as const })),
      ]

      return cards
    },
    answer: (card, answer: CardAnswer) => {
      const entry = studied.find(({ word }) => word.id === card.id)
      if (!entry) {
        const word = words.find(({ id }) => id === card.id)
        if (word) studied.push({ word, stage: 0, shownIn: breakNumber })

        return
      }
      entry.shownIn = breakNumber
      entry.stage = answer === 'correct' ? entry.stage + 1 : 0
    },
    isDone: () => studied.length >= Math.min(NEW_WORDS_A_DAY, words.length) && studied.every(({ stage }) => stage === 2),
  }
}
