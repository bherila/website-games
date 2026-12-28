import { createRoot } from 'react-dom/client'

import { CardBreak } from './CardBreak'
import type { DeckItem } from './deck'
import { EXTRA_DECKS } from './extraDecks'
import { MANDARIN_DECK } from './mandarinDeck'
import { nextCards } from './schedule'
import { learningState, type SubjectId } from './state'

const DECKS: Record<SubjectId, readonly DeckItem[]> = { mandarin: MANDARIN_DECK, ...EXTRA_DECKS }

/**
 * Opens the cards over whatever is on the page. A modal dialog of its own keeps taps and focus out
 * of the game, also in full screen, without the game taking part.
 */
export function showBreak(boost: string | undefined, onDone: (boosted: boolean) => void): void {
  const { cardsPerBreak, cards: memories, subject } = learningState()
  const cards = subject === null ? [] : nextCards(DECKS[subject], memories, cardsPerBreak, Math.floor(Date.now() / 60_000))

  const dialog = document.createElement('dialog')
  // `w-screen`: a game that is wider than the phone would push the middle of a full-width layer aside.
  dialog.className = 'fixed inset-0 m-0 flex h-full w-screen max-h-none max-w-none overflow-y-auto border-0 bg-slate-950/70 px-4 pt-[calc(env(safe-area-inset-top)+1rem)] pb-[calc(env(safe-area-inset-bottom)+1rem)] backdrop-blur-sm'
  dialog.dataset.testid = 'card-break'
  dialog.setAttribute('aria-labelledby', 'learning-card-status')
  const root = createRoot(dialog)

  // Games listen for keys on the window. None of them may act on a key pressed for a card.
  const holdKeys = (event: KeyboardEvent): void => {
    event.stopImmediatePropagation()
    if (!event.repeat && /^[1-9]$/.test(event.key)) dialog.querySelector<HTMLButtonElement>(`[data-choice="${event.key}"]`)?.click()
  }

  let done = false
  const finish = (boosted: boolean): void => {
    if (done) return
    done = true
    window.removeEventListener('keydown', holdKeys, true)
    dialog.close()
    dialog.remove()
    root.unmount()
    onDone(boosted)
  }

  window.addEventListener('keydown', holdKeys, true)
  dialog.addEventListener('cancel', (event) => event.preventDefault())
  // A browser may insist on closing it, such as on a second press of Back. The game goes on then.
  dialog.addEventListener('close', () => finish(false))

  root.render(<CardBreak boost={boost} cards={cards} onDone={finish} />)
  document.body.append(dialog)
  dialog.showModal()
}
