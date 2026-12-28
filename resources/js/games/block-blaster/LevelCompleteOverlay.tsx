import { ArrowRight, Grid3x3, RotateCcw, Star, Trophy } from 'lucide-react'
import type { ReactElement } from 'react'

import { t, tn } from '@/i18n/translate'
import { cn } from '@/lib/utils'

import { OverlayDialog } from '../_shared/OverlayDialog'

interface LevelCompleteOverlayProps {
  isFinalLevel: boolean
  saveWarning: ReactElement | null
  stars: 1 | 2 | 3
  onLevelSelect: () => void
  onNext: () => void
  onReplay: () => void
}

export function LevelCompleteOverlay({ isFinalLevel, saveWarning, stars, onLevelSelect, onNext, onReplay }: LevelCompleteOverlayProps): ReactElement {
  return (
    <OverlayDialog
      aria-label={t('Level complete')}
      className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/40 backdrop-blur-[2px]"
    >
      <style>{`
        @keyframes block-blaster-star-enter {
          from {
            opacity: 0;
            transform: scale(0.3) rotate(-25deg);
          }

          to {
            opacity: 1;
            transform: scale(1) rotate(0deg);
          }
        }

        .block-blaster-star {
          animation: block-blaster-star-enter 420ms cubic-bezier(0.34, 1.56, 0.64, 1) both;
        }

        @media (prefers-reduced-motion: reduce) {
          .block-blaster-star {
            animation: none;
          }
        }
      `}
      </style>

      <div className="flex flex-col items-center gap-6">
        <div aria-label={tn(':count star|:count stars', stars)} className="flex gap-2" data-stars={stars} data-testid="level-complete-stars" role="img">
          {([1, 2, 3] as const).map((starPosition) => (
            <Star
              aria-hidden="true"
              className={cn(
                'block-blaster-star size-12',
                starPosition <= stars ? 'fill-amber-400 text-amber-500' : 'fill-none text-white/30',
              )}
              key={starPosition}
              style={{ animationDelay: `${starPosition * 150}ms` }}
            />
          ))}
        </div>

        {saveWarning}

        <div className="flex items-center gap-4">
          <button
            aria-label={t('Replay level')}
            className="flex size-14 items-center justify-center rounded-full border border-white/70 bg-white/90 text-slate-800 shadow-xl transition-transform active:scale-95 dark:border-white/10 dark:bg-slate-900/85 dark:text-slate-100"
            type="button"
            onClick={onReplay}
          >
            <RotateCcw aria-hidden="true" className="size-6" />
          </button>

          {isFinalLevel ? (
            <div
              aria-label={t('All levels complete')}
              className="flex size-14 items-center justify-center rounded-full bg-gradient-to-b from-amber-600 to-amber-700 text-white shadow-xl"
              role="img"
            >
              <Trophy aria-hidden="true" className="size-6" />
            </div>
          ) : (
            <button
              aria-label={t('Next level')}
              className="flex size-14 animate-pulse items-center justify-center rounded-full bg-gradient-to-b from-emerald-600 to-emerald-700 text-white shadow-xl transition-transform active:scale-95"
              type="button"
              onClick={onNext}
            >
              <ArrowRight aria-hidden="true" className="size-6" />
            </button>
          )}
          <button
            aria-label={t('Level select')}
            className="flex size-14 items-center justify-center rounded-full border border-white/70 bg-white/90 text-slate-800 shadow-xl transition-transform active:scale-95 dark:border-white/10 dark:bg-slate-900/85 dark:text-slate-100"
            type="button"
            onClick={onLevelSelect}
          >
            <Grid3x3 aria-hidden="true" className="size-6" />
          </button>
        </div>
      </div>
    </OverlayDialog>
  )
}
