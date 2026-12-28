import './plate-escape.css'

import { ArrowLeft, Check, ChevronLeft, ChevronRight, CircleHelp, House, LockKeyhole, Pause, Play, RotateCcw, RotateCw, Undo2 } from 'lucide-react'
import { type ComponentProps, type CSSProperties, type ReactElement, useCallback, useEffect, useRef, useState } from 'react'

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { tRich } from '@/i18n/rich'
import { msg, t } from '@/i18n/translate'

import { createMuteStorage } from '../_shared/audio/muteStorage'
import { SoundToggle } from '../_shared/audio/SoundToggle'
import { readRun, useDeviceRun } from '../_shared/deviceRun'
import { FullscreenIconButton } from '../_shared/FullscreenButton'
import { learning } from '../_shared/learning'
import { LevelSelectGrid } from '../_shared/LevelSelectGrid'
import { StarRow } from '../_shared/StarRow'
import { PortraitGameShell } from '../PortraitGameShell'
import { CollectionTrays, ScrewHead } from './CollectionTrays'
import { type Action, restorePlates } from './deviceRun'
import { createPuzzle, dialLock, freedPlates, hasWon, panelState, type PuzzleState, rackOpen, removeScrew, screwLock, showing, spareCapacity, turnDial } from './engine'
import { loadProgress, recordWin, saveProgress } from './gameProgress'
import { labLevelFromSearch } from './labLevels'
import { COLORS, getLevel, LEVELS, type PuzzleLevel, type ScrewColor } from './level'
import { PlateEscapeScene, type PlateEvent, type ScrewTarget, type ViewCommand } from './PlateEscapeScene'
import { createPlateSfx, plateMute, type PlateSound } from './sfx'

interface FlyingScrew { color: ScrewColor, x: number, y: number, dx: number, dy: number }

/** The Motion setting, kept like the sound setting: true when the player has stopped turning parts. */
const motionStill = createMuteStorage('bwh.plate-escape.still.v1')

export function PlateEscapeGame(): ReactElement {
  // A lab board opens straight from its link and is never listed or saved.
  const [progress, setProgress] = useState(loadProgress)
  const [lab] = useState(() => labLevelFromSearch(window.location.search))
  const [resume, setResume] = useState(() => lab ? null : readRun('plate-escape', (data) => restorePlates(data, progress.unlockedLevel)))
  const [levelId, setLevelId] = useState<number | null>(lab ?? resume?.id ?? null)
  useDeviceRun('plate-escape', levelId !== null, () => undefined, lab === null)
  const [muted, setMuted] = useState(plateMute.load)
  // The engine only opens an AudioContext on the first gesture, so creating it here is free.
  const [sfx] = useState(() => createPlateSfx(muted))
  useEffect(() => () => sfx.dispose(), [sfx])
  useEffect(() => {
    sfx.setMuted(muted)
    plateMute.save(muted)
  }, [sfx, muted])
  const openLevel = (id: number): void => learning.breakThen(() => setLevelId(id))
  const recordClear = (id: number): void => {
    if (!LEVELS.some((level) => level.id === id)) return
    const next = recordWin(progress, id, 3)
    saveProgress(next)
    setProgress(next)
  }
  if (levelId === null) {
    return (
      <PortraitGameShell className="bg-[#e9edf0] text-slate-800 dark:bg-[#121a21] dark:text-slate-100" contentClassName="plate-escape">
        <LevelSelectGrid emoji="🔩" title={t('Plate Escape')} levelIds={LEVELS.map((level) => level.id)} progress={progress} exitHref="/" footer={t('Turn the house. Match three. Free every plate.')} onSelectLevel={openLevel} />
      </PortraitGameShell>
    )
  }
  return <LevelSession resume={resume?.id === levelId ? resume : null} key={levelId} level={getLevel(levelId)} cleared={(progress.stars[levelId] ?? 0) > 0} onSelect={openLevel} onLevels={() => { setResume(null); setLevelId(null) }} onWin={recordClear} play={sfx.play} unlockSound={sfx.unlock} muted={muted} onMutedChange={setMuted} />
}

/** A plate's or screw's name in the middle of a sentence. */
function inSentence(name: string): string {
  return t(name).toLowerCase()
}

interface LevelSessionProps {
  resume: ReturnType<typeof restorePlates>
  level: PuzzleLevel
  cleared: boolean
  onSelect: (id: number) => void
  onLevels: () => void
  onWin: (id: number) => void
  play: (sound: PlateSound) => void
  unlockSound: () => void
  muted: boolean
  onMutedChange: (muted: boolean) => void
}

function LevelSession({ resume, level, cleared, onSelect, onLevels, onWin, play, unlockSound, muted, onMutedChange }: LevelSessionProps): ReactElement {
  const { plates: PLATES, screws: SCREWS } = level
  const DIALS = PLATES.filter((plate) => plate.dial)
  const [still, setStill] = useState(motionStill.load)
  // Under reduced motion nothing turns, so there is nothing to pause.
  const [reduceMotion] = useState(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false)
  useEffect(() => motionStill.save(still), [still])
  const [puzzle, setPuzzle] = useState(() => resume?.puzzle ?? createPuzzle(level.id))
  const [history, setHistory] = useState<PuzzleState[]>(resume?.history ?? [])
  const movesRef = useRef<Action[]>(resume?.moves.slice() ?? [])
  useDeviceRun('plate-escape', !hasWon(puzzle), () => movesRef.current.length ? { id: level.id, moves: movesRef.current } : null, LEVELS.includes(level))
  const [targets, setTargets] = useState<ScrewTarget[]>([])
  const [view, setView] = useState<ViewCommand>({ action: 'reset', sequence: 0 })
  const [sceneKey, setSceneKey] = useState(0)
  const [busy, setBusy] = useState(false)
  const [finished, setFinished] = useState(false)
  const graphicsReadyRef = useRef(false)
  const [graphicsReady, setGraphicsReady] = useState(false)
  const [error, setError] = useState('')
  const [help, setHelp] = useState(!resume && Boolean(level.introduction) && !cleared)
  const [message, setMessage] = useState(() => t('Drag to turn the assembly. Tap an exposed screw to collect it.'))
  const [fly, setFly] = useState<FlyingScrew | null>(null)
  const [hint, setHint] = useState<{ text: string, screw: string, sequence: number } | null>(null)
  const moveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const hintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const won = hasWon(puzzle)
  const lost = puzzle.overflow !== null
  // Spare capacity is derived from the board: the staging rack's slot counts only once it is free.
  const capacity = spareCapacity(puzzle)
  const rackShut = level.rack !== undefined && !rackOpen(puzzle)
  const storageFull = puzzle.spare.length === capacity
  // Browsers only start audio from a gesture; any press in the level unlocks it.
  useEffect(() => {
    window.addEventListener('pointerdown', unlockSound, { capture: true })
    window.addEventListener('keydown', unlockSound, { capture: true })
    return () => {
      window.removeEventListener('pointerdown', unlockSound, { capture: true })
      window.removeEventListener('keydown', unlockSound, { capture: true })
    }
  }, [unlockSound])
  useEffect(() => () => {
    if (moveTimerRef.current) clearTimeout(moveTimerRef.current)
    if (hintTimerRef.current) clearTimeout(hintTimerRef.current)
  }, [])
  useEffect(() => {
    if (!won) return
    const timer = setTimeout(() => setFinished(true), 1500)
    return () => clearTimeout(timer)
  }, [won])

  const orbit = (action: ViewCommand['action']): void => {
    setView((current) => ({ action, sequence: current.sequence + 1 }))
  }
  /** A refused tap is explained on screen as well as to assistive technology. */
  const explain = (text: string, screw: string): void => {
    play('blocked')
    show(text, screw)
  }
  /** A short visible hint above the controls, repeated for assistive technology. */
  const show = (text: string, screw: string, before = ''): void => {
    if (hintTimerRef.current) clearTimeout(hintTimerRef.current)
    setMessage(before ? `${before} ${text}` : text)
    setHint((current) => ({ text, screw, sequence: (current?.sequence ?? 0) + 1 }))
    hintTimerRef.current = setTimeout(() => setHint(null), 3200)
  }
  const lockedReason = (id: string): string => {
    const screw = SCREWS.find((candidate) => candidate.id === id)!
    const lock = screwLock(puzzle, screw)
    const plate = (plateId: string): string => t(PLATES.find((candidate) => candidate.id === plateId)!.name)
    if (lock?.kind === 'bearing') {
      const load = PLATES.find((candidate) => candidate.id === lock.plate)!
      return t(load.finish === 'roof' ? msg(':support is holding up the :load. Free the roof first.') : msg(':support is holding up the :load. Free the :load first.'), {
        support: plate(lock.support ?? screw.plate),
        load: inSentence(load.name),
      })
    }
    if (lock?.kind === 'cover' && panelState(puzzle, lock.plate) === 'open') {
      const cover = PLATES.find((candidate) => candidate.id === lock.plate)!
      return t(cover.rail ? msg('The :cover is resting over that screw. It comes away with the :host.') : msg('The :cover is hanging over that screw. It comes away with the :host.'), {
        cover: inSentence(cover.name),
        host: plate(cover.host!).toLowerCase(),
      })
    }
    if (lock?.kind === 'dial') return t('Turn the :dial until its window is over that screw.', { dial: plate(lock.plate).toLowerCase() })
    const driver = lock?.kind === 'cover' ? PLATES.find((candidate) => candidate.id === lock.plate)!.drivenBy : undefined
    if (driver) return t('The :cover is shut over that screw. Free the :driver and its cord will open it.', { cover: plate(lock!.plate).toLowerCase(), driver: plate(driver).toLowerCase() })
    if (lock?.kind === 'cover') return t('The :cover covers that screw. Release it first.', { cover: plate(lock.plate).toLowerCase() })
    return t('No room for that screw. Collect a matching color or undo.')
  }
  const restart = (): void => learning.breakThen(() => {
    if (moveTimerRef.current) clearTimeout(moveTimerRef.current)
    movesRef.current = []
    setPuzzle(createPuzzle(level.id))
    setHistory([])
    setTargets([])
    setBusy(false)
    setFinished(false)
    setFly(null)
    setHint(null)
    graphicsReadyRef.current = false
    setGraphicsReady(false)
    setError('')
    setMessage(t('Fresh start. Drag to turn; tap a screw to unscrew it.'))
    setSceneKey((current) => current + 1)
  })
  const unscrew = (id: string, button: HTMLButtonElement): void => {
    if (!graphicsReadyRef.current || busy || won || lost || error) return
    const next = removeScrew(puzzle, id)
    if (next === puzzle) {
      explain(lockedReason(id), id)
      return
    }
    const screw = SCREWS.find((candidate) => candidate.id === id)!
    movesRef.current.push([id, 0])
    if (next.overflow !== null || hasWon(next)) learning.attemptEnded()
    if (next.overflow !== null) {
      setHistory((previous) => [...previous, puzzle])
      setPuzzle(next)
      setMessage(t(':screw has no room. Undo the last move or retry the level.', { screw: t(COLORS[screw.color].screw) }))
      play('overflow')
      return
    }
    const bounds = button.getBoundingClientRect()
    const activeTray = puzzle.trays.find((tray) => tray.color === screw.color)
    const destination = activeTray ? document.querySelector(`[data-tray-color="${screw.color}"] [data-tray-slot="${activeTray.count}"]`) : document.querySelector(`[data-spare-slot="${puzzle.spare.length}"]`)
    const tray = destination?.getBoundingClientRect()
    const x = bounds.x + bounds.width / 2
    const y = bounds.y + bounds.height / 2
    setFly({ color: screw.color, x, y, dx: (tray ? tray.x + tray.width / 2 : x) - x, dy: (tray ? tray.y + tray.height / 2 : y) - y })
    setHistory((previous) => [...previous, puzzle])
    setPuzzle(next)
    if (hasWon(next)) onWin(level.id)
    setBusy(true)
    const collected = t(':screw collected. :removed of :screws screws removed; :freed of :plates plates released.', {
      screw: t(COLORS[screw.color].screw),
      removed: next.removed.length,
      screws: SCREWS.length,
      freed: freedPlates(next),
      plates: PLATES.length,
    })
    if (rackOpen(next) && !rackOpen(puzzle)) show(t('The staging rack is open: one more spare slot for this attempt.'), id, collected)
    else setMessage(collected)
    play(`unscrew-${screw.color}`)
    // The landing sound plays as the flying head reaches its tray or spare slot.
    const landing: PlateSound = next.completed.length > puzzle.completed.length ? 'tray-complete' : activeTray ? 'tray' : 'spare'
    moveTimerRef.current = setTimeout(() => {
      setBusy(false)
      setFly(null)
      play(hasWon(next) ? 'win' : landing)
    }, 650)
  }
  /** What a dial's window shows now, for the status line and the dial's own label. */
  const dialReading = (state: PuzzleState, id: string): string => {
    const dial = PLATES.find((plate) => plate.id === id)!
    const heads = SCREWS.filter((screw) => screw.underDial?.dial === id && !state.removed.includes(screw.id) && showing(state, screw))
    const stop = { stop: (state.dials[id] ?? 0) + 1, stops: dial.dial!.stops }
    if (!heads.length) return t('Stop :stop of :stops, the window empty', stop)
    // A dial has one or two windows.
    const [first, second] = heads.map((screw) => inSentence(COLORS[screw.color].screw))
    return second === undefined
      ? t('Stop :stop of :stops, a :screw in the window', { ...stop, screw: first! })
      : t('Stop :stop of :stops, a :screw and a :other in the window', { ...stop, screw: first!, other: second })
  }
  const dialHeld = (id: string): string | null => {
    const lock = dialLock(puzzle, id)
    if (!lock) return null
    const dial = inSentence(PLATES.find((plate) => plate.id === id)!.name)
    const screw = SCREWS.find((candidate) => candidate.id === lock.screw)!
    return lock.kind === 'pin' ? t('The stop pin holds the :dial. Take it out first.', { dial })
      : t('The :screw in the window catches the :dial. Take it out first.', { screw: inSentence(COLORS[screw.color].screw), dial })
  }
  const turn = (id: string, step: 1 | -1): void => {
    if (!graphicsReadyRef.current || busy || won || lost || error) return
    const next = turnDial(puzzle, id, step)
    if (next === puzzle) {
      const lock = dialLock(puzzle, id)
      if (lock) explain(dialHeld(id)!, lock.screw)
      return
    }
    setHistory((previous) => [...previous, puzzle])
    setPuzzle(next)
    movesRef.current.push([id, step])
    play('dial')
    setMessage(t(':dial turned. :reading.', { dial: t(PLATES.find((plate) => plate.id === id)!.name), reading: dialReading(next, id) }))
  }
  const undo = (): void => {
    const previous = history.at(-1)
    if (!graphicsReadyRef.current || !previous || busy) return
    movesRef.current.pop()
    setPuzzle(previous)
    setHistory((current) => current.slice(0, -1))
    setFinished(false)
    setFly(null)
    play('undo')
    const turned = DIALS.find((dial) => previous.dials[dial.id] !== puzzle.dials[dial.id])
    if (turned) setMessage(t(':dial turned back. :reading.', { dial: t(turned.name), reading: dialReading(previous, turned.id) }))
    else if (rackOpen(puzzle) && !rackOpen(previous)) show(t('Last screw restored. The staging rack is shut again, and its slot with it.'), puzzle.removed.at(-1)!)
    else setMessage(t('Last screw restored, along with its plate and tray space.'))
  }
  const reportError = useCallback((text: string): void => {
    graphicsReadyRef.current = false
    setGraphicsReady(false)
    setTargets([])
    setError(text)
    if (moveTimerRef.current) clearTimeout(moveTimerRef.current)
    setBusy(false)
    setFly(null)
  }, [])
  const reportReady = useCallback((): void => {
    graphicsReadyRef.current = true
    setGraphicsReady(true)
  }, [])
  const retryGraphics = (): void => {
    graphicsReadyRef.current = false
    setGraphicsReady(false)
    setTargets([])
    setError('')
    setSceneKey((current) => current + 1)
  }
  const footerHint = !level.overflowLoses
    ? t('Drag to turn · Tap a screw · The gable walls hold up the roof')
    : storageFull
      ? rackShut
        ? t('Storage full · Match a tray, free the staging rack, or the next screw will overflow')
        : t('Storage full · Match a tray or the next screw will overflow')
      : rackShut
        ? t(':count spare slots · Free the staging rack for one more', { count: capacity })
        : t(':count spare slots · An unmatched screw with no room ends the attempt', { count: capacity })
  const plateEvent = useCallback((event: PlateEvent) => play(event), [play])

  return (
    <PortraitGameShell className="bg-[#e9edf0] text-slate-800 dark:bg-[#121a21] dark:text-slate-100" contentClassName="plate-escape">
      <header className="flex items-center gap-2 px-4 pb-2 pt-[max(8px,env(safe-area-inset-top))]">
        <button type="button" onClick={onLevels} aria-label={t('Levels')} className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-slate-500 hover:bg-white/70 dark:text-slate-400 dark:hover:bg-white/10"><ArrowLeft size={20} aria-hidden="true" /></button>
        <h1 className="min-w-0 flex-1 whitespace-nowrap text-lg font-bold tracking-tight">{t('Plate Escape')}<span className="text-orange-500">.</span></h1>
        <span role="img" aria-label={cleared || won ? t('Level :level: :name, cleared', { level: level.id, name: t(level.name) }) : t('Level :level: :name', { level: level.id, name: t(level.name) })} className={`flex h-9 shrink-0 items-center gap-1 rounded-full bg-white/65 px-3 text-xs font-bold tabular-nums dark:bg-white/10 ${cleared || won ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-600 dark:text-slate-400'}`}>
          {String(level.id).padStart(2, '0')}{(cleared || won) && <Check size={13} aria-hidden="true" />}
        </span>
        {level.introduction && <button type="button" aria-label={t('Level guide')} className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-slate-500 hover:bg-white/70 dark:text-slate-400 dark:hover:bg-white/10" onClick={() => setHelp(true)}><CircleHelp size={20} aria-hidden="true" /></button>}
      </header>
      <CollectionTrays state={busy && fly ? history.at(-1) ?? puzzle : puzzle} />
      <section className="relative min-h-0 flex-1" aria-label={t('Plate puzzle')}>
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,#fff9ed_0%,transparent_70%)] dark:bg-[radial-gradient(ellipse_at_center,#2a3640_0%,transparent_70%)]" />
        <PlateEscapeScene key={sceneKey} state={puzzle} view={view} motion={!still} onTargets={setTargets} onError={reportError} onReady={reportReady} onPlateEvent={plateEvent} />
        {targets.map((target) => {
          const screw = SCREWS.find((candidate) => candidate.id === target.id)!
          if (target.coveredBy) return <span key={target.id} role="img" aria-label={t(':screw covered by :cover', { screw: t(COLORS[screw.color].screw), cover: inSentence(target.coveredBy) })} data-covered-screw-id={screw.id} className="pointer-events-none absolute grid h-6 w-6 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-white/80 bg-white/80 text-slate-700 shadow-sm dark:border-white/10 dark:bg-slate-900/85 dark:text-slate-200" style={{ left: target.x, top: target.y }}><LockKeyhole size={13} aria-hidden="true" /></span>
          const plateName = inSentence(PLATES.find((plate) => plate.id === screw.plate)!.name)
          if (target.holdsUp) {
            return (
              <TapTarget key={target.id} className="screw-target absolute h-11 w-11 -translate-x-1/2 -translate-y-1/2 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-700 dark:focus-visible:outline-slate-200" style={{ left: target.x, top: target.y, touchAction: 'none' }} aria-label={t(':screw on :plate, holding up the :load', { screw: t(COLORS[screw.color].screw), plate: plateName, load: inSentence(target.holdsUp) })} data-bearing-screw-id={screw.id}
                onTap={() => { if (graphicsReadyRef.current && !busy && !won && !lost && !error) explain(lockedReason(target.id), target.id) }}>
                <span key={hint?.screw === target.id ? hint.sequence : 0} aria-hidden="true" className="plate-bearing-badge absolute -right-1 -top-1 grid h-5 w-5 place-items-center rounded-full border-2 border-orange-500 bg-white text-orange-600 shadow-sm dark:bg-slate-900 dark:text-orange-400"><House size={11} strokeWidth={2.5} /></span>
              </TapTarget>
            )
          }
          return (
            <TapTarget key={target.id} className="screw-target absolute h-11 w-11 -translate-x-1/2 -translate-y-1/2 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-700 dark:focus-visible:outline-slate-200" style={{ left: target.x, top: target.y, touchAction: 'none' }} disabled={!graphicsReady || busy || won || lost || Boolean(error)} aria-label={t('Unscrew :screw on :plate', { screw: inSentence(COLORS[screw.color].screw), plate: plateName })} data-screw-id={screw.id}
              onTap={(button) => unscrew(target.id, button)} />
          )
        })}
        <div className="pointer-events-none absolute inset-x-0 top-3 text-center text-xs font-semibold text-slate-600 dark:text-slate-400" data-testid="plate-progress">{t(':count / :total plates released', { count: freedPlates(puzzle), total: PLATES.length })}</div>
        {/* One pill per dial still on its host, side by side: each names its dial and shows its disc's color. */}
        <div className="pointer-events-none absolute inset-x-2 bottom-[4.25rem] flex flex-wrap justify-center gap-2">
          {DIALS.map((dial) => panelState(puzzle, dial.id) === 'open' && (
            <div key={dial.id} className="pointer-events-auto flex items-center gap-0.5 rounded-full border border-white/80 bg-white/80 p-1 shadow-sm dark:border-white/10 dark:bg-slate-900/80">
              <button type="button" aria-label={t('Turn the :dial left', { dial: inSentence(dial.name) })} onClick={() => turn(dial.id, -1)} disabled={!graphicsReady || busy || won || lost || Boolean(error)} className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-slate-700 hover:bg-slate-100 disabled:opacity-35 dark:text-slate-200 dark:hover:bg-slate-800"><ChevronLeft size={20} aria-hidden="true" /></button>
              {/* Arrow keys turn the focused dial one stop, and focus stays on it. */}
              <div role="slider" tabIndex={0} aria-label={t(dial.name)} aria-valuemin={1} aria-valuemax={dial.dial!.stops} aria-valuenow={(puzzle.dials[dial.id] ?? 0) + 1} aria-disabled={!graphicsReady || busy || won || lost || Boolean(error)}
                aria-valuetext={`${dialReading(puzzle, dial.id)}${dialHeld(dial.id) ? `. ${dialHeld(dial.id)}` : ''}`} data-dial-id={dial.id}
                onKeyDown={(event) => {
                  const step = ({ ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 } as const)[event.key as 'ArrowLeft']
                  if (step === undefined) return
                  event.preventDefault()
                  turn(dial.id, step)
                }}
                className="flex h-11 items-center gap-1.5 whitespace-nowrap rounded-full px-1.5 text-xs font-semibold tabular-nums text-slate-600 focus-visible:outline-2 focus-visible:outline-slate-700 dark:text-slate-300 dark:focus-visible:outline-slate-200">
                <span aria-hidden="true" className="h-3 w-3 shrink-0 rounded-full border border-slate-700/40 dark:border-white/40" style={{ background: dial.color }} />
                <span className="flex flex-col items-start leading-tight">
                  <span className="text-[10px] font-bold uppercase tracking-wide text-slate-600 dark:text-slate-400" data-dial-label>{dial.dial!.label ? t(dial.dial!.label) : t('Dial')}</span>
                  <span className="flex items-center gap-1">{dialHeld(dial.id) && <LockKeyhole size={12} aria-hidden="true" />}{(puzzle.dials[dial.id] ?? 0) + 1}/{dial.dial!.stops}</span>
                </span>
              </div>
              <button type="button" aria-label={t('Turn the :dial right', { dial: inSentence(dial.name) })} onClick={() => turn(dial.id, 1)} disabled={!graphicsReady || busy || won || lost || Boolean(error)} className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-slate-700 hover:bg-slate-100 disabled:opacity-35 dark:text-slate-200 dark:hover:bg-slate-800"><ChevronRight size={20} aria-hidden="true" /></button>
            </div>
          ))}
        </div>
        {hint && <p key={hint.sequence} aria-hidden="true" data-testid="plate-hint" className={`plate-hint pointer-events-none absolute inset-x-4 ${DIALS.length ? 'bottom-[7.5rem]' : 'bottom-[4.25rem]'} mx-auto w-fit max-w-full rounded-2xl border border-orange-200 bg-white/95 px-4 py-2 text-center text-xs font-semibold text-slate-700 shadow-sm dark:border-orange-400/40 dark:bg-slate-900/95 dark:text-slate-100`}>{hint.text}</p>}
        <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-2 rounded-full border border-white/80 bg-white/80 p-1 shadow-sm dark:border-white/10 dark:bg-slate-900/80">
          <button type="button" aria-label={t('Rotate left')} onClick={() => orbit('left')} className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"><RotateCcw size={20} aria-hidden="true" /></button>
          <button type="button" onClick={() => orbit('reset')} className="whitespace-nowrap px-2 text-xs font-semibold text-slate-600 dark:text-slate-300">{t('Reset view')}</button>
          <button type="button" aria-label={t('Rotate right')} onClick={() => orbit('right')} className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"><RotateCw size={20} aria-hidden="true" /></button>
          {level.rotor && !reduceMotion && <button type="button" aria-label={still ? t('Resume motion') : t('Pause motion')} onClick={() => setStill(!still)} className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800">{still ? <Play size={18} aria-hidden="true" /> : <Pause size={18} aria-hidden="true" />}</button>}
        </div>
        {!error && graphicsReady && lost && <div role="alertdialog" aria-labelledby="storage-full-title" aria-describedby="storage-full-help" className="absolute inset-4 grid place-content-center rounded-3xl bg-[#fffbf2]/95 p-6 text-center shadow-xl dark:bg-slate-900/95">
          <div className="mb-3 flex justify-center"><ScrewHead color={puzzle.overflow!} size={48} /></div>
          <h2 id="storage-full-title" className="text-2xl font-bold">{t('No room for that screw')}</h2>
          <p id="storage-full-help" className="mt-3 text-sm text-slate-600 dark:text-slate-300">
            {tRich(rackShut
              ? msg('All :count open spare slots are full, the staging rack is still shut, and this :screw has no matching tray. Try a different order.')
              : msg('All :count spare slots are full, and this :screw has no matching tray. Try a different order.'), {
              count: capacity,
              screw: <><span className="sr-only">{inSentence(COLORS[puzzle.overflow!].screw)}</span><span aria-hidden="true">{t('screw')}</span></>,
            })}
          </p>
          <button autoFocus type="button" onClick={undo} className="mt-5 rounded-full bg-slate-800 px-5 py-3 font-semibold text-white dark:bg-slate-100 dark:text-slate-900">{t('Undo last move')}</button>
          <button type="button" onClick={restart} className="mt-2 rounded-full bg-white px-5 py-3 font-semibold dark:bg-slate-800">{t('Retry level')}</button>
        </div>}
        {error && <div role="alertdialog" aria-label={t('Graphics unavailable')} className="absolute inset-4 grid place-content-center rounded-3xl bg-white/95 p-6 text-center dark:bg-slate-900/95"><p>{error}</p><button type="button" autoFocus onClick={retryGraphics} className="mt-4 rounded-full bg-slate-800 px-5 py-3 text-white dark:bg-slate-100 dark:text-slate-900">{t('Retry graphics')}</button></div>}
        {!error && graphicsReady && finished && (
          <div className="absolute inset-4 grid place-content-center rounded-3xl bg-[#fffbf2]/95 p-6 text-center shadow-xl dark:bg-slate-900/95">
            <StarRow stars={3} />
            <h2 className="mt-3 text-3xl font-bold">{t('All plates free!')}</h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{t(':count screws sorted. A little room to breathe.', { count: SCREWS.length })}</p>
            {level.id < LEVELS.length && <button type="button" onClick={() => onSelect(level.id + 1)} className="mt-5 rounded-full bg-emerald-700 px-6 py-3 font-semibold text-white">{t('Next level')}</button>}
            <button type="button" onClick={restart} className="mt-3 rounded-full bg-slate-800 px-6 py-3 font-semibold text-white dark:bg-slate-100 dark:text-slate-900">{t('Play again')}</button>
          </div>
        )}
      </section>
      <footer className="px-4 pb-[max(14px,env(safe-area-inset-bottom))]">
        <p className={`mb-3 text-center text-xs ${storageFull && level.overflowLoses ? 'font-semibold text-amber-800 dark:text-amber-300' : 'text-slate-600 dark:text-slate-400'}`}>{footerHint}</p>
        <div className="flex items-center justify-between gap-1 rounded-2xl bg-white/65 p-2 sm:gap-2 dark:bg-white/5">
          <button type="button" onClick={undo} disabled={!graphicsReady || history.length === 0 || busy || won} className="flex items-center gap-2 whitespace-nowrap rounded-xl px-2 py-2 text-sm font-semibold disabled:opacity-35 sm:px-4"><Undo2 size={16} aria-hidden="true" />{t('Undo')}</button>
          <span className="whitespace-nowrap text-xs tabular-nums text-slate-600 dark:text-slate-400" data-testid="screw-progress">{t(':count / :total screws', { count: puzzle.removed.length, total: SCREWS.length })}</span>
          <button type="button" onClick={restart} className="whitespace-nowrap rounded-xl px-2 py-2 text-sm font-semibold sm:px-4">{t('Restart')}</button>
          <SoundToggle muted={muted} onMutedChange={onMutedChange} className="text-slate-600 dark:text-slate-300" />
          <FullscreenIconButton className="text-slate-600 dark:text-slate-300" />
        </div>
      </footer>
      {level.introduction && <Dialog open={help && !error && graphicsReady} onOpenChange={setHelp}><DialogContent><DialogHeader><DialogTitle>{t(level.name)}</DialogTitle><DialogDescription>{t(level.introduction)}</DialogDescription></DialogHeader><button type="button" onClick={() => setHelp(false)} className="rounded-full bg-slate-800 px-6 py-3 font-semibold text-white dark:bg-slate-100 dark:text-slate-900">{t("Let's play")}</button></DialogContent></Dialog>}
      <p className="sr-only" role="status" aria-live="polite">{message}</p>
      {fly && <span aria-hidden="true" className="plate-screw-flight" style={{ left: fly.x, top: fly.y, '--fly-x': `${fly.dx}px`, '--fly-y': `${fly.dy}px` } as CSSProperties}><ScrewHead color={fly.color} size={30} /></span>}
    </PortraitGameShell>
  )
}

/** A drag that begins on a screw orbits the view instead of tapping it. */
function TapTarget({ onTap, ...props }: Omit<ComponentProps<'button'>, 'onClick' | 'type'> & { onTap: (button: HTMLButtonElement) => void }): ReactElement {
  const contactRef = useRef({ x: 0, y: 0, dragged: false })
  return (
    <button type="button" {...props}
      onPointerDown={(event) => {
        contactRef.current = { x: event.clientX, y: event.clientY, dragged: false }
        event.currentTarget.setPointerCapture(event.pointerId)
      }}
      onPointerMove={(event) => {
        if (Math.hypot(event.clientX - contactRef.current.x, event.clientY - contactRef.current.y) > 8) contactRef.current.dragged = true
      }}
      onClick={(event) => { if (event.detail === 0 || !contactRef.current.dragged) onTap(event.currentTarget) }} />
  )
}
