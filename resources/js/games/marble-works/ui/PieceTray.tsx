import type { PointerEvent as ReactPointerEvent, ReactElement, Ref } from 'react'

import { t } from '@/i18n/translate'
import { cn } from '@/lib/utils'

import { trayPieces } from '../levels/introductions'
import type { LevelDef } from '../levels/levelTypes'
import { FAMILY_LABELS, FAMILY_ORDER, type PieceId,PIECES } from '../pieces/pieceCatalog'
import { FAMILY_COLORS } from '../scene/palette'
import { PieceIcon } from './PieceIcon'

interface PieceTrayProps {
  level: LevelDef
  remaining: Readonly<Partial<Record<PieceId, number>>>
  armed: PieceId | null
  disabled: boolean
  shakePiece: { pieceId: PieceId; key: number } | null
  onArm: (pieceId: PieceId) => void
  /** A press on a card; with a mouse or pen it can turn into dragging the piece out. */
  onPiecePointerDown?: (pieceId: PieceId, event: ReactPointerEvent<HTMLButtonElement>) => void
  trayRef?: Ref<HTMLDivElement>
  className?: string
}

const COMPACT_TRAY_PIECES = 5

/**
 * The piece picker: one card per piece type in this level's inventory, grouped by
 * family, with a live count badge. Bottom strip in portrait, left column on wide screens.
 * Tap or click a card to pick it, or drag a card onto the board with a mouse or pen.
 */
export function PieceTray({ level, remaining, armed, disabled, shakePiece, onArm, onPiecePointerDown, trayRef, className }: PieceTrayProps): ReactElement {
  const pieceIds = trayPieces(level)
  // On a phone, cards share the strip's width so a full tray shows every piece without scrolling.
  const compact = pieceIds.length >= COMPACT_TRAY_PIECES
  const families = FAMILY_ORDER.filter((family) => pieceIds.some((pieceId) => PIECES[pieceId].family === family))

  return (
    <div
      aria-label={t('Piece tray')}
      className={cn(
        'z-10 shrink-0 select-none border-white/60 bg-white/80 shadow-lg shadow-slate-950/10 backdrop-blur-md transition-opacity dark:border-white/10 dark:bg-slate-900/80',
        // The insets keep every card clear of the screen edge, where a tablet's edge swipes,
        // case lip and rounded corners swallow touches.
        'flex gap-1.5 overflow-x-auto border-t py-2 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))]',
        compact && 'max-md:gap-1 max-md:px-[max(0.5rem,env(safe-area-inset-left))]',
        'md:flex-col md:gap-2 md:overflow-x-visible md:overflow-y-auto md:border-r md:border-t-0 md:pb-3 md:pt-[max(0.75rem,env(safe-area-inset-top))] md:pl-[max(1.25rem,env(safe-area-inset-left))] md:pr-4',
        // A phone on its side is too short for one card per row.
        '[@media(min-width:768px)_and_(max-height:500px)]:grid [@media(min-width:768px)_and_(max-height:500px)]:grid-cols-2 [@media(min-width:768px)_and_(max-height:500px)]:content-start [@media(min-width:768px)_and_(max-height:500px)]:pr-3',
        disabled && 'pointer-events-none opacity-45',
        className,
      )}
      data-testid="piece-tray"
      ref={trayRef}
      role="toolbar"
    >
      <style>{`
        @keyframes marble-works-shake {
          0%, 100% { transform: translateX(0); }
          25% { transform: translateX(-4px); }
          75% { transform: translateX(4px); }
        }
        .marble-works-shake { animation: marble-works-shake 180ms ease-in-out 2; }
        @media (prefers-reduced-motion: reduce) { .marble-works-shake { animation: none; } }
      `}
      </style>
      {families.map((family, familyIndex) => (
        <div
          className={cn(
          'flex shrink-0 items-end gap-1.5 md:flex-col md:items-stretch md:gap-2',
          '[@media(min-width:768px)_and_(max-height:500px)]:contents',
          compact && 'max-md:min-w-[calc(var(--family-size)*3rem)] max-md:shrink max-md:grow-[var(--family-size)] max-md:basis-0 max-md:gap-1',
          familyIndex > 0 && 'border-l border-slate-200 pl-1.5 md:border-l-0 md:border-t md:pl-0 md:pt-2 dark:border-white/10',
          familyIndex > 0 && compact && 'max-md:pl-1',
        )}
          key={family}
          style={{ ['--family-size' as string]: pieceIds.filter((pieceId) => PIECES[pieceId].family === family).length }}
        >
          <span className="sr-only">{t(FAMILY_LABELS[family])}</span>
          {/* Dropped on short screens so a full tray fits an iPad in landscape without scrolling. */}
          <span aria-hidden="true" className="hidden text-center text-[10px] font-black uppercase tracking-wide text-slate-400 [@media(min-width:768px)_and_(min-height:900px)]:block">{t(FAMILY_LABELS[family])}</span>
          {pieceIds.filter((pieceId) => PIECES[pieceId].family === family).map((pieceId) => {
            const count = remaining[pieceId] ?? 0
            const selected = armed === pieceId
            const used = count <= 0

            return (
              <button
                aria-label={t(':piece, :count left', { piece: t(PIECES[pieceId].name), count })}
                aria-pressed={selected}
                className={cn(
                  'relative flex h-20 w-[4.5rem] shrink-0 flex-col items-center justify-center gap-0.5 rounded-2xl border bg-white px-1 pb-1 pt-1.5 text-slate-700 shadow-sm transition-transform active:scale-95 md:h-24 md:w-[5.75rem] dark:bg-slate-800 dark:text-slate-100',
                  '[@media(min-width:768px)_and_(max-height:500px)]:h-[4.25rem] [@media(min-width:768px)_and_(max-height:500px)]:w-16',
                  compact && 'max-md:w-auto max-md:min-w-12 max-md:max-w-[4.5rem] max-md:flex-1',
                  selected ? '-translate-y-1 border-transparent shadow-md ring-2' : 'border-slate-200 dark:border-white/10',
                  used && !selected && 'bg-slate-100 text-slate-400 dark:bg-slate-800/60',
                  !used && 'cursor-grab active:cursor-grabbing',
                  shakePiece?.pieceId === pieceId && 'marble-works-shake',
                )}
                disabled={disabled}
                data-piece={pieceId}
                data-testid={`tray-${pieceId}`}
                key={`${pieceId}-${shakePiece?.pieceId === pieceId ? shakePiece.key : 0}`}
                style={selected ? { ['--tw-ring-color' as string]: FAMILY_COLORS[PIECES[pieceId].family] } : undefined}
                type="button"
                onClick={() => onArm(pieceId)}
                onPointerDown={(event) => onPiecePointerDown?.(pieceId, event)}
              >
                <PieceIcon className="size-11 md:size-14 [@media(min-width:768px)_and_(max-height:500px)]:size-9" muted={used} pieceId={pieceId} />
                <span className={cn('w-full text-center text-[10px] font-bold leading-tight md:text-xs [@media(min-width:768px)_and_(max-height:500px)]:text-[10px]', compact ? 'max-md:line-clamp-2 md:truncate' : 'truncate')}>{t(PIECES[pieceId].name)}</span>
                <span
                  className={cn(
                    'absolute -right-1 -top-1 flex min-w-6 items-center justify-center rounded-full border-2 border-white px-1 text-[11px] font-black leading-5 text-white shadow-sm dark:border-slate-900',
                    used ? 'bg-slate-400' : 'bg-slate-800',
                    selected && !used && 'motion-safe:animate-pulse',
                  )}
                >
                  ×{count}
                </span>
              </button>
            )
          })}
        </div>
      ))}
    </div>
  )
}
