import { Grid3x3, RotateCcw, Undo2 } from 'lucide-react'
import type { ReactElement } from 'react'

import { t } from '@/i18n/translate'

import { OverlayDialog } from '../../_shared/OverlayDialog'
import type { DeathCause } from '../engine/types'

interface DeathOverlayProps {
  cause: DeathCause | null
  onRestart: () => void
  onMenu: () => void
  /** Takes back the last move; null when there is nothing to undo. */
  onUndo?: (() => void) | null
}

const CAUSE_EMOJI: Readonly<Record<DeathCause, string>> = {
  drowned: '💧',
  burned: '🔥',
  monster: '👾',
}

/** Death overlay: cause icon plus restart/menu. Restarting resets the level and move counter. */
export function DeathOverlay({ cause, onRestart, onMenu, onUndo = null }: DeathOverlayProps): ReactElement {
  return (
    <OverlayDialog
      aria-label={t('You died')}
      className="pointer-events-auto absolute inset-0 z-30 overflow-y-auto overscroll-contain bg-slate-950/50 backdrop-blur-[2px]"
    >
      {/* m-auto + min-h-full on the child (never items-center on the scroll
          container, per games/_shared/LevelSelectGrid.tsx) so a dialog taller
          than the overlay scrolls from its own top instead of clipping it. */}
      <div
        className="m-auto flex min-h-full w-fit flex-col items-center justify-center gap-6 p-4"
        data-testid="death-dialog"
      >
        <span aria-hidden="true" className="text-5xl">{cause ? CAUSE_EMOJI[cause] : '💀'}</span>

        <div className="flex items-center gap-4">
          {onUndo && (
            <button
              aria-label={t('Undo move')}
              className="flex size-14 items-center justify-center rounded-full bg-gradient-to-b from-amber-300 to-amber-500 text-slate-900 shadow-xl transition-transform active:scale-95"
              type="button"
              onClick={onUndo}
            >
              <Undo2 aria-hidden="true" className="size-6" />
            </button>
          )}
          <button
            aria-label={t('Restart level')}
            className="flex size-14 animate-pulse items-center justify-center rounded-full bg-gradient-to-b from-rose-400 to-rose-600 text-white shadow-xl transition-transform active:scale-95"
            type="button"
            onClick={onRestart}
          >
            <RotateCcw aria-hidden="true" className="size-6" />
          </button>
          <button
            aria-label={t('Level select')}
            className="flex size-14 items-center justify-center rounded-full border border-white/70 bg-white/90 text-slate-800 shadow-xl transition-transform active:scale-95 dark:border-white/10 dark:bg-slate-900/85 dark:text-slate-100"
            type="button"
            onClick={onMenu}
          >
            <Grid3x3 aria-hidden="true" className="size-6" />
          </button>
        </div>
      </div>
    </OverlayDialog>
  )
}
