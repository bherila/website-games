import { Grid3x3, Play } from 'lucide-react'
import type { KeyboardEvent, ReactElement } from 'react'

import { t } from '@/i18n/translate'
import { cn } from '@/lib/utils'

import { OverlayDialog } from '../../_shared/OverlayDialog'
import { introductions, marbleCounts, trayPieces } from '../levels/introductions'
import type { LevelDef } from '../levels/levelTypes'
import { MARBLE_KINDS, type MarbleKind } from '../physics/marbles'
import { PIECES } from '../pieces/pieceCatalog'
import { MarbleChip } from './MarbleChip'
import { PieceIcon } from './PieceIcon'

interface LevelIntroProps {
  level: LevelDef
  onStart: () => void
  onLevels: () => void
}

function NewBadge(): ReactElement {
  return <span className="absolute -right-1.5 -top-2 rounded-full bg-amber-400 px-1.5 text-[10px] font-black uppercase leading-4 text-amber-950 shadow-sm">{t('New')}</span>
}

/**
 * The screen between picking a level and its board: what the level is called, what is coming,
 * and the marbles and pieces in it, with anything met for the first time shown larger. It covers
 * the whole screen while the board's graphics load behind it.
 */
export function LevelIntro({ level, onStart, onLevels }: LevelIntroProps): ReactElement {
  const fresh = introductions(level)
  // Everything is new on level 1; only its piece needs pointing out.
  const isNewMarble = (kind: MarbleKind): boolean => level.id > 1 && fresh.marbles.has(kind)
  // The dialog holds the focus, so Enter or Space starts the level; a key still held from the last one does not.
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.target === event.currentTarget && !event.repeat && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault()
      onStart()
    }
  }

  return (
    <OverlayDialog
      aria-describedby="marble-works-intro"
      aria-labelledby="marble-works-intro-title"
      aria-modal="true"
      className="fixed inset-0 z-40 flex overflow-y-auto overscroll-contain bg-gradient-to-b from-sky-300 via-sky-100 to-sky-50 pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-[max(1rem,env(safe-area-inset-top))] dark:from-sky-950 dark:via-slate-900 dark:to-slate-950"
      data-testid="level-intro"
      onKeyDown={handleKeyDown}
    >
      <div className="m-auto flex w-full max-w-md flex-col items-center gap-6 text-center [@media(max-height:500px)]:gap-3 [@media(max-height:500px)]:max-w-2xl">
        <div className="flex flex-col items-center gap-2">
          <p className="rounded-full bg-white/80 px-3 py-1 text-sm font-black text-sky-900 shadow-sm dark:bg-white/10 dark:text-sky-100">{t('Level :level', { level: level.id })}</p>
          <h2 className="text-balance text-4xl font-black tracking-tight text-slate-900 [@media(max-height:500px)]:text-3xl dark:text-white" id="marble-works-intro-title">{t(level.title)}</h2>
          <p className="max-w-sm text-balance text-lg font-medium leading-snug text-slate-700 dark:text-slate-200" id="marble-works-intro">{t(level.intro)}</p>
        </div>

        <ul aria-label={t('Marbles in this level')} className="flex flex-wrap justify-center gap-2" data-testid="intro-marbles">
          {marbleCounts(level).map(({ kind, count }) => (
            <li className={cn('relative flex items-center gap-2 rounded-full bg-white/80 py-1.5 pl-2.5 pr-3 text-sm font-bold text-slate-800 shadow-sm dark:bg-white/10 dark:text-slate-100', isNewMarble(kind) && 'ring-2 ring-amber-400')} key={kind}>
              <MarbleChip className={kind === 'mini' ? 'size-4' : 'size-6'} kind={kind} />
              {t(MARBLE_KINDS[kind].label)}
              <span className="tabular-nums text-slate-500 dark:text-slate-400">×{count}</span>
              {isNewMarble(kind) && <NewBadge />}
            </li>
          ))}
        </ul>

        <ul aria-label={t('Pieces in this level')} className="flex flex-wrap items-end justify-center gap-2.5" data-testid="intro-pieces">
          {trayPieces(level).map((pieceId) => {
            const isNew = fresh.pieces.has(pieceId)

            return (
              <li className={cn('relative flex flex-col items-center gap-1 rounded-2xl bg-white/80 p-1.5 text-slate-800 shadow-sm dark:bg-white/10 dark:text-slate-100', isNew ? 'w-24 ring-2 ring-amber-400' : 'w-[4.5rem]')} data-new={isNew} data-piece={pieceId} key={pieceId}>
                <PieceIcon className={isNew ? 'size-16 [@media(max-height:500px)]:size-12' : 'size-10 [@media(max-height:500px)]:size-8'} pieceId={pieceId} />
                <span className={cn('w-full break-words font-bold leading-tight', isNew ? 'text-xs' : 'text-[11px]')}>
                  {t(PIECES[pieceId].name)} <span className="tabular-nums text-slate-500 dark:text-slate-400">×{level.inventory[pieceId]}</span>
                </span>
                {isNew && <NewBadge />}
              </li>
            )
          })}
        </ul>

        <div className="flex items-center gap-3">
          <button aria-label={t('Level select')} className="flex size-12 items-center justify-center rounded-full bg-white/80 text-slate-800 shadow-md transition-transform active:scale-95 dark:bg-white/10 dark:text-slate-100" type="button" onClick={onLevels}>
            <Grid3x3 aria-hidden="true" className="size-5" />
          </button>
          <button className="flex h-14 min-w-40 items-center justify-center gap-2 rounded-full bg-emerald-600 px-8 text-lg font-black text-white shadow-lg transition-transform hover:bg-emerald-700 active:scale-95" type="button" onClick={onStart}>
            <Play aria-hidden="true" className="size-5 fill-current" />
            {t('Start')}
          </button>
        </div>
      </div>
    </OverlayDialog>
  )
}
