import { Accessibility, Crown, HelpCircle, LayoutGrid, Plus, RotateCcw, Shuffle, Users } from 'lucide-react'
import { type Dispatch, type ReactElement, type SetStateAction, useEffect, useState } from 'react'

import { formatNumber, t } from '@/i18n/translate'
import { cn } from '@/lib/utils'

import { createMuteStorage } from '../_shared/audio/muteStorage'
import { SoundToggle } from '../_shared/audio/SoundToggle'
import { FullscreenIconButton } from '../_shared/FullscreenButton'
import {
  BottomControlButton,
  ColorblindToggle,
  GameBottomToolbar,
  type PowerUpConfirmation,
} from '../_shared/GameControlPrimitives'
import { preloadSfx, setMuted } from './audio/audioManager'
import { CAR_COLORS, CAR_PATTERNS, type CarColor, type CarPattern, type GameState, getLevelDifficulty, visibleQueuePassengers } from './gameEngine'

export interface GameStats {
  hasLockedRegularSlot: boolean
  parkedCars: number
}

const powerUpConfirmations = () => ({
  vip: {
    actionLabel: t('Use VIP'),
    description: t('VIP lets you select one visible car and send it to the VIP space, bypassing normal blocking. It is spent when you choose the car.'),
    title: t('Use VIP power-up?'),
  },
  shuffle: {
    actionLabel: t('Use Shuffle'),
    description: t('Shuffle swaps the active car colors into another solvable setup without moving any cars.'),
    title: t('Use Shuffle power-up?'),
  },
  fill: {
    actionLabel: t('Use Fill'),
    description: t('Fill pulls passengers from the queue in FIFO order to fill currently parked cars as much as possible.'),
    title: t('Use Fill power-up?'),
  },
}) satisfies Record<string, PowerUpConfirmation>

export const AUDIO_MUTED_STORAGE_KEY = 'bwh.cars-game.audio.v1'
const mute = createMuteStorage(AUDIO_MUTED_STORAGE_KEY, 'flag')

interface StatsHeaderProps {
  colorblindMode: boolean
  state: GameState
  statsExpanded: boolean
  onBackToMenu: () => void
  onColorblindModeChange: (enabled: boolean) => void
  onStatsExpandedChange: Dispatch<SetStateAction<boolean>>
}

export function StatsHeader({
  colorblindMode,
  statsExpanded,
  state,
  onBackToMenu,
  onColorblindModeChange,
  onStatsExpandedChange,
}: StatsHeaderProps): ReactElement {
  const [audioMuted, setAudioMuted] = useState(mute.load)
  useEffect(() => {
    setMuted(audioMuted)
    mute.save(audioMuted)
  }, [audioMuted])

  return (
    <header className="@container relative z-30 mx-1 mt-1 rounded-xl border border-white/70 bg-white/90 p-1.5 shadow-sm sm:m-0 sm:px-3 dark:border-white/10 dark:bg-slate-900/90">
      <div className="flex items-center gap-1 @lg:gap-2">
        <button
          className="flex min-h-11 min-w-14 flex-col items-center justify-center rounded-lg bg-gradient-to-b from-violet-600 to-indigo-700 px-1.5 py-1 text-white shadow-sm active:scale-95 @lg:min-w-20"
          type="button"
          onClick={onBackToMenu}
        >
          <span className="text-[10px] font-semibold uppercase leading-none">{t('Level')}</span>
          {' '}
          <span className="text-xl font-black leading-none">{state.level}</span>
          <DifficultyBadge level={state.level} />
          <span className="sr-only">{t(', back to level select')}</span>
        </button>
        <div className="flex min-w-0 flex-1 items-center gap-1 pl-1 text-sm @min-[325px]:gap-2 @min-[325px]:text-base @lg:gap-3">
          <div className="@max-[280px]:sr-only">
            <div className="text-[10px] font-bold uppercase text-slate-600 dark:text-slate-300">{t('Score')}</div>
            <div className="font-black leading-none tabular-nums @lg:text-lg">{formatNumber(state.levelScore)}</div>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase text-slate-600 dark:text-slate-300">{t('Queue')}</div>
            <div className="font-black leading-none tabular-nums @lg:text-lg">{formatNumber(state.passengerQueue.length)}</div>
          </div>
        </div>
        <ColorblindToggle
          checked={colorblindMode}
          className="hidden @lg:flex"
          id="cars-colorblind-desktop"
          onCheckedChange={onColorblindModeChange}
        />
        <button
          aria-controls="cars-mobile-stats-panel"
          aria-expanded={statsExpanded}
          aria-label={t('Display options')}
          className="grid size-11 shrink-0 place-items-center rounded-xl bg-slate-100 @max-[325px]:w-9 @lg:hidden dark:bg-white/10"
          type="button"
          onClick={() => onStatsExpandedChange((current) => !current)}
        >
          <Accessibility aria-hidden="true" className="size-5" />
        </button>
        <SoundToggle className="rounded-xl bg-slate-100 @max-[325px]:w-9 @max-[325px]:min-w-9 dark:bg-white/10" muted={audioMuted} onMutedChange={setAudioMuted} />
        <FullscreenIconButton className="rounded-xl bg-slate-100 @max-[325px]:w-9 @max-[325px]:min-w-9 dark:bg-white/10" />
      </div>
      <LoopPassengers colorblindMode={colorblindMode} state={state} />
      <div
        className={cn('absolute inset-x-0 top-full mt-1 rounded-xl bg-white p-1 shadow-md @lg:hidden dark:bg-slate-900', !statsExpanded && 'hidden')}
        data-testid="cars-mobile-stats-panel"
        id="cars-mobile-stats-panel"
      >
        <ColorblindToggle
          checked={colorblindMode}
          id="cars-colorblind-mobile"
          onCheckedChange={onColorblindModeChange}
        />
      </div>
    </header>
  )
}

// Match the cues on the car roofs, including when several hues look alike.
const PATTERN_SYMBOLS: Record<CarPattern, string> = {
  dot: '∷',
  stripe: '≡',
  triangle: '△',
  star: '☆',
  diamond: '◇',
  chevron: '≫',
  ring: '◎',
  crosshatch: '#',
  plus: '+',
}

const COLOR_ORDER = Object.keys(CAR_COLORS) as CarColor[]

function LoopPassengers({ colorblindMode, state }: Pick<StatsHeaderProps, 'colorblindMode' | 'state'>): ReactElement {
  const counts = new Map<CarColor, number>()
  for (const { color } of visibleQueuePassengers(state)) {
    counts.set(color, (counts.get(color) ?? 0) + 1)
  }

  // Keep the row at a fixed height so boarding never resizes the canvas.
  return (
    <ul aria-label={t('Passengers in the loop')} className="mt-1.5 flex h-6 items-center justify-center gap-0.5 @lg:gap-1">
      {COLOR_ORDER.filter((color) => counts.has(color)).map((color) => (
        <li
          className="flex min-w-0 items-center justify-center gap-0.5 rounded-lg bg-slate-100 px-1 py-0.5 text-xs font-extrabold tabular-nums @lg:gap-1 @lg:px-2 @lg:text-sm dark:bg-white/10"
          key={color}
          title={t(CAR_COLORS[color].label)}
        >
          <span
            aria-hidden="true"
            className={cn(
              'grid size-4 shrink-0 place-items-center rounded-full border border-black/20 text-sm leading-none shadow-inner',
              colorblindMode && 'rounded bg-white text-slate-950',
              colorblindMode && CAR_PATTERNS[color] === 'chevron' && 'rotate-90',
            )}
            style={colorblindMode ? { borderColor: CAR_COLORS[color].hex } : { backgroundColor: CAR_COLORS[color].hex }}
          >
            {colorblindMode && PATTERN_SYMBOLS[CAR_PATTERNS[color]]}
          </span>
          <span className="sr-only">{t(CAR_COLORS[color].label)} </span>
          {formatNumber(counts.get(color) ?? 0)}
        </li>
      ))}
    </ul>
  )
}

interface BottomControlsProps {
  gameplayPaused?: boolean
  stats: GameStats
  state: GameState
  vipSelectionActive: boolean
  onBackToMenu: () => void
  onFill: () => void
  onOpenSlot: () => void
  onReset: () => void
  onShuffle: () => void
  onTutorialOpen: () => void
  onVipSelectionActiveChange: Dispatch<SetStateAction<boolean>>
}

export function BottomControls({
  gameplayPaused = false,
  stats,
  state,
  vipSelectionActive,
  onBackToMenu,
  onFill,
  onOpenSlot,
  onReset,
  onShuffle,
  onTutorialOpen,
  onVipSelectionActiveChange,
}: BottomControlsProps): ReactElement {
  const levelEnded = Boolean(state.completedLevel || state.failedLevel)
  useEffect(() => {
    void preloadSfx()
  }, [])

  const confirmations = powerUpConfirmations()

  return (
    <GameBottomToolbar>
        <BottomControlButton
          accentClassName="bg-gradient-to-b from-amber-300 to-amber-500 text-amber-950 hover:from-amber-300 hover:to-amber-500"
          active={vipSelectionActive}
          confirmation={vipSelectionActive ? undefined : confirmations.vip}
          count={state.powerUps.vip}
          disabled={gameplayPaused || state.powerUps.vip < 1 || levelEnded}
          icon={<Crown />}
          label="VIP"
          onClick={() => onVipSelectionActiveChange((current) => !current)}
        />
        <BottomControlButton
          accentClassName="bg-gradient-to-b from-violet-400 to-violet-600 text-white hover:from-violet-400 hover:to-violet-600"
          confirmation={confirmations.shuffle}
          count={state.powerUps.shuffle}
          disabled={gameplayPaused || state.powerUps.shuffle < 1 || levelEnded}
          icon={<Shuffle />}
          label={t('Shuffle')}
          onClick={onShuffle}
        />
        <BottomControlButton
          accentClassName="bg-gradient-to-b from-sky-600 to-sky-700 text-white hover:from-sky-600 hover:to-sky-700"
          confirmation={confirmations.fill}
          count={state.powerUps.fill}
          disabled={gameplayPaused || state.powerUps.fill < 1 || stats.parkedCars < 1 || levelEnded}
          icon={<Users />}
          label={t('Fill')}
          onClick={onFill}
        />
        <span className="mx-0.5 h-9 w-px shrink-0 bg-slate-300/70 dark:bg-white/10" />
        <BottomControlButton
          disabled={gameplayPaused || !stats.hasLockedRegularSlot || levelEnded}
          icon={<Plus />}
          label={t('Open Spot')}
          variant="outline"
          onClick={onOpenSlot}
        />
        <BottomControlButton
          disabled={gameplayPaused}
          icon={<RotateCcw />}
          label={t('Reset')}
          variant="ghost"
          onClick={onReset}
        />
        <BottomControlButton
          disabled={false}
          icon={<LayoutGrid />}
          label={t('Level select')}
          variant="ghost"
          onClick={onBackToMenu}
        />
        <BottomControlButton
          disabled={false}
          icon={<HelpCircle />}
          label={t('Tutorial')}
          variant="ghost"
          onClick={onTutorialOpen}
        />
    </GameBottomToolbar>
  )
}

function DifficultyBadge({ level }: { level: number }): ReactElement | null {
  const difficulty = getLevelDifficulty(level)
  if (difficulty.kind === 'regular') {
    return null
  }

  return (
    <span
      className={cn(
        'mt-1 rounded bg-red-600 px-1.5 py-0.5 font-black uppercase leading-none tracking-normal text-white shadow-sm shadow-red-950/25 dark:bg-red-500 dark:text-white',
        'text-[8px] @lg:text-[9px]',
        difficulty.kind === 'super-hard' && 'bg-red-700 dark:bg-red-600',
      )}
    >
      {t(difficulty.label)}
    </span>
  )
}

