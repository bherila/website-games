import { t } from '@/i18n/translate'

export function generateCards(itemsList: string, count: number, freeSpace: boolean): string[][][] {
  const items = [...new Set(itemsList.split('\n').map(item => item.trim()).filter(Boolean))]
  if (items.length < 25) throw new Error(t('Enter at least 25 different items.'))
  if (!Number.isInteger(count) || count < 1 || count > 1000) throw new Error(t('Choose between 1 and 1,000 cards.'))

  const cards = new Map<string, string[][]>()
  // A partial Fisher–Yates shuffle samples without replacement in 25 swaps.
  // Bound retries even if the random source keeps returning the same value.
  for (let attempt = 0; cards.size < count && attempt < count + 100; attempt++) {
    for (let i = 0; i < 25; i++) {
      const j = i + Math.floor(Math.random() * (items.length - i))
      const selected = items[j]!
      items[j] = items[i]!
      items[i] = selected
    }
    const card = Array.from({ length: 5 }, (_, row) => items.slice(5 * row, 5 * row + 5))
    if (freeSpace) card[2]![2] = t('Free space')
    cards.set(JSON.stringify(card), card)
  }
  if (cards.size !== count) throw new Error(t('Could not generate enough unique cards. Try fewer cards.'))

  return [...cards.values()]
}
