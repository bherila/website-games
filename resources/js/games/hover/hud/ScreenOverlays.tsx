import type { ReactElement } from 'react'

import { tRich } from '@/i18n/rich'
import { t, tn } from '@/i18n/translate'

import { OverlayDialog } from '../../_shared/OverlayDialog'
import type { GamePhase, HudSnapshot } from '../gameTypes'
import { MAX_LOSSES_PER_MAP } from '../gameTypes'

interface HoverLevelOption {
  index: number
  name: string
  unlocked: boolean
}

interface ScreenOverlaysProps {
  phase: GamePhase
  hud: HudSnapshot | null
  bestScore: number
  touchMode: boolean
  levels: ReadonlyArray<HoverLevelOption>
  onStart: (levelIndex: number) => void
  onResume: () => void
  onLevelSelect: () => void
  onPlayAgain: (levelIndex: number) => void
}

/** With a label it interrupts play as a dialog; the start screen is the page itself. */
function Panel({ children, label }: { children: React.ReactNode, label?: string }): ReactElement {
  const Layer = label ? OverlayDialog : 'div'

  return (
    <Layer aria-label={label} className="pointer-events-auto absolute inset-0 z-20 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm">
      <div className="mx-4 max-w-md rounded-2xl border border-white/15 bg-slate-900/90 px-8 py-7 text-center text-white shadow-2xl">
        {children}
      </div>
    </Layer>
  )
}

const touchControlsHint = (): ReactElement => (
  <div className="mt-4 grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1 text-left text-sm text-white/75">
    <span className="rounded bg-white/10 px-2 py-0.5 text-center text-xs">🕹️</span>
    <span>{t('left stick — drive & strafe')}</span>
    <span className="rounded bg-white/10 px-2 py-0.5 text-center text-xs">{t('drag')}</span>
    <span>{t('anywhere else — rotate & glance')}</span>
    <span className="rounded bg-white/10 px-2 py-0.5 text-center text-xs">{t('JUMP')}</span>
    <span>{t('hop low walls (needs a spring powerup)')}</span>
    <span className="rounded bg-white/10 px-2 py-0.5 text-center text-xs">⏸</span>
    <span>{t('pause')}</span>
  </div>
)

function LevelSelect({
  levels,
  onSelect,
}: {
  levels: ReadonlyArray<HoverLevelOption>
  onSelect: (levelIndex: number) => void
}): ReactElement | null {
  if (levels.length === 0) {
    return null
  }

  return (
    <div className="mt-5 border-t border-white/10 pt-4">
      <div className="text-xs font-bold tracking-[0.3em] text-white/50">{t('LEVEL SELECT')}</div>
      <div className="mt-2 flex flex-wrap justify-center gap-2">
        {levels.map((level) => (
          <button
            key={level.index}
            type="button"
            data-testid={`level-select-${level.index}`}
            disabled={!level.unlocked}
            title={level.unlocked ? t(level.name) : t('Locked')}
            onClick={() => onSelect(level.index)}
            className={`flex w-16 flex-col items-center rounded-lg border border-white/15 bg-white/5 px-2 py-1.5 text-white ${
              level.unlocked ? 'hover:bg-white/15' : 'cursor-not-allowed opacity-40'
            }`}
          >
            <span className="text-sm font-bold">{level.index + 1}</span>
            <span className="mt-0.5 truncate text-[10px] leading-tight text-white/70">
              {level.unlocked ? t(level.name) : '🔒'}
            </span>
          </button>
        ))}
      </div>
      <p className="mt-2 text-[11px] text-white/60">{t('Starting at a later level gives no score advantage.')}</p>
    </div>
  )
}

const controlsHint = (): ReactElement => (
  <div className="mt-4 grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1 text-left text-sm text-white/75">
    <kbd className="rounded bg-white/10 px-2 py-0.5 text-center font-mono text-xs">W/S + A/D</kbd>
    <span>{t('drive forward/back and strafe left/right')}</span>
    <kbd className="rounded bg-white/10 px-2 py-0.5 text-center font-mono text-xs">← ↑ ↓ →</kbd>
    <span>{t('rotate left/right and glance slightly up/down')}</span>
    <kbd className="rounded bg-white/10 px-2 py-0.5 text-center font-mono text-xs">{t('Space')}</kbd>
    <span>{t('jump low walls (needs a spring powerup)')}</span>
    <kbd className="rounded bg-white/10 px-2 py-0.5 text-center font-mono text-xs">{t('Esc')}</kbd>
    <span>{t('pause')}</span>
  </div>
)

/** Full-screen state banners: start, map intro, pause, tallies, game over. */
export function ScreenOverlays({
  phase,
  hud,
  bestScore,
  touchMode,
  levels,
  onStart,
  onResume,
  onLevelSelect,
  onPlayAgain,
}: ScreenOverlaysProps): ReactElement | null {
  if (phase === 'attract') {
    return (
      <Panel>
        <h1 className="text-5xl font-black tracking-[0.3em] text-sky-300">{t('HOVER')}</h1>
        <p className="mt-2 text-sm text-white/70">
          {tRich('Grab every :blueFlag before the drone takes the :redOnes.', {
            blueFlag: <span className="font-bold text-blue-400">{t('blue flag')}</span>,
            redOnes: <span className="font-bold text-red-400">{t('red ones')}</span>,
          })}
        </p>
        {bestScore > 0 ? <p className="mt-2 text-xs text-white/50">{t('Best score: :score', { score: bestScore })}</p> : null}
        {touchMode ? touchControlsHint() : controlsHint()}
        <button
          type="button"
          onClick={() => onStart(0)}
          className="mt-6 w-full rounded-xl bg-sky-700 py-3 text-lg font-bold text-white shadow-lg hover:bg-sky-800"
        >
          {t('Start Engine')}
        </button>
        {touchMode ? null : <p className="mt-3 text-[11px] text-white/60">{t('Best played on desktop with a keyboard.')}</p>}
        <LevelSelect levels={levels} onSelect={onStart} />
      </Panel>
    )
  }

  if (phase === 'mapIntro' && hud) {
    return (
      <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
        <div className="rounded-2xl bg-slate-950/75 px-10 py-6 text-center text-white shadow-2xl backdrop-blur-sm">
          <div className="text-xs font-bold tracking-[0.35em] text-white/50">{t('CYCLE :cycle', { cycle: hud.cycle })}</div>
          <div className="mt-1 text-3xl font-black tracking-wide text-sky-200">{t(hud.mapName)}</div>
          <div className="mt-2 text-sm text-white/70">
            {tn('Collect :count blue flag — beat the drone!|Collect :count blue flags — beat the drone!', hud.blueTotal)}
          </div>
        </div>
      </div>
    )
  }

  if (phase === 'paused') {
    return (
      <Panel label={t('Game paused')}>
        <h2 className="text-2xl font-black tracking-widest text-white">{t('PAUSED')}</h2>
        <button
          type="button"
          onClick={onResume}
          className="mt-5 w-full rounded-xl bg-sky-700 py-2.5 font-bold text-white hover:bg-sky-800"
        >
          {t('Resume')}
        </button>
        <p className="mt-2 text-xs text-white/50">{t('or press Esc')}</p>
        <button type="button" className="mt-4 min-h-11 rounded-xl px-4 text-sm font-bold text-sky-200 hover:bg-white/10" onClick={onLevelSelect}>
          {t('LEVEL SELECT')}
        </button>
      </Panel>
    )
  }

  if (phase === 'mapComplete' && hud) {
    return (
      <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
        <div className="rounded-2xl bg-emerald-950/80 px-10 py-6 text-center text-white shadow-2xl backdrop-blur-sm">
          <div className="text-3xl font-black text-emerald-300">{t('MAP CLEAR!')}</div>
          <div className="mt-2 text-sm text-white/80">
            {t('+:points points · total :total', { points: hud.mapScore, total: hud.score })}
          </div>
          <div className="mt-1 text-xs text-white/50">{t('Next arena incoming…')}</div>
        </div>
      </div>
    )
  }

  if (phase === 'mapLost' && hud) {
    const attemptsLeft = MAX_LOSSES_PER_MAP - hud.lossesOnMap
    return (
      <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
        <div className="rounded-2xl bg-red-950/80 px-10 py-6 text-center text-white shadow-2xl backdrop-blur-sm">
          <div className="text-3xl font-black text-red-300">{t('THE DRONE BEAT YOU!')}</div>
          <div className="mt-2 text-sm text-white/80">
            {attemptsLeft > 0 ? tn('Same map, new flags — :count try left.|Same map, new flags — :count tries left.', attemptsLeft) : t('No tries left…')}
          </div>
        </div>
      </div>
    )
  }

  if (phase === 'gameOver' && hud) {
    return (
      <Panel label={t('Game over')}>
        <h2 className="text-3xl font-black tracking-widest text-red-300">{t('GAME OVER')}</h2>
        <p className="mt-3 text-lg font-bold text-white">{t('Final score: :score', { score: hud.score })}</p>
        <p className="mt-1 text-sm text-white/60">{t('Best: :score', { score: Math.max(bestScore, hud.score) })}</p>
        <button
          type="button"
          onClick={() => onPlayAgain(0)}
          className="mt-6 w-full rounded-xl bg-sky-700 py-3 text-lg font-bold text-white shadow-lg hover:bg-sky-800"
        >
          {t('Play Again')}
        </button>
        <LevelSelect levels={levels} onSelect={onPlayAgain} />
      </Panel>
    )
  }

  return null
}
