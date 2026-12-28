import { ChevronDown, ChevronsUp, Plus, Undo2 } from 'lucide-react'
import { type ReactElement, useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { formatNumber, t, tn } from '@/i18n/translate'

import { SoundBottomControlButton } from '../_shared/audio/SoundToggle'
import { FullscreenBottomControlButton } from '../_shared/FullscreenButton'
import { BottomControlButton, GAME_TOOLBAR_PADDING_CLASS, GameBottomToolbar } from '../_shared/GameControlPrimitives'
import { learning } from '../_shared/learning'
import { OverlayDialog } from '../_shared/OverlayDialog'
import { PortraitGameShell } from '../PortraitGameShell'
import { loadMuted, saveMuted } from './audio/muteStorage'
import { createSfxEngine } from './audio/sfx'
import { BoardView } from './board/BoardView'
import { cardName } from './cardNames'
import { DECK_SIZE } from './engine/cards'
import { findDeal } from './engine/findDeal'
import { canUndo, currentTable, playMove, restartRun, startRun, undoMove } from './engine/run'
import { dealTable, DRAW, finishingMoves, isFoundation, isWon, type Move, type Table } from './engine/table'
import { formatDuration } from './formatDuration'
import {
  clearSavedRun,
  loadOptions,
  loadProgress,
  loadSavedRun,
  recordGamePlayed,
  recordWin,
  saveOptions,
  saveProgress,
  saveRun,
} from './gameProgress'
import type { DealOptions, GameRun } from './gameTypes'
import { NewGameDialog } from './NewGameDialog'
import { RotateHint } from './RotateHint'

const FINISH_STEP_MS = 90
/** Shown until the first deal is ready: the whole pack in the stock. */
const UNDEALT_TABLE: Table = { ...dealTable([]), stock: Array.from({ length: DECK_SIZE }, (_, card) => card) }

export interface KlondikeGameProps {
  /** The source of the shuffles; tests pass a seeded one. */
  random?: () => number
}

/**
 * Klondike solitaire. The rules, the solver and the run (deal, moves, undo) are pure and live in
 * `engine/`; this component owns the run on screen, its clock, saving and the overlays.
 */
export function KlondikeGame({ random = Math.random }: KlondikeGameProps): ReactElement {
  const [run, setRun] = useState<GameRun | null>(() => loadSavedRun())
  const [options, setOptions] = useState<DealOptions>(() => run?.options ?? loadOptions())
  const [progress, setProgress] = useState(() => loadProgress())
  const [elapsed, setElapsed] = useState(() => run?.elapsedSeconds ?? 0)
  /** Counts deals and restarts, so each gets fresh card elements and its own deal animation. */
  const [dealNumber, setDealNumber] = useState(0)
  const [choosing, setChoosing] = useState(false)
  const [finishing, setFinishing] = useState(false)
  const [announcement, setAnnouncement] = useState('')
  const [muted, setMuted] = useState(loadMuted)
  const [sfx] = useState(() => createSfxEngine(loadMuted()))
  const searchRef = useRef<AbortController | null>(null)
  const elapsedRef = useRef(elapsed)

  const table = run ? currentTable(run) : UNDEALT_TABLE
  const won = run !== null && isWon(table)
  const finish = useMemo(() => run && finishingMoves(currentTable(run), run.options.drawCount), [run])

  const updateElapsed = useCallback((seconds: number): void => {
    elapsedRef.current = seconds
    setElapsed(seconds)
  }, [])

  /** Finds a deal and puts it on the table. A newer request, or leaving the page, cancels it. */
  const dealCards = useCallback(async (next: DealOptions): Promise<void> => {
    searchRef.current?.abort()
    const search = new AbortController()
    searchRef.current = search
    try {
      const deck = await findDeal(next, random, search.signal)
      if (search.signal.aborted) return
      setRun(startRun(deck, next))
      setFinishing(false)
      updateElapsed(0)
      setDealNumber((number) => number + 1)
      setAnnouncement(t('New game dealt'))
    } catch (error) {
      if (!search.signal.aborted) throw error
    }
  }, [random, updateElapsed])

  // Opens on a table in play, so giving that one up counts as well.
  useEffect(() => learning.attemptStarted(), [])

  const deal = (next: DealOptions): void => learning.breakThen(() => {
    setChoosing(false)
    setOptions(next)
    saveOptions(next)
    void dealCards(next)
  })

  // Opens on a deal rather than a menu; the choices are one tap away in the header.
  const needsDeal = run === null
  useEffect(() => {
    if (needsDeal) void dealCards(loadOptions())

    return () => searchRef.current?.abort()
  }, [dealCards, needsDeal])

  useEffect(() => () => sfx.dispose(), [sfx])

  useEffect(() => {
    if (!run) return
    if (won) clearSavedRun()
    else saveRun(run, elapsedRef.current)
  }, [run, won])

  // The clock starts with the first move and stops while the page or the table is out of sight.
  const clockRuns = run !== null && run.counted && !won && !choosing
  useEffect(() => {
    if (!clockRuns) return
    const timer = window.setInterval(() => {
      if (!document.hidden) updateElapsed(elapsedRef.current + 1)
    }, 1_000)

    return () => window.clearInterval(timer)
  }, [clockRuns, updateElapsed])

  useEffect(() => {
    const saveClock = (): void => {
      if (document.hidden && run && !won) saveRun(run, elapsedRef.current)
    }
    document.addEventListener('visibilitychange', saveClock)

    return () => document.removeEventListener('visibilitychange', saveClock)
  }, [run, won])

  const play = useCallback((move: Move): void => {
    const next = run && playMove(run, move)
    if (!next) {
      sfx.play('blocked')

      return
    }
    const { drawCount } = next.options
    const nextTable = currentTable(next)
    const nextWon = isWon(nextTable)
    let nextProgress = run.counted ? progress : recordGamePlayed(progress, drawCount)
    if (nextWon) {
      learning.attemptEnded()
      nextProgress = recordWin(nextProgress, drawCount, elapsedRef.current, next.moves.length)
    }
    if (nextProgress !== progress) {
      setProgress(nextProgress)
      saveProgress(nextProgress)
    }
    setRun(next)
    setAnnouncement(describeMove(move, nextTable))
    sfx.play(nextWon ? 'win' : move.type === 'draw' ? 'draw' : isFoundation(move.to) ? 'foundation' : 'place')
  }, [progress, run, sfx])

  useEffect(() => {
    const move = finishing ? finish?.[0] : undefined
    if (!move) return
    const timer = window.setTimeout(() => play(move), FINISH_STEP_MS)

    return () => window.clearTimeout(timer)
  }, [finish, finishing, play])

  const undoAvailable = run !== null && canUndo(run) && !finishing
  const undo = useCallback((): void => {
    if (!run || !undoAvailable) return
    setRun(undoMove(run))
    setAnnouncement(t('Move undone'))
    sfx.play('undo')
  }, [run, sfx, undoAvailable])

  const restart = useCallback((): void => learning.breakThen(() => {
    setChoosing(false)
    setFinishing(false)
    setRun((current) => current && restartRun(current))
    setDealNumber((number) => number + 1)
    setAnnouncement(t('Deal restarted'))
  }), [])

  const draw = useCallback((): void => play(DRAW), [play])
  const blocked = useCallback((): void => sfx.play('blocked'), [sfx])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (choosing || won || finishing || event.metaKey || event.ctrlKey || event.altKey || event.repeat) return
      const key = event.key.toLowerCase()
      if (key === 'd') draw()
      else if (key === 'u' || key === 'z') undo()
    }
    window.addEventListener('keydown', handleKeyDown)

    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [choosing, draw, finishing, undo, won])

  const changeMuted = (next: boolean): void => {
    setMuted(next)
    sfx.setMuted(next)
    saveMuted(next)
  }

  const moveCount = run?.moves.length ?? 0
  const optionsText = options.winnable
    ? t('Draw :count · Winnable deal', { count: options.drawCount })
    : t('Draw :count · Random deal', { count: options.drawCount })
  const stats = progress.draws[options.drawCount]

  return (
    <PortraitGameShell allowLandscape className="klondike-felt">
      <div
        className="relative mx-auto flex h-full min-h-0 w-full max-w-5xl flex-col gap-2 phone-landscape:flex-row-reverse"
        style={{
          paddingTop: 'max(0.5rem, env(safe-area-inset-top))',
          paddingLeft: 'max(0.5rem, env(safe-area-inset-left))',
          paddingRight: 'max(0.5rem, env(safe-area-inset-right))',
          paddingBottom: 'max(0.25rem, env(safe-area-inset-bottom))',
        }}
        // Sound can only start from a tap or a key.
        onKeyDown={sfx.unlock}
        onPointerDown={sfx.unlock}
      >
        {/* On a phone held sideways this is a column over the toolbar, and as wide. */}
        <header className="flex shrink-0 items-center justify-between gap-2 text-white phone-landscape:w-26 phone-landscape:flex-col phone-landscape:items-start phone-landscape:justify-start">
          <div className="min-w-0">
            <h1 className="truncate text-xl font-black leading-tight sm:text-2xl phone-landscape:whitespace-normal phone-landscape:text-base phone-landscape:leading-tight">{t('Klondike Solitaire')}</h1>
            <button
              className="-ml-2 flex min-h-8 items-center gap-1 rounded-full px-2 text-left text-xs font-semibold text-white/90 outline-none hover:bg-white/10 focus-visible:ring-4 focus-visible:ring-amber-300 sm:text-sm phone-landscape:mx-0 phone-landscape:min-h-11 phone-landscape:gap-0 phone-landscape:rounded-lg phone-landscape:px-0 phone-landscape:text-xs"
              data-testid="deal-options"
              type="button"
              onClick={() => setChoosing(true)}
            >
              {optionsText}
              <ChevronDown aria-hidden="true" className="size-4 shrink-0" />
            </button>
          </div>
          <dl className="flex shrink-0 gap-4 text-right phone-landscape:flex-col phone-landscape:gap-0.5 phone-landscape:text-left">
            <Readout label={t('Time')} testId="time" value={formatDuration(elapsed)} />
            <Readout label={t('Moves')} testId="moves" value={formatNumber(moveCount)} />
          </dl>
        </header>

        <div className={`min-h-0 min-w-0 flex-1 phone-landscape:pb-0 ${GAME_TOOLBAR_PADDING_CLASS}`}>
          <BoardView
            dealing={run !== null && dealNumber > 0 && moveCount === 0}
            drawCount={run?.options.drawCount ?? options.drawCount}
            key={dealNumber}
            locked={run === null || finishing || won}
            table={table}
            onBlocked={blocked}
            onDraw={draw}
            onMove={play}
          />
        </div>

        <span aria-live="polite" className="sr-only" data-testid="announcement">{announcement}</span>

        {finish && !finishing && (
          <div className="pointer-events-none absolute inset-x-0 bottom-20 z-20 flex justify-center sm:bottom-28 phone-landscape:bottom-4 phone-landscape:right-28">
            <button
              className="pointer-events-auto flex min-h-12 items-center gap-2 rounded-full bg-amber-300 px-6 font-black text-amber-950 shadow-xl outline-none transition hover:bg-amber-200 focus-visible:ring-4 focus-visible:ring-white active:scale-95"
              type="button"
              onClick={() => setFinishing(true)}
            >
              <ChevronsUp aria-hidden="true" className="size-5" />
              {t('Finish')}
            </button>
          </div>
        )}

        {run !== null && moveCount === 0 && !choosing && <RotateHint />}

        <GameBottomToolbar cornerInPhoneLandscape>
          <BottomControlButton disabled={false} icon={<Plus />} label={t('New game')} onClick={() => setChoosing(true)} />
          <BottomControlButton disabled={!undoAvailable} icon={<Undo2 />} label={t('Undo')} onClick={undo} />
          <SoundBottomControlButton muted={muted} onMutedChange={changeMuted} />
          <FullscreenBottomControlButton />
        </GameBottomToolbar>

        {choosing && (
          <NewGameDialog
            inProgress={run !== null && run.counted && !won}
            options={options}
            onClose={() => setChoosing(false)}
            onDeal={deal}
            onRestart={restart}
          />
        )}

        {won && !choosing && (
          <OverlayDialog
            aria-label={t('You won!')}
            aria-modal="true"
            className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/60 p-5 backdrop-blur-sm"
            data-testid="win-overlay"
          >
            <div className="w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-2xl dark:bg-slate-900 phone-landscape:max-w-md phone-landscape:p-4">
              <div aria-hidden="true" className="text-5xl phone-landscape:hidden">🎉</div>
              <h2 className="mt-3 text-2xl font-black text-slate-900 dark:text-slate-50">{t('You won!')}</h2>
              <p className="mt-2 text-slate-700 dark:text-slate-200">
                {tn('Finished in :time with :count move.|Finished in :time with :count moves.', moveCount, { time: formatDuration(elapsed) })}
              </p>
              <dl className="mt-4 grid grid-cols-3 gap-2 text-slate-900 dark:text-slate-50">
                <Readout label={t('Wins')} testId="wins" value={t(':won of :played', { won: stats.gamesWon, played: stats.gamesPlayed })} />
                <Readout label={t('Best time')} testId="best-time" value={formatDuration(stats.bestSeconds ?? elapsed)} />
                <Readout label={t('Fewest moves')} testId="fewest-moves" value={formatNumber(stats.bestMoves ?? moveCount)} />
              </dl>
              <div className="mt-6 flex flex-col gap-2 phone-landscape:mt-4 phone-landscape:flex-row phone-landscape:*:flex-1">
                <button className="min-h-12 rounded-full bg-amber-400 px-4 font-black text-amber-950 hover:bg-amber-300" type="button" onClick={() => deal(options)}>
                  {t('Deal again')}
                </button>
                <button className="min-h-12 rounded-full border border-slate-300 px-4 font-bold text-slate-800 hover:bg-slate-100 dark:border-white/20 dark:text-slate-100 dark:hover:bg-white/10" type="button" onClick={() => setChoosing(true)}>
                  {t('Change options')}
                </button>
              </div>
            </div>
          </OverlayDialog>
        )}
      </div>
    </PortraitGameShell>
  )
}

function Readout({ label, value, testId }: { label: string, value: string, testId: string }): ReactElement {
  return (
    <div>
      <dt className="text-xs font-semibold opacity-90">{label}</dt>
      <dd className="text-lg font-black leading-tight tabular-nums" data-testid={testId}>{value}</dd>
    </div>
  )
}

/** What a move did, for screen readers. */
function describeMove(move: Move, after: Table): string {
  if (move.type === 'draw') {
    const drawn = after.waste.at(-1)

    return drawn === undefined ? t('The drawn cards are back in the stock') : t('Drew :card', { card: cardName(drawn) })
  }
  const pile = Number(move.to.slice(1))
  if (isFoundation(move.to)) return t(':card moved to its foundation', { card: cardName((after.foundations[pile]! - 1) * 4 + pile) })

  return t(':card moved to column :column', { card: cardName(after.columns[pile]!.up.at(-move.count)!), column: pile + 1 })
}
