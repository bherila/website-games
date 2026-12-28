import './parking-pickup.css'

import { Coins, LayoutGrid, LockOpen, RotateCcw, Shapes, Truck, Undo2 } from 'lucide-react'
import { type ReactElement, type ReactNode, useEffect, useEffectEvent, useState, useSyncExternalStore } from 'react'

import { formatNumber, t, tn } from '@/i18n/translate'
import { cn } from '@/lib/utils'

import { createMuteStorage } from '../_shared/audio/muteStorage'
import { SoundToggle } from '../_shared/audio/SoundToggle'
import type { SynthSfx } from '../_shared/audio/synthSfx'
import { DailyChallenge, recordDaily } from '../_shared/DailyChallenge'
import { LevelSelectGrid } from '../_shared/LevelSelectGrid'
import { OverlayDialog } from '../_shared/OverlayDialog'
import { StarRow } from '../_shared/StarRow'
import { PortraitGameShell } from '../PortraitGameShell'
import { COLORS, type Rider } from './engine/types'
import { LEVELS } from './levels'
import { NOTICES, noticeValues, RIDER_NAMES } from './names'
import { ParkingScene } from './ParkingScene'
import { Round } from './play/round'
import { type Campaign, loadCampaign, loadLevel, recordWin, saveLevel, saveWin } from './progress'
import { MARKS, PAINT } from './scene/models'
import { createParkingSfx, parkingMute, type ParkingSound, soundFor } from './sound'

const CHIP = 'rounded-lg bg-slate-950/80 px-2.5 py-1.5 text-sm font-bold tabular-nums text-white'

const prefersCalm = (): boolean => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

/** A device setting, kept the same way as the mute setting. */
const shapesSetting = createMuteStorage('bwh.parking-pickup.shapes.v1')
const LEVEL_IDS = LEVELS.map((_, index) => index + 1)

interface Play { level: number, round: Round }

const begin = (level: number, coins: number): Play => ({ level, round: new Round(LEVELS[level - 1]!, coins, prefersCalm()) })

/** The level that was left unfinished, if it is `level` or no level is asked for. */
function pickUp({ unlockedLevel }: Campaign, level?: number): Play | null {
  const saved = loadLevel()
  if (!saved || saved.level > unlockedLevel || (level !== undefined && saved.level !== level)) return null
  const round = Round.resume(LEVELS[saved.level - 1]!, saved, prefersCalm())
  return round && { level: saved.level, round }
}

export function ParkingPickupGame(): ReactElement {
  const [campaign, setCampaign] = useState(loadCampaign)
  const [play, setPlay] = useState(() => pickUp(campaign))
  const [muted, setMuted] = useState(parkingMute.load)
  const [sfx] = useState(() => createParkingSfx(muted))
  useEffect(() => () => sfx.dispose(), [sfx])

  const save = ({ level, round }: Play): void => saveLevel({ level, ...round.save() })
  const choose = (level: number): void => {
    sfx.unlock()
    setPlay(pickUp(campaign, level) ?? begin(level, campaign.coins))
  }
  const start = (level: number): void => {
    const next = begin(level, campaign.coins)
    // Saved at once, so reloading does not bring back the attempt that was just given up.
    save(next)
    setPlay(next)
  }
  const keep = (played: Play): void => {
    const { level, round } = played
    if (!round.isWon) {
      save(played)
      return
    }
    const next = recordWin(campaign, level, round.status.stars, round.state.coins - round.startCoins)
    saveWin(next)
    recordDaily('parking-pickup', level, round.status.stars, campaign.unlockedLevel)
    setCampaign(next)
  }

  return (
    <PortraitGameShell
      className={cn(
        'parking-pickup fixed inset-x-0 top-0 pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)]',
        play ? 'bg-[#747b8c] text-white' : 'bg-slate-100 dark:bg-slate-950',
      )}
      contentClassName="relative"
    >
      {play
        ? (
            <LevelPlay
              play={play}
              sfx={sfx}
              sound={(
                <SoundToggle
                  className="pointer-events-auto -my-1 rounded-lg bg-slate-950/80"
                  iconClassName="size-5"
                  muted={muted}
                  onMutedChange={(next) => {
                    setMuted(next)
                    parkingMute.save(next)
                    sfx.setMuted(next)
                  }}
                />
              )}
              onChange={keep}
              onLeave={() => setPlay(null)}
              onStart={start}
            />
          )
        : (
            <LevelSelectGrid
              challenge={(
                <DailyChallenge
                  best={(level) => tn(':count star|:count stars', campaign.stars[level] ?? 0)}
                  game="parking-pickup"
                  objective={() => t('Three stars with no extra spaces and no tow.')}
                  unlocked={campaign.unlockedLevel}
                  onPlay={choose}
                />
              )}
              emoji="🚕"
              exitHref="/"
              footer={tn(':count coin|:count coins', campaign.coins)}
              levelIds={LEVEL_IDS}
              progress={campaign}
              title={t('Parking Pickup')}
              onSelectLevel={choose}
            />
          )}
    </PortraitGameShell>
  )
}

interface LevelPlayProps {
  play: Play
  sfx: SynthSfx<ParkingSound>
  sound: ReactElement
  /** Hears about every move, and once about a win. */
  onChange: (play: Play) => void
  onLeave: () => void
  onStart: (level: number) => void
}

function LevelPlay({ onChange, onLeave, onStart, play, sfx, sound }: LevelPlayProps): ReactElement {
  const { level, round } = play
  const [marks, setMarks] = useState(shapesSetting.load)
  const status = useSyncExternalStore(round.watch, () => round.status)

  const changed = useEffectEvent(() => onChange(play))
  // A round starts at 0 moves, also when it was picked up from a save.
  useEffect(() => { if (status.moves > 0) changed() }, [round, status.moves])

  useEffect(() => round.listen((event) => sfx.play(...soundFor(round, event))), [round, sfx])
  // Phones only allow sound once a finger lifts, and a level can open without a tap.
  useEffect(() => {
    const unlock = (): void => sfx.unlock()
    window.addEventListener('pointerup', unlock)
    window.addEventListener('keydown', unlock)
    return () => {
      window.removeEventListener('pointerup', unlock)
      window.removeEventListener('keydown', unlock)
    }
  }, [sfx])

  const isLast = level === LEVELS.length
  /** Below zero when opening spaces cost more than the level paid. */
  const earned = status.coins - round.startCoins

  return (
    <>
      <h1 className="sr-only">{t('Parking Pickup')}</h1>
      {/* The scene shows the level on the station sign. */}
      <h2 className="sr-only">{t('Level :level', { level })}</h2>
      <div className="min-h-0 flex-1">
        <ParkingScene marks={marks} round={round} sign={t('Level :level', { level })} />
      </div>

      <div className="pointer-events-none absolute inset-x-2 top-2 flex items-start gap-1.5">
        <button
          aria-label={t('Level select')}
          className="pointer-events-auto -my-1 grid size-11 shrink-0 place-items-center rounded-lg bg-slate-950/80"
          type="button"
          onClick={onLeave}
        >
          <LayoutGrid aria-hidden="true" className="size-5" />
        </button>
        <span className={CHIP}>{t(':count to go', { count: status.left })}</span>
        <span className={cn(CHIP, 'ml-auto flex items-center gap-1 text-amber-300')}>
          <Coins aria-hidden="true" className="size-4" />
          <span aria-hidden="true">{formatNumber(status.coins)}</span>
          <span className="sr-only">{tn(':count coin|:count coins', status.coins)}</span>
        </span>
        <button
          aria-label={t('Show shapes with the colors')}
          aria-pressed={marks}
          className={cn('pointer-events-auto -my-1 grid size-11 shrink-0 place-items-center rounded-lg bg-slate-950/80', marks && 'bg-white text-slate-950')}
          type="button"
          onClick={() => {
            setMarks(!marks)
            shapesSetting.save(!marks)
          }}
        >
          <Shapes aria-hidden="true" className="size-5" />
        </button>
        {sound}
      </div>

      <div className="pointer-events-none absolute inset-x-2 bottom-2 flex flex-col items-center gap-2">
        <p className="min-h-6 rounded-lg px-2 text-center text-sm leading-6 font-bold text-balance text-white [text-shadow:0_1px_3px_#0009]" role="status">
          {status.notice && t(NOTICES[status.notice], noticeValues(status.unlockPrice))}
        </p>
        <div aria-label={t('Game controls')} className="pointer-events-auto grid w-full max-w-md grid-cols-4 gap-1.5" role="toolbar">
          <Control count={status.undos} disabled={!status.canUndo} icon={<Undo2 />} label={t('Undo')} onClick={() => round.undo()} />
          <Control count={status.tows} disabled={!status.tows || status.ending !== null} icon={<Truck />} label={t('Tow')} pressed={status.towing} onClick={() => round.toggleTow()} />
          <Control {...(status.unlockPrice === null ? {} : { count: status.unlockPrice })} disabled={status.unlockPrice === null || status.ending !== null} icon={<LockOpen />} label={t('Open space')} onClick={() => round.unlock()} />
          <Control disabled={false} icon={<RotateCcw />} label={t('Restart')} onClick={() => onStart(level)} />
        </div>
      </div>

      {status.ending === 'won' && (
        <EndCard title={t('Everyone’s on the road')}>
          <StarRow stars={status.stars} />
          <p>{status.stars === 3 ? t('No extra spaces and no tow. Full marks!') : t('Win with no extra spaces and no tow for three stars.')}</p>
          <p className="font-bold">
            {earned > 0 ? tn('You earned :count coin.|You earned :count coins.', earned) : tn('You have :count coin.|You have :count coins.', status.coins)}
          </p>
          {isLast
            ? <p>{t('That was the last level!')}</p>
            : <EndButton primary onClick={() => onStart(level + 1)}>{t('Next level')}</EndButton>}
          <EndButton onClick={() => onStart(level)}>{t('Play again')}</EndButton>
          <EndButton primary={isLast} onClick={onLeave}>{t('Level select')}</EndButton>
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
          <EndButton onClick={() => onStart(level)}>{t('Start over')}</EndButton>
          <EndButton onClick={onLeave}>{t('Level select')}</EndButton>
        </EndCard>
      )}
    </>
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
