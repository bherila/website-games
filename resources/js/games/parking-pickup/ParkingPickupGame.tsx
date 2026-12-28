import './parking-pickup.css'

import { Coins, LockOpen, RotateCcw, Shapes, Truck, Undo2 } from 'lucide-react'
import { type ReactElement, type ReactNode, useState, useSyncExternalStore } from 'react'

import { formatNumber, t, tn } from '@/i18n/translate'
import { cn } from '@/lib/utils'

import { OverlayDialog } from '../_shared/OverlayDialog'
import { StarRow } from '../_shared/StarRow'
import { PortraitGameShell } from '../PortraitGameShell'
import { COLORS, type Rider } from './engine/types'
import { LEVELS } from './levels'
import { NOTICES, noticeValues, RIDER_NAMES } from './names'
import { ParkingScene } from './ParkingScene'
import { Round } from './play/round'
import { MARKS, PAINT } from './scene/models'

const CHIP = 'rounded-lg bg-slate-950/80 px-2.5 py-1.5 text-sm font-bold tabular-nums text-white'

const prefersCalm = (): boolean => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

export function ParkingPickupGame({ firstLevel = 1 }: { firstLevel?: number }): ReactElement {
  const [marks, setMarks] = useState(false)
  const [level, setLevel] = useState(firstLevel)
  const [round, setRound] = useState(() => new Round(LEVELS[firstLevel - 1]!, 0, prefersCalm()))
  const [startCoins, setStartCoins] = useState(0)
  const status = useSyncExternalStore(round.watch, () => round.status)

  const start = (next: number, coins: number): void => {
    setLevel(next)
    setStartCoins(coins)
    setRound(new Round(LEVELS[next - 1]!, coins, prefersCalm()))
  }
  const nextLevel = level < LEVELS.length ? level + 1 : 1

  return (
    <PortraitGameShell
      className="parking-pickup fixed inset-x-0 top-0 bg-[#747b8c] pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] text-white"
      contentClassName="relative"
    >
      <h1 className="sr-only">{t('Parking Pickup')}</h1>
      {/* The scene shows the level on the station sign. */}
      <h2 className="sr-only">{t('Level :level', { level })}</h2>
      <div className="min-h-0 flex-1">
        <ParkingScene marks={marks} round={round} sign={t('Level :level', { level })} />
      </div>

      <div className="pointer-events-none absolute inset-x-2 top-2 flex items-start gap-1.5">
        <span className={CHIP}>{t(':count to go', { count: status.left })}</span>
        <span className={cn(CHIP, 'ml-auto flex items-center gap-1 text-amber-300')}>
          <Coins aria-hidden="true" className="size-4" />
          <span aria-hidden="true">{formatNumber(status.coins)}</span>
          <span className="sr-only">{tn(':count coin|:count coins', status.coins)}</span>
        </span>
        <button
          aria-label={t('Show shapes with the colors')}
          aria-pressed={marks}
          className={cn('pointer-events-auto -my-1 grid size-11 place-items-center rounded-lg bg-slate-950/80', marks && 'bg-white text-slate-950')}
          type="button"
          onClick={() => setMarks(!marks)}
        >
          <Shapes aria-hidden="true" className="size-5" />
        </button>
      </div>

      <div className="pointer-events-none absolute inset-x-2 bottom-2 flex flex-col items-center gap-2">
        <p className="min-h-6 rounded-lg px-2 text-center text-sm leading-6 font-bold text-balance text-white [text-shadow:0_1px_3px_#0009]" role="status">
          {status.notice && t(NOTICES[status.notice], noticeValues(status.unlockPrice))}
        </p>
        <div aria-label={t('Game controls')} className="pointer-events-auto grid w-full max-w-md grid-cols-4 gap-1.5" role="toolbar">
          <Control count={status.undos} disabled={!status.canUndo} icon={<Undo2 />} label={t('Undo')} onClick={() => round.undo()} />
          <Control count={status.tows} disabled={!status.tows || status.ending !== null} icon={<Truck />} label={t('Tow')} pressed={status.towing} onClick={() => round.toggleTow()} />
          <Control {...(status.unlockPrice === null ? {} : { count: status.unlockPrice })} disabled={status.unlockPrice === null || status.ending !== null} icon={<LockOpen />} label={t('Open space')} onClick={() => round.unlock()} />
          <Control disabled={false} icon={<RotateCcw />} label={t('Restart')} onClick={() => start(level, startCoins)} />
        </div>
      </div>

      {status.ending === 'won' && (
        <EndCard title={t('Everyone’s on the road')}>
          <StarRow stars={status.stars} />
          <p>{status.stars === 3 ? t('No extra spaces and no tow. Full marks!') : t('Win with no extra spaces and no tow for three stars.')}</p>
          <p className="font-bold">{tn('You earned :count coin.|You earned :count coins.', status.coins - startCoins)}</p>
          <EndButton primary onClick={() => start(nextLevel, status.coins)}>{t('Next level')}</EndButton>
          <EndButton onClick={() => start(level, status.coins)}>{t('Play again')}</EndButton>
        </EndCard>
      )}
      {status.ending === 'jammed' && (
        <EndCard title={t('Jammed')}>
          <p>{t('Nobody can board, and no vehicle can move into a space. These rides are needed:')}</p>
          <ul className="flex flex-wrap justify-center gap-2">
            {[...new Set(round.waiting(0).inLoop)].map((rider) => <RideChip key={rider} rider={rider} />)}
          </ul>
          {status.unlockPrice !== null && status.coins >= status.unlockPrice && (
            <EndButton primary onClick={() => round.unlock()}>{t('Open a space for :price', { price: status.unlockPrice })}</EndButton>
          )}
          {status.canUndo && <EndButton onClick={() => round.undo()}>{t('Undo last move')}</EndButton>}
          <EndButton onClick={() => start(level, startCoins)}>{t('Start over')}</EndButton>
        </EndCard>
      )}
    </PortraitGameShell>
  )
}

interface ControlProps {
  count?: number
  disabled: boolean
  icon: ReactElement
  label: string
  onClick: () => void
  pressed?: boolean
}

function Control({ count, disabled, icon, label, onClick, pressed }: ControlProps): ReactElement {
  return (
    <button
      aria-label={count === undefined ? label : t(':label, :count', { label, count })}
      aria-pressed={pressed}
      className="flex min-h-14 min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl bg-white px-1 py-1.5 text-xs leading-tight font-bold text-slate-900 shadow-md shadow-slate-950/25 active:translate-y-px disabled:bg-white/45 disabled:shadow-none aria-pressed:bg-amber-300 [&_svg]:size-5"
      disabled={disabled}
      type="button"
      onClick={onClick}
    >
      <span aria-hidden="true" className="flex items-center gap-1 text-sm tabular-nums">
        {icon}
        {count !== undefined && formatNumber(count)}
      </span>
      <span aria-hidden="true" className="text-center">{label}</span>
    </button>
  )
}

function EndCard({ children, title }: { children: ReactNode, title: string }): ReactElement {
  return (
    <div className="absolute inset-0 z-10 grid place-items-center overflow-y-auto bg-slate-950/45 p-4">
      <OverlayDialog aria-labelledby="parking-pickup-end" className="flex w-full max-w-sm flex-col items-center gap-3 rounded-2xl bg-white p-5 text-center text-slate-900 shadow-2xl">
        <h2 className="text-2xl font-bold" id="parking-pickup-end">{title}</h2>
        {children}
      </OverlayDialog>
    </div>
  )
}

function EndButton({ children, onClick, primary = false }: { children: ReactNode, onClick: () => void, primary?: boolean }): ReactElement {
  return (
    <button className={cn('min-h-12 w-full rounded-xl px-4 font-bold', primary ? 'bg-[#1557c8] text-white' : 'bg-slate-200 text-slate-900')} type="button" onClick={onClick}>
      {children}
    </button>
  )
}

/** A ride as color, shape and word together. */
function RideChip({ rider }: { rider: Rider }): ReactElement {
  const color = COLORS.find((name) => name === rider)
  return (
    <li className="flex items-center gap-1.5 rounded-full bg-slate-100 py-1 pr-3 pl-1 font-bold">
      <svg aria-hidden="true" className="size-7 rounded-full" style={{ background: `#${PAINT[rider].toString(16).padStart(6, '0')}` }} viewBox="-2 -2 4 4">
        {color
          // The scene draws these with their right side toward the top of the screen.
          ? <polygon fill="#fff" points={MARKS[color].map(([x, y]) => `${-y},${-x}`).join(' ')} />
          : <path d="M-1.1 .8h2.2l.3-1.6-.8.6L0-1-.6-.2l-.8-.6z" fill="#ffcb2e" />}
      </svg>
      {t(RIDER_NAMES[rider])}
    </li>
  )
}
