import { loadMessages, t, tn } from '@/i18n/translate'

import { generateCards } from './cards'

function start(): void {
  const form = document.querySelector<HTMLFormElement>('#bingo-form')!
  const items = form.querySelector<HTMLTextAreaElement>('#itemsList')!
  const count = form.querySelector<HTMLInputElement>('#numCards')!
  const free = form.querySelector<HTMLInputElement>('#activateFreeSpace')!
  const error = form.querySelector<HTMLElement>('#bingo-error')!
  const status = document.querySelector<HTMLElement>('#bingo-status')!
  const printButton = document.querySelector<HTMLButtonElement>('#bingo-print')!
  const blank = document.querySelector<HTMLElement>('#bingo-blank')!
  const template = blank.querySelector('table')!
  const output = document.querySelector<HTMLElement>('#bingo-cards')!

  form.addEventListener('input', () => {
    error.textContent = ''
    items.removeAttribute('aria-invalid')
    if (output.childElementCount) {
      output.replaceChildren()
      printButton.hidden = true
      status.textContent = t('Generate cards again to use your changes.')
    }
  })

  form.addEventListener('submit', event => {
    event.preventDefault()
    let cards: string[][][]
    try {
      cards = generateCards(items.value, count.valueAsNumber, free.checked)
    } catch (cause) {
      error.textContent = cause instanceof Error ? cause.message : t('Unable to generate cards.')
      items.setAttribute('aria-invalid', 'true')
      items.focus()

      return
    }

    const fragment = document.createDocumentFragment()
    for (const [index, card] of cards.entries()) {
      const table = template.cloneNode(true) as HTMLTableElement
      table.caption!.textContent = t('Bingo card :number', { number: index + 1 })
      for (const [row, values] of card.entries()) {
        for (const [column, text] of values.entries()) {
          table.rows[row]!.cells[column]!.textContent = text
        }
      }
      fragment.append(table)
    }
    output.replaceChildren(fragment)
    status.textContent = tn(':count card ready.|:count cards ready.', cards.length)
    printButton.hidden = false
  })

  printButton.addEventListener('click', () => window.print())
  blank.hidden = true
  form.hidden = false
}

void loadMessages([(locale) => import(`./lang/${locale}.json`)]).then(start)
