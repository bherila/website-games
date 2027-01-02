import './parking-pickup.css'

import { Coins, LayoutGrid, LockOpen, RotateCcw, Shapes, Truck, Undo2 } from 'lucide-react'
import { type ReactElement, type ReactNode, useEffect, useEffectEvent, useState, useSyncExternalStore } from 'react'

import { formatNumber, t, tn } from '@/i18n/translate'
import { cn } from '@/lib/utils'

import { createMuteStorage } from '../_shared/audio/muteStorage'
import { SoundToggle } from '../_shared/audio/SoundToggle'
import type { SynthSfx } from '../_shared/audio/synthSfx'
import { DailyChallenge, recordDaily, retryChallenges } from '../_shared/DailyChallenge'
import { FullscreenIconButton } from '../_shared/FullscreenButton'
import { learning } from '../_shared/learning'
import { LevelSelectGrid } from '../_shared/LevelSelectGrid'
import { OverlayDialog } from '../_shared/OverlayDialog'
import { StarRow } from '../_shared/StarRow'
import { PortraitGameShell } from '../PortraitGameShell'
import { isBroken, repairOf } from './engine/rules'
import { COLORS, REPAIR_MOVES, type Rider, VEHICLES } from './engine/types'
import { LESSONS, LEVELS, WAVE_SIZE } from './levels'
import { NOTICES, noticeValues, RIDER_NAMES } from './names'
import { ParkingScene } from './ParkingScene'
import { Round } from './play/round'
import { type Campaign, loadCampaign, loadLevel, recordWin, saveCampaign, type SavedLevel, saveLevel, saveWin } from './progress'
import { MARKS, PAINT } from './scene/models'
import { createParkingSfx, parkingMute, type ParkingSound, soundFor } from './sound'
import type { ParkingPickupVisualTestOptions } from './visualTestMode'

const prefersCalm = (): boolean => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

/** A device setting, kept the same way as the mute setting. */
const shapesSetting = createMuteStorage('bwh.parking-pickup.shapes.v1')
const LEVEL_IDS = LEVELS.map((_, index) => index + 1)

/** What a boost adds: half of the first extra space. */
const EXTRA_COINS = 50

interface Play { level: number, round: Round }

const begin = (level: number, coins: number): Play => ({ level, round: new Round(LEVELS[level - 1]!, coins, prefersCalm()) })

/** The level that was left unfinished, if it is `level` or no level is asked for. */
function pickUp({ unlockedLevel, coins }: Campaign, saved: SavedLevel | null, level?: number): Play | null {
  if (!saved || saved.coins !== coins || saved.level > unlockedLevel || (level !== undefined && saved.level !== level)) return null
  const round = Round.resume(LEVELS[saved.level - 1]!, saved, prefersCalm())
  return round && !round.isWon ? { level: saved.level, round } : null
}

export function ParkingPickupGame({ visual = null }: { visual?: ParkingPickupVisualTestOptions | null }): ReactElement {
  const [campaign, setCampaign] = useState(loadCampaign)
  const [play, setPlay] = useState(() => {
    if (!visual) return pickUp(campaign, loadLevel())
    const level = Math.min(visual.level ?? 1, LEVELS.length)
    return { level, round: new Round(LEVELS[level - 1]!, 0, visual.reducedMotion || prefersCalm()) }
  })
  const [muted, setMuted] = useState(parkingMute.load)
  const [sfx] = useState(() => createParkingSfx(muted))
  useEffect(() => () => sfx.dispose(), [sfx])

  // The newest move may supersede a failed move, but never a pending win.
  // Keep absolute totals so a retry cannot award the same fare twice.
  const [pending, setPending] = useState<{ level: SavedLevel | null, campaign: Campaign | null } | null>(null)
  const [boostFailed, setBoostFailed] = useState(false)
  const persist = (level: SavedLevel | null, progress = pending?.campaign ?? null): void => {
    const saved = level === null ? saveWin(progress ?? campaign) : progress ? saveCampaign(progress, level) : saveLevel(level)
    if (saved && pending) retryChallenges('parking-pickup')
    setPending(saved ? null : { level, campaign: progress })
  }
  const start = (level: number): void => {
    if (visual) {
      setPlay(begin(level, 0))
      return
    }
    learning.breakThen((boosted) => {
      const next = begin(level, campaign.coins + (boosted ? EXTRA_COINS : 0))
      const initial = { level, ...next.round.save() }
      if (boosted) {
        const richer = { ...campaign, coins: initial.coins }
        if (!saveCampaign(richer, initial)) {
          setBoostFailed(true)
          return false
        }
        retryChallenges('parking-pickup')
        setPending(null)
        setCampaign(richer)
      } else if (play || pending) {
        // A restart must replace the attempt that was just given up.
        persist(initial)
      }
      setBoostFailed(false)
      setPlay(next)
      return true
    }, t(':count extra coins', { count: EXTRA_COINS }))
  }
  const select = (level: number): void => {
    sfx.unlock()
    const unfinished = pickUp(campaign, pending ? pending.level : loadLevel(), level)
    if (unfinished) setPlay(unfinished)
    else start(level)
  }
  const keep = (played: Play): void => {
    if (visual) return
    const { level, round } = played
    if (!round.isWon) {
      persist({ level, ...round.save() })
      return
    }
    const next = recordWin(campaign, level, round.status.stars, round.state.coins - round.startCoins)
    persist(null, next)
    recordDaily('parking-pickup', level, round.status.stars, campaign.unlockedLevel)
    setCampaign(next)
  }

  return (
    <PortraitGameShell
      className={cn(
        'parking-pickup fixed inset-x-0 top-0 pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)]',
        play ? 'bg-[#747b8c] text-white' : 'bg-slate-100 dark:bg-slate-950',
      )}
      contentClassName="relative [@media(max-height:500px)]:max-w-none!"
    >
      {boostFailed && <SaveAlert text={t('Could not save the boost. No coins added.')} action={t('Dismiss')} onClick={() => setBoostFailed(false)} />}
      {pending && <SaveAlert text={t('Progress not saved. Free up storage and retry before leaving.')} action={t('Retry save')} onClick={() => persist(pending.level)} />}
      <div className="relative min-h-0 flex-1">
        {play
          ? (
              <LevelPlay
                play={play}
                visual={visual}
                sfx={sfx}
                sound={(
                  <SoundToggle
                    iconClassName="size-5"
                    muted={muted}
                    onMutedChange={(next) => {
                      setMuted(next)
                      if (!visual) parkingMute.save(next)
                      sfx.setMuted(next)
                    }}
                  />
                )}
                onChange={keep}
                onLeave={() => visual ? window.location.assign('/parking-pickup') : setPlay(null)}
                onStart={start}
              />
            )
          : (
              <LevelSelectGrid
                weekly={{ game: 'parking-pickup', stars: campaign.stars }}
                challenge={(
                  <div className="flex max-w-72 flex-col items-center gap-3">
                    {Object.keys(campaign.stars).length === 0 && (
                      <p className="text-center text-sm text-slate-700 dark:text-slate-200">{t(':count levels! Everyone starts at level 1 in this campaign.', { count: LEVELS.length })}</p>
                    )}
                    <DailyChallenge
                      game="parking-pickup"
                      unlocked={campaign.unlockedLevel}
                      objective={() => t('Win with no extra spaces and no tow for three stars.')}
                      best={(level) => `${campaign.stars[level] ?? 0}/3`}
                      onPlay={select}
                    />
                  </div>
                )}
                emoji="🚕"
                exitHref="/"
                footer={tn(':count coin|:count coins', campaign.coins)}
                levelIds={LEVEL_IDS}
                progress={campaign}
                title={t('Parking Pickup')}
                waveSize={WAVE_SIZE}
                onSelectLevel={select}
              />
            )}
      </div>
    </PortraitGameShell>
  )
}

function SaveAlert({ text, action, onClick }: { text: string, action: string, onClick: () => void }): ReactElement {
  return (
    <div className="flex shrink-0 items-center justify-between gap-2 bg-amber-100 px-2 py-1 text-sm font-semibold text-amber-950" role="alert">
      {text}
      <button type="button" className="min-h-11 shrink-0 rounded-lg bg-amber-950 px-3 text-white" onClick={onClick}>{action}</button>
    </div>
  )
}

interface LevelPlayProps {
  play: Play
  visual: ParkingPickupVisualTestOptions | null
  sfx: SynthSfx<ParkingSound>
  sound: ReactElement
  /** Hears about every move, and once about a win. */
  onChange: (play: Play) => void
  onLeave: () => void
  onStart: (level: number) => void
}

function LevelPlay({ onChange, onLeave, onStart, play, sfx, sound, visual }: LevelPlayProps): ReactElement {
  const { level, round } = play
  const [ready, setReady] = useState(false)
  const [marks, setMarks] = useState(() => visual?.colorblind ?? shapesSetting.load())
  const status = useSyncExternalStore(round.watch, () => round.status)

  const changed = useEffectEvent(() => onChange(play))
  // A round starts at 0 moves, also when it was picked up from a save.
  useEffect(() => { if (status.moves > 0) changed() }, [round, status.moves])
  useEffect(() => { if (!visual && status.ending) learning.attemptEnded() }, [round, status.ending, visual])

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

  const locked = !ready || status.ending !== null || round.isWon
  const isLast = level === LEVELS.length
  const isLesson = level <= LESSONS
  /** Below zero when opening spaces cost more than the level paid. */
  const earned = status.coins - round.startCoins

  return (
    <>
      <div
        className="parking-play flex h-full min-h-0 flex-col"
        inert={status.ending !== null && ready}
      >
        <h1 className="sr-only">{t('Parking Pickup')}</h1>
        <header className="flex shrink-0 items-center justify-between gap-0.5 bg-slate-900 px-1 py-1 text-sm font-bold tabular-nums">
          <button aria-label={t('Level select')} className="grid size-11 shrink-0 place-items-center rounded-lg bg-white/10" type="button" onClick={onLeave}>
            <LayoutGrid aria-hidden="true" className="size-5" />
          </button>
          <div className="flex flex-col items-center px-1">
            <h2>{t('Level :level', { level })}</h2>
            <span className="text-xs text-sky-200">{t(':count to go', { count: status.left })}</span>
          </div>
          <span className="flex items-center gap-1 text-amber-300">
            <Coins aria-hidden="true" className="size-4" />
            <span aria-hidden="true">{formatNumber(status.coins)}</span>
            <span className="sr-only">{tn(':count coin|:count coins', status.coins)}</span>
          </span>
          <button
            aria-label={t('Show shapes with the colors')}
            aria-pressed={marks}
            className={cn('grid size-11 shrink-0 place-items-center rounded-lg', marks && 'bg-white text-slate-950')}
            type="button"
            onClick={() => {
              setMarks(!marks)
              if (!visual) shapesSetting.save(!marks)
            }}
          >
            <Shapes aria-hidden="true" className="size-5" />
          </button>
          {sound}
          <FullscreenIconButton />
        </header>
        <div className="min-h-0 flex-1">
          <ParkingScene marks={marks} round={round} sign={t('Level :level', { level })} onReady={setReady} showBlocker={isLesson} showHint={!visual && level === 1} visual={visual} />
        </div>
        <div className="parking-actions flex shrink-0 flex-col items-center gap-1 bg-slate-900 px-2 pt-1 pb-2">
          <p className="flex min-h-9 items-center text-center text-xs leading-4 font-bold text-balance text-white sm:text-sm" role="status">
            {status.notice ? t(NOTICES[status.notice], noticeValues(status.unlockPrice)) : tip(level, round)}
          </p>
          <div aria-label={t('Game controls')} className="grid w-full max-w-md grid-cols-4 gap-1.5" role="toolbar">
            <Control count={status.undos} disabled={locked || !status.canUndo} icon={<Undo2 />} label={t('Undo')} onClick={() => round.undo()} />
            <Control count={status.tows} disabled={locked || !status.tows} icon={<Truck />} label={t('Tow')} pressed={status.towing} onClick={() => round.toggleTow()} />
            <Control {...(status.unlockPrice === null ? {} : { count: status.unlockPrice })} disabled={locked || status.unlockPrice === null} icon={<LockOpen />} label={t('Open space')} onClick={() => round.unlock()} />
            <Control disabled={!ready} icon={<RotateCcw />} label={t('Restart')} onClick={() => onStart(level)} />
          </div>
        </div>
      </div>
      {ready && status.ending === 'won' && (
        <EndCard title={t('Everyone’s on the road')}>
          <StarRow stars={status.stars} />
          <p className="text-slate-900">{status.stars === 3 ? t('No extra spaces and no tow. Full marks!') : t('Win with no extra spaces and no tow for three stars.')}</p>
          <p className="font-bold text-slate-900">
            {earned > 0 ? tn('You earned :count coin.|You earned :count coins.', earned) : tn('You have :count coin.|You have :count coins.', status.coins)}
          </p>
          {isLast
            ? <p className="text-slate-900">{t('That was the last level!')}</p>
            : <EndButton primary onClick={() => onStart(level + 1)}>{t('Next level')}</EndButton>}
          <EndButton onClick={() => onStart(level)}>{t('Play again')}</EndButton>
          <EndButton primary={isLast} onClick={onLeave}>{t('Level select')}</EndButton>
        </EndCard>
      )}
      {ready && status.ending === 'jammed' && (
        <EndCard title={t('Jammed')}>
          <p className="text-slate-900">
            {isLesson && round.freeSpaces === 0
              ? t('Your spaces are full of vehicles that nobody waiting can board. They need these rides:')
              : t('Nobody can board, and no vehicle can move into a space. These rides are needed:')}
          </p>
          <ul className="flex flex-wrap justify-center gap-2">
            {[...new Set(round.waiting(0).inLoop)].map((rider) => <RideChip key={rider} rider={rider} />)}
          </ul>
          {isLesson && status.canUndo && <p className="text-slate-900">{t('Undo a move or two, and keep a space for one of them.')}</p>}
          {status.unlockPrice !== null && status.coins >= status.unlockPrice && (
            <EndButton primary={!isLesson} onClick={() => round.unlock()}>{t('Open a space for :price', { price: status.unlockPrice })}</EndButton>
          )}
          {status.canUndo && <EndButton primary={isLesson} onClick={() => round.undo()}>{t('Undo last move')}</EndButton>}
          <EndButton onClick={() => onStart(level)}>{t('Start over')}</EndButton>
          <EndButton onClick={onLeave}>{t('Level select')}</EndButton>
        </EndCard>
      )}
    </>
  )
}

function tip(level: number, round: Round): string {
  if (round.state.arrivals === 0) {
    if (level === 22) return t('Keep a space for orange when the line turns green.')
    if (level === 24) return t('Clear a path for the red bus before you fill the curb.')
    if (level === 31) return t('Look past the first two red riders. Orange is next.')
    if (level === 32) return t('Move the taxi to free the violet bus.')
  }
  if (level > 2 && level <= LESSONS && round.freeSpaces === 1) return t('One space left. Check who is next before you fill it.')
  const { vehicles } = round.state
  switch (level) {
    case 1: return round.state.arrivals ? t('A full vehicle leaves and frees its space.') : t('Tap a car with a clear road to pick up riders of its color.')
    case 2: return t('Follow the arrows. Move the car in front first.')
    case 3:
      if (vehicles.some(({ kind, status }) => kind === 'bus' && status === 'parked')) return t('A bus keeps its space until all :count seats fill.', { count: VEHICLES.bus.seats })
      return round.freeSpaces ? t('You have four spaces. Send the colors that board next.') : t('Every space is taken. Fill a vehicle or open a space.')
    case 4: return t('Only the front person can board. The colors take turns, so park both.')
    case 6: return t('More cars wait in the garage. Send the front one to bring out the next.')
    case 7:
      if (vehicles.some(({ kind, status }) => kind === 'limo' && status === 'lot')) return t('The VIP fills a place in the loop. Clear a way for the limo.')
      break
    case 9: return t('Send the limo to pick up the VIP on the red carpet.')
    case 17: return t('A taxi takes whoever has waited longest without a ride.')
    case 25: return t('Clear the road to reveal the color under a tarp.')
    case 33: return t('Chained vehicles leave together. Keep two spaces free.')
  }
  if (vehicles.some((vehicle, id) => isBroken(vehicle) && !repairOf(round.state, id))) return t('Tap a broken-down vehicle to call the repair truck. It keeps a space for :count moves.', { count: REPAIR_MOVES })
  if (vehicles.some(({ breakdown, status }) => breakdown && status === 'lot')) return t('The number counts your moves. Get that vehicle out before it breaks down.')
  if (round.level.boarding === 'strict') return t('Only the person at the front can board.')
  if (round.level.boarding === 'two-lines') return t('The lines take turns joining the loop.')
  return t('Anyone in the loop can board a matching vehicle.')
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
    <li className="flex items-center gap-1.5 rounded-full bg-slate-100 py-1 pr-3 pl-1 font-bold text-slate-900">
      <svg aria-hidden="true" className="size-7 rounded-full" style={{ background: `#${PAINT[rider].toString(16).padStart(6, '0')}` }} viewBox="-2 -2 4 4">
        {color
          // The scene draws these with their right side toward the top of the screen.
          ? <polygon fill={color === 'white' ? '#1b2433' : '#fff'} points={MARKS[color].map(([x, y]) => `${-y},${-x}`).join(' ')} />
          : <path d="M-1.1 .8h2.2l.3-1.6-.8.6L0-1-.6-.2l-.8-.6z" fill="#ffcb2e" />}
      </svg>
      {t(RIDER_NAMES[rider])}
    </li>
  )
}
