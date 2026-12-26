import { CalendarCheck, Trophy } from 'lucide-react'
import { type ReactElement, useEffect, useState } from 'react'

import { t } from '@/i18n/translate'

import { readAuthenticationContext } from './gameDataPersistence'

type Game = 'block-blaster' | 'parking-pickup'
interface Daily { day: number, level: number, stars: number }
interface Props {
  game: Game
  unlocked: number
  objective: (level: number) => string
  best: (level: number) => string
  onPlay: (level: number) => void
}

// One local calendar day, even across daylight-saving transitions.
export function today(now = new Date()): number {
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86_400_000
}

function key(game: Game): string {
  return `bwh.daily.v1.${game}.${readAuthenticationContext().accountId ?? 'guest'}`
}

export function readDaily(game: Game, unlocked: number, day = today()): Daily {
  try {
    const saved = JSON.parse(localStorage.getItem(key(game)) ?? 'null') as Daily | null
    if (saved?.day === day && Number.isInteger(saved.level) && saved.level >= 1 && saved.level <= unlocked
      && Number.isInteger(saved.stars) && saved.stars >= 0 && saved.stars <= 3) return saved
  } catch { /* The rotation works even without storage. */ }
  // The rotation only visits unlocked levels. 31 is coprime with every campaign size up to 30.
  const count = Math.max(1, unlocked)
  return { day, level: 1 + ((day * 31 + (game === 'parking-pickup' ? 7 : 0)) % count), stars: 0 }
}

function saveDaily(game: Game, daily: Daily): void {
  try {
    localStorage.setItem(key(game), JSON.stringify(daily))
  } catch { /* This optional badge never blocks a campaign save. */ }
}

export function recordDaily(game: Game, level: number, stars: number, unlocked: number): void {
  const daily = readDaily(game, unlocked)
  if (level === daily.level && stars > daily.stars) saveDaily(game, { ...daily, stars })
}

export function DailyChallenge({ game, unlocked, objective, best, onPlay }: Props): ReactElement {
  const [day, setDay] = useState(() => today())
  const daily = readDaily(game, unlocked, day)
  useEffect(() => {
    // Pin the pick even if the player unlocks more levels later in the day.
    saveDaily(game, readDaily(game, unlocked, day))
    const refresh = () => setDay(today())
    const timer = window.setInterval(refresh, 60_000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [day, game, unlocked])

  const Icon = daily.stars === 3 ? Trophy : CalendarCheck

  return (
    <button
      className="flex w-full max-w-72 items-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-3 py-2 text-left text-amber-950 shadow-sm active:scale-95 dark:border-amber-600 dark:bg-amber-950 dark:text-amber-50"
      data-testid="daily-challenge"
      onClick={() => onPlay(daily.level)}
      type="button"
    >
      <Icon aria-hidden="true" className="size-6 shrink-0" />
      <span className="flex flex-col gap-0.5 text-xs">
        <span className="text-sm font-black">{t('Daily challenge · Level :level', { level: daily.level })}</span>
        <span>{daily.stars === 3 ? t('Three stars earned today!') : objective(daily.level)}</span>
        <span className="font-bold">{t('Today :stars/3 · Best :best', { stars: daily.stars, best: best(daily.level) })}</span>
      </span>
    </button>
  )
}
