import { Box, Circle, Grid3x3, RotateCcw, Star } from 'lucide-react'
import type { ReactElement } from 'react'

import { t, tn } from '@/i18n/translate'

import { FullscreenBottomControlButton } from '../_shared/FullscreenButton'
import { BottomControlButton, GameBottomToolbar } from '../_shared/GameControlPrimitives'
import { computeStars } from './gameTypes'
import type { LevelDef } from './levels/levelTypes'

interface GameHudProps {
  ballsRemaining: number
  blocksCleared: number
  level: LevelDef
  onLevelSelect: () => void
  onRetry: () => void
}

export function GameHud({ ballsRemaining, blocksCleared, level, onLevelSelect, onRetry }: GameHudProps): ReactElement {
  const total = level.platforms.reduce((sum, platform) => sum + platform.blocks.length, 0)
  const stars = computeStars(ballsRemaining, level.starThresholds)

  return (
    <>
      <div className="pointer-events-none absolute inset-x-3 top-3 z-10 flex items-center justify-between gap-1 @max-[300px]:inset-x-1">
        <div
          aria-label={t('Level :level', { level: level.id })}
          className="flex items-center justify-center rounded-2xl border border-white/70 bg-white/85 px-3 py-1.5 @max-[300px]:px-1.5 shadow-lg shadow-slate-950/10 backdrop-blur-md dark:border-white/10 dark:bg-slate-900/80"
        >
          <span className="text-xl font-black leading-none tabular-nums text-slate-900 dark:text-slate-50">{level.id}</span>
        </div>

        <div className="flex items-center gap-1.5 rounded-2xl bg-slate-950/80 px-2 py-2 text-white shadow-md">
          <div
            aria-label={t(':cleared of :total blocks cleared', { cleared: blocksCleared, total })}
            className="flex items-center gap-1 text-sm font-black tabular-nums"
            role="img"
          >
            <Box aria-hidden="true" className="size-4 text-orange-300 @max-[300px]:hidden" />
            {blocksCleared}/{total}
          </div>
          <div aria-label={tn(':count star|:count stars', stars)} className="flex border-l border-white/30 pl-2" role="img">
            {[1, 2, 3].map((position) => (
              <Star
                aria-hidden="true"
                className={position <= stars ? 'size-4 fill-amber-400 text-amber-300' : 'size-4 text-white/50'}
                key={position}
              />
            ))}
          </div>
        </div>

        <div
          aria-label={t('Balls remaining :count', { count: ballsRemaining })}
          className="flex items-center gap-1.5 rounded-2xl bg-gradient-to-b from-red-500 to-amber-600 px-3 py-1.5 @max-[300px]:px-1.5 text-white shadow-lg shadow-red-950/25"
        >
          <Circle aria-hidden="true" className="size-5 fill-slate-900 text-slate-900 @max-[300px]:hidden" />
          <span className="text-2xl font-black leading-none tabular-nums">{ballsRemaining}</span>
        </div>
      </div>

      <GameBottomToolbar>
        <BottomControlButton disabled={false} icon={<RotateCcw />} label={t('Retry')} variant="ghost" onClick={onRetry} />
        <BottomControlButton disabled={false} icon={<Grid3x3 />} label={t('Level select')} variant="ghost" onClick={onLevelSelect} />
        <FullscreenBottomControlButton />
      </GameBottomToolbar>
    </>
  )
}
