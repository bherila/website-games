import { ArrowLeft, Lock, Star } from 'lucide-react'
import type { ReactElement } from 'react'

import { t, tn } from '@/i18n/translate'
import { cn } from '@/lib/utils'

import { FullscreenIconButton } from './FullscreenButton'
import { WeeklyChallenge, type WeeklyGame } from './WeeklyChallenge'

export interface LevelSelectProgress {
  unlockedLevel: number
  stars: Record<number, number>
}

interface LevelSelectGridProps {
  emoji: string | ReactElement
  title: string
  levelIds: readonly number[]
  progress: LevelSelectProgress
  exitHref?: string
  weekly?: { game: WeeklyGame, stars: Record<number, number> }
  challenge?: ReactElement
  collection?: ReactElement
  detail?: (id: number) => string
  footer?: string
  isUnlocked?: (id: number) => boolean
  /** Splits the levels into waves of this many, each under its own heading. */
  waveSize?: number
  /** Level names, shown under unlocked tiles. */
  levelTitle?: (id: number) => string
  onSelectLevel: (levelId: number) => void
}

/**
 * Shared campaign level-select grid: locked tiles past the unlock watermark,
 * best-star rows on unlocked tiles, and a pulse on the next unplayed level.
 */
export function LevelSelectGrid({ emoji, title, levelIds, progress, exitHref, challenge, weekly, collection, detail, footer, isUnlocked, levelTitle, waveSize, onSelectLevel }: LevelSelectGridProps): ReactElement {
  const waves = waveSize ? Array.from({ length: Math.ceil(levelIds.length / waveSize) }, (_, index) => levelIds.slice(index * waveSize, (index + 1) * waveSize)) : [levelIds]
  const nextUnplayedLevelId = findNextUnplayedLevelId(isUnlocked ? levelIds.filter(isUnlocked) : levelIds, progress)

  return (
    <div className="h-full overflow-y-auto px-3 py-4">
      {/* m-auto (not justify-center on the scroll container) so a grid taller
          than the viewport scrolls from its top instead of clipping it. */}
      <div className="m-auto flex min-h-full w-fit flex-col items-center justify-center gap-4">
        <div className="flex items-center gap-2">
          {exitHref && (
            <a
              className="flex min-h-11 items-center gap-1.5 rounded-full border border-white/70 bg-white/80 px-3 py-1.5 text-xs font-bold text-slate-700 shadow-sm transition-transform active:scale-95 dark:border-white/10 dark:bg-slate-900/80 dark:text-slate-200"
              data-testid="level-select-exit"
              href={exitHref}
            >
              <ArrowLeft aria-hidden="true" className="size-3.5" />
              {t('All Games')}
            </a>
          )}
          <FullscreenIconButton
            className="rounded-full border border-white/70 bg-white/80 text-slate-700 shadow-sm transition-transform active:scale-95 dark:border-white/10 dark:bg-slate-900/80 dark:text-slate-200"
            iconClassName="size-4"
          />
        </div>
        {typeof emoji === 'string' && <span aria-hidden="true" className="text-4xl">{emoji}</span>}
        <h1 className="flex items-center gap-2 text-lg font-black tracking-tight text-slate-900 dark:text-slate-50">
          {typeof emoji !== 'string' && emoji}
          {title}
        </h1>
        {challenge}
        {weekly && <WeeklyChallenge {...weekly} levels={levelIds.length} />}
        {waves.map((wave, index) => (
          <section key={wave[0] ?? index} className="flex flex-col items-center gap-2">
            {waveSize && <h2 className="text-sm font-black text-slate-700 dark:text-slate-200">{t('Wave :number', { number: index + 1 })}</h2>}
            <div className="grid justify-items-center gap-1 min-[350px]:gap-2 sm:gap-3" style={{ gridTemplateColumns: `repeat(${Math.min(5, Math.max(1, levelIds.length))}, minmax(0, 1fr))` }}>
              {wave.map((levelId) => (
                <LevelTile
                  key={levelId}
                  levelId={levelId}
                  detail={detail?.(levelId)}
                  pulsing={levelId === nextUnplayedLevelId}
                  stars={progress.stars[levelId] ?? 0}
                  title={levelTitle?.(levelId)}
                  unlocked={isUnlocked ? isUnlocked(levelId) : levelId <= progress.unlockedLevel}
                  onSelect={onSelectLevel}
                />
              ))}
            </div>
          </section>
        ))}
        {collection}
        {footer && <p className="text-xs font-medium text-slate-600 dark:text-slate-400">{footer}</p>}
      </div>
    </div>
  )
}

interface LevelTileProps {
  detail: string | undefined
  levelId: number
  pulsing: boolean
  stars: number
  title?: string | undefined
  unlocked: boolean
  onSelect: (levelId: number) => void
}

function LevelTile({ levelId, detail, pulsing, stars, title, unlocked, onSelect }: LevelTileProps): ReactElement {
  if (!unlocked) {
    return (
      <div
        aria-label={t('Level :level locked', { level: levelId })}
        className="flex size-[3.25rem] min-[350px]:size-14 items-center justify-center rounded-xl border border-slate-300/70 bg-slate-200/70 text-slate-400 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-600"
        data-testid={`level-tile-${levelId}`}
        data-unlocked="false"
        role="img"
      >
        <Lock aria-hidden="true" className="size-5" />
      </div>
    )
  }

  const tile = (
    <button
      aria-label={[tn('Level :level, :count star|Level :level, :count stars', stars, { level: levelId }), detail].filter(Boolean).join(', ')}
      className={cn(
        'flex size-[3.25rem] min-[350px]:size-14 flex-col items-center justify-center gap-0.5 rounded-xl border border-white/70 bg-white/90 text-slate-900 shadow-md shadow-slate-950/10 transition-transform active:scale-95 dark:border-white/10 dark:bg-slate-900/85 dark:text-slate-50',
        pulsing && 'animate-pulse',
      )}
      data-testid={`level-tile-${levelId}`}
      data-unlocked="true"
      type="button"
      onClick={() => onSelect(levelId)}
    >
      <span className="text-lg font-black leading-none tabular-nums">{levelId}</span>
      <span className="flex gap-0.5">
        {([0, 1, 2] as const).map((starIndex) => (
          <Star
            aria-hidden="true"
            className={cn(
              'size-2.5',
              starIndex < stars ? 'fill-amber-400 text-amber-500' : 'fill-none text-slate-300 dark:text-slate-700',
            )}
            key={starIndex}
          />
        ))}
      </span>
      {detail && <span className="max-w-full truncate text-[10px] font-bold leading-none text-cyan-200">{detail}</span>}
    </button>
  )

  return title === undefined ? tile : (
    <div className="flex w-14 flex-col items-center gap-1 min-[350px]:w-16">
      {tile}
      <span aria-hidden="true" className="line-clamp-2 w-full hyphens-auto break-words text-center text-[10px] font-bold leading-tight text-slate-700 dark:text-slate-300">{title}</span>
    </div>
  )
}

function findNextUnplayedLevelId(levelIds: readonly number[], progress: LevelSelectProgress): number | null {
  const nextLevelId = levelIds.find((levelId) => levelId <= progress.unlockedLevel && progress.stars[levelId] === undefined)

  return nextLevelId ?? null
}
