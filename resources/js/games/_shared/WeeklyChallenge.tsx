import { CheckCircle2, Trophy } from 'lucide-react'
import { type ReactElement, useEffect, useState } from 'react'
import { z } from 'zod'

import { t } from '@/i18n/translate'

import { readBadge, retryBadge, saveBadge } from './challengeStorage'
import { readAuthenticationContext } from './gameDataPersistence'

export type WeeklyGame = 'parking-pickup' | 'block-blaster' | 'tower-defense'

const record = z.object({
  week: z.int(), stars: z.record(z.string().regex(/^[1-9][0-9]?$/), z.int().min(1).max(3)), best: z.int().min(0),
})

function key(game: WeeklyGame): string {
  return 'bwh.weekly.v1.' + game + '.' + (readAuthenticationContext().accountId ?? 'guest')
}

// Weeks begin on local Monday. Use calendar days so DST cannot move a result between weeks.
export function mondayWeek(now = new Date()): number {
  return Math.floor((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86_400_000 + 3) / 7)
}

export function readWeek(game: WeeklyGame, week = mondayWeek()): z.infer<typeof record> {
  try {
    const previous = record.parse(JSON.parse(readBadge(key(game)) ?? 'null'))
    if (previous.week === week) return previous
    return { week, stars: {}, best: previous.best }
  } catch {
    return { week, stars: {}, best: 0 }
  }
}

const total = (scores: Record<string, number>): number => Object.values(scores).reduce((sum, n) => sum + n, 0)

export function recordWeekly(game: WeeklyGame, level: number, stars: number): void {
  if (stars < 1 || stars > 3) return
  const current = readWeek(game)
  if ((current.stars[level] ?? 0) >= stars) return
  current.stars[level] = stars
  current.best = Math.max(current.best, total(current.stars))
  saveBadge(key(game), JSON.stringify(current))
}

export function retryWeekly(game: WeeklyGame): void {
  retryBadge(key(game))
}

export function WeeklyChallenge({ game, stars, levels }: { game: WeeklyGame, stars: Record<number, number>, levels: number }): ReactElement {
  const [week, setWeek] = useState(mondayWeek)
  useEffect(() => {
    const refresh = () => setWeek(mondayWeek())
    const interval = window.setInterval(refresh, 60_000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])
  const current = readWeek(game, week)
  const earned = total(current.stars)
  const target = [6, 9, 8, 12][week % 4]!
  const scores = Object.values(stars)
  const won = scores.filter((score) => score > 0).length
  const perfect = scores.filter((score) => score === 3).length
  const badges = [
    [t('First victory'), Math.min(won, 1), 1],
    [t('Five perfect levels'), Math.min(perfect, 5), 5],
    [t('Campaign complete'), won, levels],
    [t('All stars'), perfect, levels],
  ] as const
  return (
    <details className="w-full max-w-72 rounded-xl border border-indigo-200 bg-indigo-50 px-3 text-xs text-indigo-950 dark:border-indigo-400/30 dark:bg-indigo-950 dark:text-indigo-100">
      <summary className="cursor-pointer py-3.5 text-center font-bold">
        <Trophy aria-hidden="true" className="mr-1 inline size-4" />
        {earned >= target ? t('Weekly goal reached!') : t('Weekly stars · :earned/:target', { earned, target })}
        <span className="mx-1">·</span>{t('Badges :count/4', { count: badges.filter(([, n, goal]) => n >= goal).length })}
      </summary>
      <div className="space-y-2 pb-3">
        <p>{t('Your best stars per level on this device count until Monday. Replay to improve.')}</p>
        <progress aria-label={t('Weekly challenge')} className="w-full accent-indigo-500" max={target} value={Math.min(earned, target)} />
        <p className="font-bold">{t('Stars :earned/:target · Best week :best', { earned, target, best: current.best })}</p>
        {badges.map(([label, count, goal]) => (
          <div key={label} className="flex items-center gap-2">
            <CheckCircle2 className={count >= goal ? 'size-4 text-emerald-600 dark:text-emerald-300' : 'size-4 opacity-30'} aria-hidden="true" />
            <span className="flex-1">{label}</span><strong>{count}/{goal}</strong>
          </div>
        ))}
      </div>
    </details>
  )
}
