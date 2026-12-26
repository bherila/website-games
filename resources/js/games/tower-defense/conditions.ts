import { t } from '@/i18n/translate'

interface Conditions {
  range?: number
  wind?: number
  mud?: number
  reload?: number
}

// Percent points. Mist shortens sight, tailwinds accelerate flyers, mud slows
// walkers, and heat increases the delay between shots. Keep the tutorial calm.
const CONDITIONS: readonly Conditions[] = [
  {}, { mud: 5 }, { range: 5 }, { wind: 5 }, { mud: 8 }, { wind: -10 }, { reload: 5 }, { range: -5 },
  { mud: 12, range: -8 }, { range: 10, wind: 15 }, { wind: 20, mud: 10 },
  { reload: 10, range: 5 }, { range: -10, wind: -10 }, { mud: 15, wind: 15 },
  { reload: -10, wind: 20 }, { range: -12, mud: 12 }, { reload: 12, wind: -10 },
  { range: -8, reload: -10 }, { mud: 18, range: -10 }, { range: 12, wind: 25 },
  { range: -15, wind: -15 }, { reload: 15, mud: 10 }, { range: -10, wind: 10 },
  { mud: 10, reload: 10 }, { range: -12, reload: -5 }, { wind: 25, mud: 15 },
  { reload: 18, range: 8 }, { range: -10, wind: 15 }, { range: 10, reload: 15 },
  { wind: 20, range: -8, mud: 12 },
]

export function conditions(id: number): Conditions {
  return CONDITIONS[id - 1] ?? {}
}

export function describeConditions(id: number): string {
  const { range, wind, mud, reload } = conditions(id)
  const effects = []
  if (range) effects.push(range < 0 ? t('Fog · range −:n%', { n: -range }) : t('High ground · range +:n%', { n: range }))
  if (wind) effects.push(wind < 0 ? t('Headwind · air −:n%', { n: -wind }) : t('Tailwind · air +:n%', { n: wind }))
  if (mud) effects.push(t('Mud · ground −:n%', { n: mud }))
  if (reload) effects.push(reload < 0 ? t('Cold · reload −:n%', { n: -reload }) : t('Heat · reload +:n%', { n: reload }))

  return effects.join('   /   ')
}
