import { CalendarCheck, Trophy } from 'lucide-react'
import { type ReactElement, useEffect, useState } from 'react'

import { t } from '@/i18n/translate'

import { readBadge, retryBadge, saveBadge } from './challengeStorage'
import { readAuthenticationContext } from './gameDataPersistence'
import { recordWeekly, retryWeekly } from './WeeklyChallenge'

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
  return `bwh.daily.v${game === 'parking-pickup' ? 2 : 1}.${game}.${readAuthenticationContext().accountId ?? 'guest'}`
}

export function readDaily(game: Game, unlocked: number, day = today()): Daily {
  try {
    const saved = JSON.parse(readBadge(key(game)) ?? 'null') as Daily | null
    if (saved?.day === day && Number.isInteger(saved.level) && saved.level >= 1 && saved.level <= unlocked
      && Number.isInteger(saved.stars) && saved.stars >= 0 && saved.stars <= 3) return saved
  } catch { /* The rotation works even without storage. */ }
  // A step that the count divides would pick the same board every day. Keep the original ones where they work.
  const count = Math.max(1, unlocked)
  const step = count > 40 ? 83 : count > 30 ? 41 : 31
  return { day, level: 1 + ((day * step + (game === 'parking-pickup' ? 7 : 0)) % count), stars: 0 }
}

function saveDaily(game: Game, daily: Daily): void {
  saveBadge(key(game), JSON.stringify(daily))
}

export function retryChallenges(game: Game): void {
  retryBadge(key(game))
  retryWeekly(game)
}

export function recordDaily(game: Game, level: number, stars: number, unlocked: number): void {
  recordWeekly(game, level, stars)
  const daily = readDaily(game, unlocked)
  saveDaily(game, level === daily.level && stars > daily.stars ? { ...daily, stars } : daily)
}

export function DailyChallenge({ game, unlocked, objective, best, onPlay }: Props): ReactElement {
  const [day, setDay] = useState(() => today())
  const daily = readDaily(game, unlocked, day)
  useEffect(() => {
    const refresh = () => setDay(today())
    const timer = window.setInterval(refresh, 60_000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])

  const Icon = daily.stars === 3 ? Trophy : CalendarCheck

  return (
    <button
      className="flex w-full max-w-72 items-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-3 py-2 text-left text-amber-950 shadow-sm active:scale-95 dark:border-amber-600 dark:bg-amber-950 dark:text-amber-50"
      data-testid="daily-challenge"
      onClick={() => {
        saveDaily(game, daily)
        onPlay(daily.level)
      }}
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
