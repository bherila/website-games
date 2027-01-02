import { ArrowRight, EyeOff, Lock, TriangleAlert, UserRound, Wrench } from 'lucide-react'
import { type KeyboardEvent, type ReactElement, useCallback, useEffect, useEffectEvent, useMemo, useRef, useState, useSyncExternalStore } from 'react'

import { formatNumber, t, tn } from '@/i18n/translate'

import { TapHint } from '../_shared/TapHint'
import { attachContextLossHandlers } from '../_shared/three/contextLoss'
import { isBroken, pathIsClear, repairOf } from './engine/rules'
import { type Vehicle, VEHICLES } from './engine/types'
import { COLOR_NAMES, KIND_NAMES, RIDER_NAMES } from './names'
import type { Round } from './play/round'
import { vehiclePaint } from './scene/models'
import { createParkingView, type ParkingView } from './scene/view'
import { markParkingPickupVisualReady, type ParkingPickupVisualTestOptions, resetParkingPickupVisualReadiness } from './visualTestMode'

interface Props {
  round: Round
  marks: boolean
  sign: string
  onReady: (ready: boolean) => void
  /** Points at the first vehicle to tap. */
  showHint: boolean
  /** Points at whatever blocks the vehicle that was just tapped. */
  showBlocker: boolean
  visual: ParkingPickupVisualTestOptions | null
}

/** The header and toolbar have their own space outside the canvas. */
const INSETS = { top: 4, bottom: 4 }
/** People in line that a screen reader hears about. */
const PEOPLE_AHEAD = 6
const TARGET = 44
/** A click this soon after a touch is the same tap, in milliseconds. */
const CLICK_AFTER_TOUCH = 500
const DOUBLE_TAP = { milliseconds: 300, pixels: 16 }

const ARROWS: Record<string, readonly [x: number, z: number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }

type Choice = { id: number, vehicle: Vehicle }
/** Back to front, then left to right. Vehicles never change places in this order, so a list of them keeps its slots. */
const byPlace = (a: Choice, b: Choice): number => a.vehicle.z - b.vehicle.z || a.vehicle.x - b.vehicle.x || a.id - b.id

/** The nearest vehicle roughly that way: distance off to the side counts double. */
function neighbor(from: Vehicle, vehicles: readonly { id: number, vehicle: Vehicle }[], [x, z]: readonly [number, number]): number | null {
  const options = vehicles.flatMap(({ id, vehicle }) => {
    const ahead = (vehicle.x - from.x) * x + (vehicle.z - from.z) * z
    const aside = Math.abs((vehicle.x - from.x) * z) + Math.abs((vehicle.z - from.z) * x)
    return ahead > 0.05 ? [{ id, cost: ahead + aside * 2 }] : []
  })
  return options.sort((a, b) => a.cost - b.cost)[0]?.id ?? null
}

function trouble(round: Round, id: number): string[] {
  const vehicle = round.state.vehicles[id]!
  const repair = repairOf(round.state, id)
  if (repair) return [tn('Repaired in :count move|Repaired in :count moves', repair.left)]
  if (isBroken(vehicle)) return [t('Broken down. Choose it to call the repair truck')]
  return vehicle.breakdown === undefined ? [] : [tn('Breaks down in :count move|Breaks down in :count moves', vehicle.breakdown)]
}

function describe(round: Round, id: number, clear: boolean): string {
  const vehicle = round.state.vehicles[id]!
  const inGarage = round.state.vehicles.filter((other) => other.garage !== undefined && other.garage === vehicle.garage && other.status === 'garage').length
  return [
    t(KIND_NAMES[vehicle.kind]),
    ...(vehicle.tarp ? [t('Color hidden')] : vehicle.color ? [t(COLOR_NAMES[vehicle.color])] : []),
    tn(':count seat|:count seats', VEHICLES[vehicle.kind].seats),
    ...(vehicle.trailer !== undefined || round.state.vehicles.some(({ trailer }) => trailer === id) ? [t('Chained to another vehicle')] : []),
    ...(inGarage ? [tn(':count more in the garage|:count more in the garage', inGarage)] : []),
    ...trouble(round, id),
    ...(isBroken(vehicle) ? [] : [clear ? t('Can leave') : t('Blocked')]),
  ].join(', ')
}

/** Sums the scene up in words, for players who cannot see it. */
function summarize(round: Round): { key: string, text: string }[] {
  const { inLoop, next } = round.waiting(PEOPLE_AHEAD)
  const list = (riders: typeof inLoop): string => riders.map((rider) => t(RIDER_NAMES[rider])).join(', ')
  const parked = round.state.vehicles.flatMap(({ color, kind, riders, status }, id) => (status === 'parked'
    ? [{ key: String(id), text: t(':vehicle: :count of :seats seats taken', { vehicle: [t(KIND_NAMES[kind]), ...(color ? [t(COLOR_NAMES[color])] : [])].join(', '), count: riders.length, seats: VEHICLES[kind].seats }) }]
    : []))
  return [
    ...(inLoop.length ? [{ key: 'loop', text: round.level.boarding === 'strict' ? t('At the front of the line: :people', { people: list(inLoop) }) : t('In the loop: :people', { people: list(inLoop) }) }] : []),
    ...(next.length ? [{ key: 'next', text: t('Next in line: :people', { people: list(next) }) }] : []),
    ...parked,
    ...round.state.repairs.map(({ vehicle }) => ({ key: `repair ${vehicle}`, text: t('The repair truck is using a space.') })),
  ]
}

export function ParkingScene({ marks, round, sign, onReady, showBlocker, showHint, visual }: Props): ReactElement {
  const hostRef = useRef<HTMLDivElement>(null)
  const viewRef = useRef<ParkingView | null>(null)
  const focusedRef = useRef<number | null>(null)
  const buttonsRef = useRef(new Map<number, HTMLButtonElement>())
  const [lost, setLost] = useState(false)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [locate, setLocate] = useState<((vehicle: Vehicle) => { x: number, y: number }) | null>(null)
  const [current, setCurrent] = useState<number | null>(null)
  const { blocker, ending, moves } = useSyncExternalStore(round.watch, () => round.status)

  const drawFrame = useEffectEvent((view: ParkingView, seconds: number) => {
    round.step(seconds)
    view.draw(round, { marks, focused: focusedRef.current, sign, price: formatNumber })
  })
  const lastSentRef = useRef({ x: 0, y: 0, time: -Infinity })
  const tapAt = useEffectEvent((x: number, y: number, time: number) => {
    // The second half of a double tap must not send the neighbor of a vehicle that just left.
    const last = lastSentRef.current
    if (time - last.time < DOUBLE_TAP.milliseconds && Math.hypot(x - last.x, y - last.y) < DOUBLE_TAP.pixels) return
    const picked = viewRef.current?.pick(x, y)
    if (picked?.type === 'space') round.unlock(picked.id)
    if (picked?.type !== 'vehicle') return
    round.tap(picked.id)
    if (round.state.vehicles[picked.id]!.status !== 'lot') lastSentRef.current = { x, y, time }
  })

  useEffect(() => {
    const host = hostRef.current
    if (!host || failed) return
    onReady(false)
    if (visual) resetParkingPickupVisualReadiness()
    let view: ParkingView
    try {
      view = createParkingView()
    } catch (error) {
      console.error('Unable to start the parking lot.', error)
      queueMicrotask(() => setFailed(true))
      return
    }
    viewRef.current = view
    const { canvas } = view
    canvas.setAttribute('aria-hidden', 'true')
    // Two thumbs tapping in turn would otherwise zoom the page, and the browser then drops the taps.
    canvas.className = 'block size-full touch-none'
    host.prepend(canvas)

    const resize = (): void => {
      view.resize(host.clientWidth, host.clientHeight, INSETS)
      // A new function each time, so the buttons follow the picture.
      setLocate(() => (vehicle: Vehicle) => view.project(vehicle, 0.5))
    }
    const observer = new ResizeObserver(resize)
    observer.observe(host)
    resize()

    const tap = (event: PointerEvent): void => {
      // Every finger counts, so two thumbs can tap in turn without waiting for each other.
      if (event.button !== 0 || viewRef.current !== view) return
      const bounds = canvas.getBoundingClientRect()
      tapAt(event.clientX - bounds.left, event.clientY - bounds.top, event.timeStamp)
    }
    canvas.addEventListener('pointerdown', tap)

    let draws = 0
    let frame = 0
    let last: number | null = null
    const animate = (now: number): void => {
      const seconds = last === null ? 0 : Math.min(0.05, (now - last) / 1000)
      last = now
      drawFrame(view, seconds)
      if (visual && ++draws === 2) {
        markParkingPickupVisualReady({ frameCount: draws, level: visual.level ?? 1, renderedAt: now, seed: visual.seed })
      }
      frame = requestAnimationFrame(animate)
    }
    frame = requestAnimationFrame(animate)
    onReady(true)

    const detach = attachContextLossHandlers(canvas, {
      onLost: () => {
        cancelAnimationFrame(frame)
        viewRef.current = null
        setLost(true)
        onReady(false)
      },
      onRestored: () => {
        setLost(false)
        setAttempt((count) => count + 1)
      },
    })

    return () => {
      detach()
      cancelAnimationFrame(frame)
      canvas.removeEventListener('pointerdown', tap)
      observer.disconnect()
      viewRef.current = null
      view.dispose()
    }
  }, [attempt, failed, onReady, visual])

  // Coins float up from a vehicle as it leaves. The count in the corner says the same in text.
  useEffect(() => round.listen((event) => {
    const host = hostRef.current
    const view = viewRef.current
    if (event.type !== 'paid' || !host || !view) return
    const { x, y } = view.project(round.playback.vehicles[event.vehicle]!, 1.4)
    const label = document.createElement('span')
    label.className = 'parking-pickup-coins'
    label.setAttribute('aria-hidden', 'true')
    label.textContent = `+${formatNumber(event.coins)}`
    label.style.left = `${x}px`
    label.style.top = `${y}px`
    label.onanimationend = () => label.remove()
    host.append(label)
  }), [round])

  const choices = useMemo(() => round.state.vehicles
    .flatMap((vehicle, id) => (vehicle.status === 'lot' ? [{ id, vehicle }] : []))
    .sort(byPlace),
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the round changes in place and counts its moves
  [round, moves])
  const slots = useMemo(() => round.state.vehicles.map((vehicle, id) => ({ id, vehicle })).sort(byPlace),
  // eslint-disable-next-line react-hooks/exhaustive-deps -- as above
  [round, moves])
  const tabStop = choices.some(({ id }) => id === current) ? current : choices[0]?.id ?? null

  // Closing an end card would otherwise leave keyboard players at the top of the page.
  const focusLot = useEffectEvent(() => {
    if (document.activeElement === document.body && tabStop !== null) buttonsRef.current.get(tabStop)?.focus({ preventScroll: true })
  })
  const endedRef = useRef(false)
  useEffect(() => {
    if (endedRef.current && !ending) focusLot()
    endedRef.current = ending !== null
  }, [ending])

  const move = useCallback((event: KeyboardEvent, id: number) => {
    const way = ARROWS[event.key]
    if (!way) return
    event.preventDefault()
    const to = neighbor(round.state.vehicles[id]!, choices, way)
    if (to !== null) buttonsRef.current.get(to)?.focus()
  }, [choices, round])

  /** Keeps keyboard players in the lot when the vehicle they sent leaves it. */
  const touchedRef = useRef(-Infinity)
  const choose = (id: number): void => {
    const here = round.state.vehicles[id]!
    round.tap(id)
    if (round.state.vehicles[id]!.status === 'lot') return
    const left = choices.filter((choice) => round.state.vehicles[choice.id]!.status === 'lot')
    const nearest = left.sort((a, b) => Math.hypot(a.vehicle.x - here.x, a.vehicle.z - here.z) - Math.hypot(b.vehicle.x - here.x, b.vehicle.z - here.z))[0]
    if (nearest) buttonsRef.current.get(nearest.id)?.focus({ preventScroll: true })
  }

  if (failed) {
    return (
      <div className="flex h-full flex-col items-center justify-center-safe gap-4 overflow-y-auto bg-slate-800 px-6 py-4 text-center [&_p]:text-white">
        <div role="alert">
          <h2 className="text-xl font-bold">{t('Graphics unavailable')}</h2>
          <p>{t('The parking lot could not start. Your level is paused.')}</p>
        </div>
        <button
          className="min-h-11 rounded-lg bg-white px-5 font-bold text-slate-950"
          type="button"
          onClick={() => {
            setFailed(false)
            setAttempt((count) => count + 1)
          }}
        >
          {t('Try again')}
        </button>
      </div>
    )
  }

  const hint = showHint && moves === 0 && choices.length === round.state.vehicles.length && !round.status.towing && !ending
    ? round.state.vehicles[round.level.solution[0]!]
    : showBlocker && blocker !== null ? round.state.vehicles[blocker] : null

  return (
    <div className="parking-field relative h-full min-h-0 w-full overflow-hidden">
      <div ref={hostRef} className="relative h-full min-w-0 overflow-hidden" data-testid="parking-scene">
        {lost && (
          <button
            className="absolute inset-x-4 top-1/2 z-20 min-h-11 rounded-lg bg-white font-bold text-slate-950"
            type="button"
            onClick={() => { setLost(false); setAttempt((count) => count + 1) }}
          >
            {t('Try again')}
          </button>
        )}
        <TapHint position={hint && locate && !lost ? locate(hint) : null} />
      </div>
      <div className="parking-choices" inert={lost} aria-describedby="parking-pickup-scene" aria-label={t('Vehicles in the lot')} role="group">
        {slots.map(({ id, vehicle }) => {
          if (vehicle.status !== 'lot') return <span key={id} aria-hidden="true" className="parking-choice-gap" />
          const at = locate?.(vehicle)
          const clear = pathIsClear(round.state, id)
          const color = vehicle.tarp ? null : vehicle.color
          const paint = vehiclePaint(vehicle.kind, color, vehicle.tarp)
          return (
            <button
              key={id}
              data-vehicle={id}
              ref={(button) => {
                if (button) buttonsRef.current.set(id, button)
                else buttonsRef.current.delete(id)
              }}
              // In landscape the same keyboard buttons become a scrollable touch list.
              className="parking-choice pointer-events-none absolute rounded-lg opacity-0"
              style={{ width: TARGET, height: TARGET, left: (at?.x ?? 0) - TARGET / 2, top: (at?.y ?? 0) - TARGET / 2 }}
              tabIndex={id === tabStop ? 0 : -1}
              type="button"
              onBlur={() => { focusedRef.current = null }}
              onClick={(event) => { if (event.timeStamp - touchedRef.current > CLICK_AFTER_TOUCH) choose(id) }}
              // Browsers send no click when a second finger is down, so a touch counts as it lifts.
              onPointerUp={(event) => {
                if (event.pointerType !== 'touch') return
                touchedRef.current = event.timeStamp
                choose(id)
              }}
              onFocus={(event) => {
                setCurrent(id)
                focusedRef.current = event.currentTarget.matches(':focus-visible') ? id : null
              }}
              onKeyDown={(event) => move(event, id)}
            >
              <span className="parking-choice-label" aria-hidden="true" style={{ borderColor: `#${paint.toString(16).padStart(6, '0')}` }}>
                <span className="flex items-center justify-center gap-0.5">
                  <ArrowRight className="size-4" style={{ transform: `rotate(${vehicle.angle}deg)` }} />
                  {!clear && <Lock className="size-3" />}
                  {vehicle.breakdown !== undefined && (repairOf(round.state, id) ? <Wrench className="size-3" /> : <TriangleAlert className="size-3" />)}
                  <UserRound className="size-3" />
                  {VEHICLES[vehicle.kind].seats}
                </span>
                {vehicle.tarp ? <EyeOff className="mx-auto size-4" /> : color ? t(COLOR_NAMES[color]) : t(KIND_NAMES[vehicle.kind])}
              </span>
              <span className="sr-only">{describe(round, id, clear)}</span>
            </button>
          )
        })}
      </div>
      <div className="sr-only" id="parking-pickup-scene">
        {summarize(round).map(({ key, text }) => <p key={key}>{text}</p>)}
      </div>
    </div>
  )
}
