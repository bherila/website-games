import { ArrowRight, ArrowUpCircle, Grid3x3, Play, RotateCcw, Star, Trophy, X } from 'lucide-react'
import type { ReactElement, ReactNode } from 'react'

import { tRich } from '@/i18n/rich'
import { t, tn } from '@/i18n/translate'

import { OverlayDialog } from '../../_shared/OverlayDialog'
import { ELEMENT_IDS, ELEMENTS, elementWeakTo, TOWERS } from '../catalog'
import type { ElementId, WaveDef } from '../gameTypes'
import { ElementName } from './ElementName'
import { GameIcon } from './GameIcon'

function Overlay({ children, label, testId }: { children: ReactNode; label: string; testId?: string }): ReactElement {
  return (
    <OverlayDialog data-testid={testId} aria-label={label} aria-modal="true" className="absolute inset-0 z-30 flex items-start justify-center overflow-y-auto overscroll-contain bg-slate-950/75 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur-sm [&>*]:my-auto">
      {children}
    </OverlayDialog>
  )
}

function ActionButton({ children, label, onClick, primary = false }: { children: ReactNode; label: string; onClick: () => void; primary?: boolean }): ReactElement {
  return (
    <button
      className={`flex min-h-12 items-center gap-2 rounded-full px-5 font-black shadow-xl active:scale-95 ${primary ? 'bg-amber-400 text-amber-950' : 'bg-white/10 text-white'}`}
      type="button"
      onClick={onClick}
    >
      {children}
      {label}
    </button>
  )
}

export function TutorialOverlay({ onStart }: { onStart: () => void }): ReactElement {
  const steps: readonly (readonly [ReactElement, string])[] = [
    [<GameIcon className="size-8" key="arrow" name="arrow" />, t('Pick a tower and tap to preview its range. Tap the same tile again to confirm. Your hero runs over and builds it.')],
    [<GameIcon className="size-8" key="wall" name="wall" />, t('Enemies follow the arrows to your keep. Build walls to make their path longer. Block it completely and they will smash their way through.')],
    [<GameIcon className="size-8" key="magnet" name="magnet" />, t('Defeated enemies drop gold coins. Tap near them so your hero collects them before they fade.')],
    [<ArrowUpCircle aria-hidden="true" className="size-8 shrink-0 text-emerald-300" key="upgrade" />, t('Tap a tower to upgrade or sell it. Waves get tougher, so spend your gold well!')],
  ]

  return (
    <Overlay label={t('How to play')}>
      <div className="max-w-sm rounded-3xl border border-white/15 bg-slate-900 p-5 text-white shadow-2xl phone-landscape:max-w-3xl phone-landscape:p-2">
        <h2 className="text-center text-2xl font-black">{t('Defend the keep')}</h2>
        <ul className="mt-3 flex flex-col gap-2.5 text-sm leading-5 text-slate-200 phone-landscape:mt-1 phone-landscape:grid phone-landscape:grid-cols-2 phone-landscape:gap-1 phone-landscape:text-xs phone-landscape:leading-4">
          {steps.map(([icon, text]) => (
            <li className="flex items-start gap-2.5 text-slate-200" key={text}>
              {icon}
              <span>{text}</span>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex justify-center phone-landscape:sticky phone-landscape:bottom-0 phone-landscape:mt-1 phone-landscape:bg-slate-900">
          <ActionButton label={t('Start building')} primary onClick={onStart}><Play aria-hidden="true" className="size-4 fill-current" /></ActionButton>
        </div>
      </div>
    </Overlay>
  )
}

export function PauseOverlay({ onResume, onExit }: { onResume: () => void; onExit: () => void }): ReactElement {
  return (
    <Overlay label={t('Game paused')} testId="pause-overlay">
      <div className="flex flex-col items-center gap-4 text-white">
        <h2 className="text-3xl font-black">{t('Paused')}</h2>
        <div className="flex flex-wrap justify-center gap-3">
          <ActionButton label={t('Resume')} primary onClick={onResume}><Play aria-hidden="true" className="size-4 fill-current" /></ActionButton>
          <ActionButton label={t('Level select')} onClick={onExit}><Grid3x3 aria-hidden="true" className="size-4" /></ActionButton>
        </div>
      </div>
    </Overlay>
  )
}

export function LostOverlay({ wave, onRetry, onExit, children }: { children?: ReactNode; wave: number; onRetry: () => void; onExit: () => void }): ReactElement {
  return (
    <Overlay label={t('Keep lost')}>
      <div className="flex flex-col items-center gap-3 text-white">
        <X aria-hidden="true" className="size-14 text-rose-400" />
        <h2 className="text-3xl font-black">{t('The keep has fallen')}</h2>
        <p className="text-sm font-bold text-slate-300">{t('You held until wave :wave.', { wave })}</p>
        {children}
        <div className="flex flex-wrap justify-center gap-3">
          <ActionButton label={t('Try again')} primary onClick={onRetry}><RotateCcw aria-hidden="true" className="size-4" /></ActionButton>
          <ActionButton label={t('Level select')} onClick={onExit}><Grid3x3 aria-hidden="true" className="size-4" /></ActionButton>
        </div>
      </div>
    </Overlay>
  )
}

interface WonOverlayProps {
  children?: ReactNode
  stars: 1 | 2 | 3
  lives: number
  maxLives: number
  finalLevel: boolean
  onNext: () => void
  onRetry: () => void
  onExit: () => void
}

export function WonOverlay({ children, stars, lives, maxLives, finalLevel, onNext, onRetry, onExit }: WonOverlayProps): ReactElement {
  return (
    <Overlay label={t('Level complete')}>
      <div className="flex flex-col items-center gap-3 text-white">
        <div aria-label={tn(':count star|:count stars', stars)} className="flex gap-2" data-stars={stars} data-testid="won-stars" role="img">
          {([1, 2, 3] as const).map((position) => <Star aria-hidden="true" className={`size-12 ${position <= stars ? 'fill-amber-400 text-amber-400' : 'text-white/20'}`} key={position} />)}
        </div>
        <h2 className="text-3xl font-black">{t('Keep defended!')}</h2>
        <p className="text-sm font-bold text-slate-300">{t(':lives of :total lives left. Keep at least 18 for three stars.', { lives, total: maxLives })}</p>
        {children}
        <div className="flex flex-wrap justify-center gap-3">
          <ActionButton label={t('Replay')} onClick={onRetry}><RotateCcw aria-hidden="true" className="size-4" /></ActionButton>
          {finalLevel
            ? <ActionButton label={t('All levels')} primary onClick={onExit}><Trophy aria-hidden="true" className="size-4" /></ActionButton>
            : <ActionButton label={t('Next level')} primary onClick={onNext}><ArrowRight aria-hidden="true" className="size-4" /></ActionButton>}
        </div>
      </div>
    </Overlay>
  )
}

interface ElementPickOverlayProps {
  roster?: readonly ElementId[] | undefined
  unlocked: readonly ElementId[]
  nextWave: WaveDef | null
  onPick: (element: ElementId) => void
}

export function ElementPickOverlay({ unlocked, roster, nextWave, onPick }: ElementPickOverlayProps): ReactElement {
  const counter = nextWave?.element ? elementWeakTo(nextWave.element) : null
  const options = (roster ?? ELEMENT_IDS).filter((element) => !unlocked.includes(element))

  return (
    <Overlay label={t('Choose an element')}>
      <div className="w-full max-w-md rounded-3xl border border-white/15 bg-slate-900 p-4 text-white shadow-2xl">
        <h2 className="text-center text-xl font-black">{t('Choose an element')}</h2>
        <p className="mt-1 text-center text-xs text-slate-300">
          {t('It unlocks a new tower.')}
          {nextWave?.element && <>{' '}{tRich('The next wave is :element.', { element: <ElementName element={nextWave.element} /> })}</>}
        </p>
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {options.map((element) => {
            const def = ELEMENTS[element]
            const tower = TOWERS[def.tower]

            return (
              <button
                className="flex min-h-14 items-start gap-2 rounded-2xl border border-white/10 bg-slate-800 p-2.5 text-left active:scale-[0.98]"
                data-testid={`pick-${element}`}
                key={element}
                type="button"
                onClick={() => onPick(element)}
              >
                <GameIcon className="size-9" name={def.tower} />
                <span className="min-w-0">
                  <span className="block text-sm font-black">
                    {t(tower.name)}
                    {counter === element && <span className="ml-1.5 rounded-full bg-emerald-500 px-1.5 text-[10px] font-black text-emerald-950">{t('beats next wave')}</span>}
                  </span>
                  <span className="block text-xs leading-4 text-slate-300">{t(tower.blurb)}</span>
                  <span className="block text-[11px] font-bold text-emerald-300">{tRich('Strong against :element', { element: <ElementName element={def.strongAgainst} /> })}</span>
                </span>
              </button>
            )
          })}
        </div>
      </div>
    </Overlay>
  )
}
