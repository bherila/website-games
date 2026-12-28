import type { DeckItem } from './deck'

/** IDs come from the prompt, so rearranging practice does not reset a learner's memory. */
function cards(subject: string, pairs: [string, string][]): DeckItem[] {
  return pairs.map(([text, answer]) => ({
    id: subject + ':' + text.toLowerCase().replaceAll(' ', '-').replace('×', 'x').replace('÷', 'd').replace('+', 'a').replace('−', 's'),
    term: { text, lang: 'en' },
    meaning: { text: answer, lang: 'en' },
  }))
}

export const EXTRA_DECKS = {
  geography: cards('geography', [
    ['Japan', 'Tokyo'], ['France', 'Paris'], ['Italy', 'Rome'], ['Egypt', 'Cairo'],
    ['Canada', 'Ottawa'], ['Brazil', 'Brasília'], ['Australia', 'Canberra'], ['Kenya', 'Nairobi'],
    ['Spain', 'Madrid'], ['Portugal', 'Lisbon'], ['Germany', 'Berlin'], ['Greece', 'Athens'],
    ['India', 'New Delhi'], ['China', 'Beijing'], ['Thailand', 'Bangkok'], ['Vietnam', 'Hanoi'],
    ['Argentina', 'Buenos Aires'], ['Peru', 'Lima'], ['Chile', 'Santiago'], ['Colombia', 'Bogotá'],
    ['Norway', 'Oslo'], ['Denmark', 'Copenhagen'], ['Sweden', 'Stockholm'], ['Finland', 'Helsinki'],
  ]),
  vocabulary: cards('vocabulary', [
    ['vivid', 'bright or striking'], ['scarce', 'hard to find'], ['drowsy', 'sleepy'], ['swift', 'very fast'],
    ['immense', 'extremely large'], ['fragile', 'easy to break'], ['eager', 'excited to begin'], ['lucid', 'clear and easy to follow'],
    ['tranquil', 'calm and peaceful'], ['wary', 'watchful for danger'], ['frugal', 'careful with money'], ['nimble', 'quick and graceful'],
    ['ponder', 'think deeply about'], ['infer', 'conclude from clues'], ['mend', 'repair'], ['linger', 'stay a little longer'],
    ['glimpse', 'a very quick look'], ['haven', 'a safe place'], ['riddle', 'a puzzling question'], ['summit', 'the highest point'],
    ['dormant', 'temporarily inactive'], ['concise', 'brief but complete'], ['candid', 'open and honest'], ['resilient', 'able to recover'],
  ]),
  math: cards('math', [
    ['7 + 5', '12'], ['14 − 6', '8'], ['3 × 3', '9'], ['20 ÷ 4', '5'],
    ['8 + 9', '17'], ['25 − 11', '14'], ['4 × 6', '24'], ['42 ÷ 7', '6'],
    ['19 + 13', '32'], ['51 − 18', '33'], ['5 × 7', '35'], ['99 ÷ 9', '11'],
    ['37 + 26', '63'], ['82 − 36', '46'], ['8 × 7', '56'], ['96 ÷ 6', '16'],
    ['68 + 29', '97'], ['104 − 27', '77'], ['9 × 6', '54'], ['84 ÷ 4', '21'],
    ['125 + 75', '200'], ['250 − 65', '185'], ['12 × 12', '144'], ['150 ÷ 6', '25'],
  ]),
}
