import { type ReactElement, useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

import { t } from '@/i18n/translate'

import { gameToolbarReservedHeightPx } from '../_shared/GameControlPrimitives'
import { createHintPositionReporter } from '../_shared/hintPositionReporter'
import type { TapHintPosition } from '../_shared/TapHint'
import {
  CAR_COLORS,
  CAR_PATTERNS,
  type GameState,
  loopPassengerCapacity,
  type Passenger,
} from './gameEngine'
import { startBlockedCarAnimation } from './scene/animation/blockedCar'
import { animateBoardingPassengers, startBoardingPassengerAnimations } from './scene/animation/boardingPassengers'
import { startDepartingCarAnimations } from './scene/animation/departingCar'
import { animateMovingCars, retainPersistentMovingCars as retainPersistentMovingCarsImpl } from './scene/animation/movingCars'
import {
  animatePassengers,
  createPassengerEntryAnimation,
  notifyPassengerGate,
  type PassengerGateHold,
  setPassengerRenderHandleTransform,
} from './scene/animation/passengers'
import { createCarMesh } from './scene/builders/carMesh'
import { createField } from './scene/builders/field'
import { createGarage } from './scene/builders/garage'
import { createGround } from './scene/builders/ground'
import { createParkingRow } from './scene/builders/parkingRow'
import {
  createPassengerInstanceHandle,
  createPassengerInstancePools,
  passengerInstancePoolMeshes,
} from './scene/builders/passengerMesh'
import { createQueueTrack } from './scene/builders/queueTrack'
import {
  PASSENGER_LOOP_ENTRY_RETENTION_SECONDS,
  type PassengerLoopSlot,
  planPassengerLoopSlots,
} from './scene/passengerLoopSlots'
import { fitCameraToGameplayBounds, gameplayBoundsForState } from './scene/sceneCamera'
import {
  CAR_MOVE_SECONDS_PER_UNIT,
  MIN_CAR_MOVE_DURATION,
  PASSENGER_SPEED,
} from './scene/sceneConstants'
import {
  createParkingRoute,
  departureExitXForViewport,
  feederPassengerPosition,
  fieldPositionForCar,
  parkingSlotPosition,
  passengerGateCycle,
  passengerQueueLaneOffset,
  passengerSpacing,
  queueLayoutForState,
  queueVisualPosition,
  routeSegmentLengths,
} from './scene/sceneGeometry'
import type {
  BoardingPassengerRenderItem,
  MovingCarRenderItem,
  PassengerRenderItem,
} from './scene/sceneTypes'
import { clearGroup, disposeObject, findCarId } from './scene/threeUtils'
import {
  markParkingPickupVisualReady,
  type ParkingPickupVisualTestOptions,
  resetParkingPickupVisualReadiness,
} from './visualTestMode'

export { retainPersistentMovingCarsImpl as retainPersistentMovingCars }

export function selectFeederPassengersForRendering(feederPassengers: Passenger[]): Passenger[] {
  return feederPassengers
}

const PASSENGER_QUEUE_REFRESH_EPSILON_SECONDS = 0.03

export function passengerQueueRefreshAtForEntry(entry: NonNullable<PassengerRenderItem['entry']>): number {
  return entry.startedAt
    + Math.max(entry.duration, PASSENGER_LOOP_ENTRY_RETENTION_SECONDS)
    + PASSENGER_QUEUE_REFRESH_EPSILON_SECONDS
}

interface CarsSceneProps {
  blockedCarAttempt: { carId: string, nonce: number } | null
  colorblindMode: boolean
  hintCarId?: string | null
  state: GameState
  vipSelectionActive: boolean
  visualTestOptions?: ParkingPickupVisualTestOptions
  onCarClick: (carId: string) => void
  onHintPosition?: (position: TapHintPosition | null) => void
  onPassengerGate: (passengerId: string) => void
  onReadyChange?: (ready: boolean) => void
}

const VISUAL_TEST_STABLE_FRAME_COUNT = 3

export function CarsScene({
  blockedCarAttempt,
  colorblindMode,
  hintCarId = null,
  state,
  vipSelectionActive,
  visualTestOptions,
  onCarClick,
  onHintPosition,
  onPassengerGate,
  onReadyChange,
}: CarsSceneProps): ReactElement {
  const [graphicsFailed, setGraphicsFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const finishStartupRef = useRef<(() => void) | null>(null)
  const failGraphicsRef = useRef<(() => void) | null>(null)
  const [dynamicSceneRefreshKey, setDynamicSceneRefreshKey] = useState(0)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const sceneRef = useRef<THREE.Scene | null>(null)
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null)
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null)
  const contentRef = useRef<THREE.Group | null>(null)
  const staticGroupRef = useRef<THREE.Group | null>(null)
  const dynamicGroupRef = useRef<THREE.Group | null>(null)
  const staticSignatureRef = useRef<string>('')
  const effectsRef = useRef<THREE.Group | null>(null)
  const passengersRef = useRef<PassengerRenderItem[]>([])
  const gatePassengersRef = useRef<PassengerRenderItem[]>([])
  const passengerLoopSlotsRef = useRef<PassengerLoopSlot[]>([])
  const passengerOffsetsRef = useRef<Map<string, number>>(new Map())
  const passengerGateCyclesRef = useRef<Map<string, number>>(new Map())
  const passengerGateHoldsRef = useRef<Map<string, PassengerGateHold>>(new Map())
  const passengerQueueRefreshAtRef = useRef<number | null>(null)
  const feederPositionsRef = useRef<Map<string, THREE.Vector3>>(new Map())
  const loopEntriesRef = useRef<Map<string, NonNullable<PassengerRenderItem['entry']>>>(new Map())
  const boardingPassengersRef = useRef<BoardingPassengerRenderItem[]>([])
  const fieldCarMeshesRef = useRef<Map<string, THREE.Group>>(new Map())
  const movingCarsRef = useRef<MovingCarRenderItem[]>([])
  const onCarClickRef = useRef(onCarClick)
  const onPassengerGateRef = useRef(onPassengerGate)
  const hintCarIdRef = useRef(hintCarId)
  const onHintPositionRef = useRef(onHintPosition)
  const visualTestOptionsRef = useRef(visualTestOptions)
  const previousStateRef = useRef<GameState | null>(null)
  const stateRef = useRef(state)
  const passengerPhaseRef = useRef(0)
  const previousBlockedAttemptRef = useRef<number | null>(null)
  const previousLevelRef = useRef<number | null>(null)
  const rendererResizeRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    onCarClickRef.current = onCarClick
  }, [onCarClick])

  useEffect(() => {
    onPassengerGateRef.current = onPassengerGate
  }, [onPassengerGate])

  useEffect(() => {
    hintCarIdRef.current = hintCarId
  }, [hintCarId])

  useEffect(() => {
    onHintPositionRef.current = onHintPosition
  }, [onHintPosition])

  useEffect(() => {
    visualTestOptionsRef.current = visualTestOptions
  }, [visualTestOptions])

  useEffect(() => {
    stateRef.current = state
  }, [state])

  useEffect(() => {
    const container = containerRef.current
    if (!container) {
      return
    }

    let active = true
    let ready = false
    const disposals: (() => void)[] = []
    const cleanup = (): void => {
      if (!active) return
      active = false
      ready = false
      onReadyChange?.(false)
      for (const dispose of disposals.reverse()) {
        try {
          dispose()
        } catch {
          // Preserve recovery even if one resource cannot be released.
        }
      }
      sceneRef.current = null
      cameraRef.current = null
      rendererRef.current = null
      contentRef.current = null
      staticGroupRef.current = null
      dynamicGroupRef.current = null
      staticSignatureRef.current = ''
      effectsRef.current = null
      passengersRef.current = []
      gatePassengersRef.current = []
      passengerLoopSlotsRef.current = []
      boardingPassengersRef.current = []
      passengerGateHoldsRef.current.clear()
      passengerQueueRefreshAtRef.current = null
      fieldCarMeshesRef.current.clear()
      passengerGateCyclesRef.current.clear()
      movingCarsRef.current = []
      rendererResizeRef.current = null
      previousStateRef.current = null
      previousLevelRef.current = null
      previousBlockedAttemptRef.current = null
      passengerOffsetsRef.current.clear()
      feederPositionsRef.current.clear()
      loopEntriesRef.current.clear()
      passengerPhaseRef.current = 0
      finishStartupRef.current = null
      failGraphicsRef.current = null
    }
    const failGraphics = (): void => {
      if (!active) return
      cleanup()
      onHintPositionRef.current?.(null)
      setGraphicsFailed(true)
    }
    failGraphicsRef.current = failGraphics
    onReadyChange?.(false)
    setGraphicsFailed(false)
    try {
      const scene = new THREE.Scene()
      disposals.push(() => {
        disposeObject(scene)
        scene.clear()
      })
      scene.background = new THREE.Color('#dfe4ee')
      sceneRef.current = scene

      const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200)
      camera.position.set(0, 14.6, 4.2)
      camera.lookAt(0, 0, -3.6)
      cameraRef.current = camera

      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false })
      // Release scene, shadow and environment GPU resources before the renderer
      // clears Three's WebGLProperties, including after partial initialization.
      disposals.unshift(() => {
        try {
          renderer.dispose()
        } finally {
          renderer.domElement.remove()
        }
      })
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
      renderer.shadowMap.enabled = true
      renderer.shadowMap.type = THREE.PCFSoftShadowMap
      renderer.toneMapping = THREE.NeutralToneMapping
      renderer.toneMappingExposure = 1.0
      rendererRef.current = renderer
      container.appendChild(renderer.domElement)

      const pmrem = new THREE.PMREMGenerator(renderer)
      try {
        const room = new RoomEnvironment()
        try {
          const environment = pmrem.fromScene(room, 0.04)
          disposals.push(() => {
            scene.environment = null
            environment.dispose()
          })
          scene.environment = environment.texture
          scene.environmentIntensity = 0.35
        } finally {
          room.dispose()
        }
      } finally {
        pmrem.dispose()
      }

      const ambient = new THREE.HemisphereLight('#ffffff', '#cdd6e4', 0.72)
      scene.add(ambient)

      const sun = new THREE.DirectionalLight('#fff6e6', 0.85)
      sun.position.set(-5, 10, 5)
      sun.castShadow = true
      sun.shadow.mapSize.set(2048, 2048)
      scene.add(sun)

      const rim = new THREE.DirectionalLight('#dbeafe', 0.22)
      rim.position.set(5, 6, -4)
      scene.add(rim)

      const content = new THREE.Group()
      scene.add(content)
      contentRef.current = content

      const staticGroup = new THREE.Group()
      content.add(staticGroup)
      staticGroupRef.current = staticGroup

      const dynamicGroup = new THREE.Group()
      content.add(dynamicGroup)
      dynamicGroupRef.current = dynamicGroup

      const effects = new THREE.Group()
      scene.add(effects)
      effectsRef.current = effects

      const raycaster = new THREE.Raycaster()
      const pointer = new THREE.Vector2()

      const handlePointerDown = (event: PointerEvent): void => {
        if (!active || !ready) return
        const rect = renderer.domElement.getBoundingClientRect()
        pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
        pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1
        raycaster.setFromCamera(pointer, camera)

        const hits = raycaster.intersectObjects(content.children, true)
        for (const hit of hits) {
          const carId = findCarId(hit.object)
          if (carId) {
            onCarClickRef.current(carId)
            return
          }
        }
      }

      disposals.push(() => renderer.domElement.removeEventListener('pointerdown', handlePointerDown))
      renderer.domElement.addEventListener('pointerdown', handlePointerDown)

      const smViewportQuery = window.matchMedia('(min-width: 640px)')
      const viewSize = { width: 160, height: 160 }
      const resize = (): void => {
        if (!active) return
        viewSize.width = Math.max(160, container.clientWidth)
        viewSize.height = Math.max(160, container.clientHeight)
        renderer.setSize(viewSize.width, viewSize.height)
        fitCameraToGameplayBounds({
          camera,
          width: viewSize.width,
          height: viewSize.height,
          bounds: gameplayBoundsForState(stateRef.current, movingCarsRef.current),
          bottomPaddingPx: gameToolbarReservedHeightPx(smViewportQuery.matches),
        })
      }

      rendererResizeRef.current = resize
      const resizeObserver = new ResizeObserver(resize)
      disposals.push(() => resizeObserver.disconnect())
      resizeObserver.observe(container)
      resize()

      const visualTestEnabled = visualTestOptionsRef.current?.enabled === true
      if (visualTestEnabled) {
        resetParkingPickupVisualReadiness()
      }

      let frameId = 0
      disposals.push(() => window.cancelAnimationFrame(frameId))
      let renderedFrameCount = 0
      let visualReadyMarked = false
      const visualTestLevel = stateRef.current.level
      const visualTestSeed = visualTestOptionsRef.current?.seed ?? null
      const clock = new THREE.Clock()

      const hintProjection = new THREE.Vector3()
      const hintPositionReporter = createHintPositionReporter()
      const reportHintPosition = (): void => {
        let worldPosition: THREE.Vector3 | null = null
        const car = hintCarIdRef.current
          ? stateRef.current.cars.find((candidate) => candidate.id === hintCarIdRef.current)
          : undefined
        if (car && car.status === 'field') {
          hintProjection.copy(fieldPositionForCar(car))
          hintProjection.y += 0.2
          worldPosition = hintProjection
        }
        hintPositionReporter.report({
          camera,
          height: viewSize.height,
          onChange: onHintPositionRef.current,
          width: viewSize.width,
          worldPosition,
        })
      }
      const animate = (): void => {
        if (!active || !ready) return
        const delta = clock.getDelta()
        const elapsed = clock.elapsedTime
        const now = performance.now() / 1000
        passengerPhaseRef.current += delta * PASSENGER_SPEED
        animatePassengers(passengersRef.current, passengerPhaseRef.current, elapsed)
        animateBoardingPassengers(boardingPassengersRef.current, now)
        animateMovingCars(movingCarsRef.current, now)
        notifyPassengerGate(
          gatePassengersRef.current,
          passengerPhaseRef.current,
          passengerGateCyclesRef.current,
          stateRef.current,
          movingCarsRef.current,
          now,
          onPassengerGateRef.current,
          passengerGateHoldsRef.current,
        )
        if (passengerQueueRefreshAtRef.current !== null && now > passengerQueueRefreshAtRef.current) {
          passengerQueueRefreshAtRef.current = null
          setDynamicSceneRefreshKey((current) => current + 1)
        }
        reportHintPosition()
        renderer.render(scene, camera)
        renderedFrameCount += 1
        if (visualTestEnabled && !visualReadyMarked && renderedFrameCount >= VISUAL_TEST_STABLE_FRAME_COUNT) {
          visualReadyMarked = true
          markParkingPickupVisualReady({
            frameCount: renderedFrameCount,
            level: visualTestLevel,
            renderedAt: performance.now(),
            seed: visualTestSeed,
          })
        }

        if (visualTestEnabled && visualReadyMarked) {
          return
        }

        frameId = window.requestAnimationFrame(animate)
      }
      finishStartupRef.current = () => {
        if (!active || ready) return
        // Verify the populated board before allowing gameplay or boarding.
        renderer.render(scene, camera)
        ready = true
        onReadyChange?.(true)
        frameId = window.requestAnimationFrame(animate)
      }
    } catch {
      failGraphics()
    }

    return cleanup
  }, [attempt, onReadyChange])

  useEffect(() => {
    const staticGroup = staticGroupRef.current
    const dynamicGroup = dynamicGroupRef.current
    if (!staticGroup || !dynamicGroup) {
      return
    }

    try {
      if (previousLevelRef.current !== state.level) {
        passengerOffsetsRef.current.clear()
        passengerLoopSlotsRef.current = []
        passengerGateCyclesRef.current.clear()
        passengerGateHoldsRef.current.clear()
        passengerQueueRefreshAtRef.current = null
        feederPositionsRef.current.clear()
        loopEntriesRef.current.clear()
        boardingPassengersRef.current = []
        if (effectsRef.current) {
          clearGroup(effectsRef.current)
        }
        passengerPhaseRef.current = 0
        previousLevelRef.current = state.level
      }

      const effects = effectsRef.current
      movingCarsRef.current = retainSceneMovingCars(movingCarsRef.current, dynamicGroup, effects)

      if (previousStateRef.current?.level === state.level && effects) {
        const departureDelays = startBoardingPassengerAnimations(
          previousStateRef.current,
          state,
          passengerOffsetsRef.current,
          passengerPhaseRef.current,
          effects,
          boardingPassengersRef.current,
          colorblindMode,
        )
        startDepartingCarAnimations(
          previousStateRef.current,
          state,
          effects,
          movingCarsRef.current,
          departureDelays,
          colorblindMode,
          departureExitXForViewport(cameraRef.current),
        )
      }

      const nextSignature = staticSceneSignature(state)
      const previousStaticSignature = staticSignatureRef.current
      if (nextSignature !== previousStaticSignature) {
        clearGroup(staticGroup)
        buildStaticScene(staticGroup, state)
        staticSignatureRef.current = nextSignature
      }

      const retainedMeshes = new Set<THREE.Object3D>()
      const retainedFieldCarMeshes = new Map<string, THREE.Group>()
      for (const moving of movingCarsRef.current) {
        if (moving.movementKind === 'parking' && moving.mesh.parent === dynamicGroup) {
          retainedMeshes.add(moving.mesh)
        }
        if (moving.movementKind === 'blocked' && moving.carId && moving.mesh.parent === dynamicGroup) {
          retainedMeshes.add(moving.mesh)
          retainedFieldCarMeshes.set(moving.carId, moving.mesh as THREE.Group)
        }
        if (moving.movementKind === 'blocked-cause' && moving.carId && moving.mesh.parent === dynamicGroup) {
          retainedMeshes.add(moving.mesh)
          retainedFieldCarMeshes.set(moving.carId, moving.mesh as THREE.Group)
        }
      }

      const dynamicChildren = [...dynamicGroup.children]
      for (const child of dynamicChildren) {
        if (!retainedMeshes.has(child)) {
          dynamicGroup.remove(child)
          disposeObject(child)
        }
      }

      passengersRef.current = []
      gatePassengersRef.current = []
      fieldCarMeshesRef.current.clear()
      for (const [id, mesh] of retainedFieldCarMeshes) {
        fieldCarMeshesRef.current.set(id, mesh)
      }
      passengerQueueRefreshAtRef.current = buildDynamicScene(
        dynamicGroup,
        state,
        previousStateRef.current,
        passengersRef.current,
        gatePassengersRef.current,
        passengerLoopSlotsRef.current,
        passengerOffsetsRef.current,
        passengerGateCyclesRef.current,
        fieldCarMeshesRef.current,
        passengerPhaseRef.current,
        movingCarsRef.current,
        colorblindMode,
        feederPositionsRef.current,
        loopEntriesRef.current,
      )
      if (blockedCarAttempt && previousBlockedAttemptRef.current !== blockedCarAttempt.nonce) {
        const car = state.cars.find((candidate) => candidate.id === blockedCarAttempt.carId)
        const mesh = fieldCarMeshesRef.current.get(blockedCarAttempt.carId)
        if (car && mesh && effects) {
          startBlockedCarAnimation(car, state, mesh, movingCarsRef.current, effects)
        }
        previousBlockedAttemptRef.current = blockedCarAttempt.nonce
      }
      if (nextSignature !== previousStaticSignature) {
        rendererResizeRef.current?.()
      }
      previousStateRef.current = state
      finishStartupRef.current?.()
    } catch {
      failGraphicsRef.current?.()
    }
  }, [attempt, blockedCarAttempt, colorblindMode, dynamicSceneRefreshKey, onReadyChange, state])

  return (
    <div
      ref={containerRef}
      // The camera already reserves the standard toolbar height. Its extra lift
      // above the home indicator must also stay clear of the last row of cars.
      className="h-[calc(100%-env(safe-area-inset-bottom))] min-h-0 w-full overflow-hidden rounded-2xl border border-white/70 bg-slate-200 shadow-2xl shadow-slate-950/15 dark:border-white/10 dark:bg-slate-900 dark:shadow-slate-950/35"
      data-vip-selection={vipSelectionActive}
    >
      {graphicsFailed && (
        <div className="flex h-full flex-col items-center justify-center-safe gap-4 overflow-y-auto px-6 pb-28 pt-24 text-center">
          <div role="alert">
            <h2 className="text-xl font-bold">{t('Graphics unavailable')}</h2>
            <p>{t('The parking lot could not start. Your level is paused and your progress is kept.')}</p>
          </div>
          <button
            className="rounded-xl bg-indigo-600 px-4 py-3 font-bold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
            type="button"
            onClick={() => setAttempt((current) => current + 1)}
          >
            {t('Retry graphics')}
          </button>
        </div>
      )}
    </div>
  )
}

export function retainSceneMovingCars(
  cars: MovingCarRenderItem[],
  dynamicGroup: THREE.Group,
  effects: THREE.Group | null,
): MovingCarRenderItem[] {
  return cars.filter((car) => {
    if (car.removeOnComplete) {
      return Boolean(effects && car.mesh.parent === effects)
    }

    return car.mesh.parent === dynamicGroup
  })
}

function staticSceneSignature(state: GameState): string {
  const layout = queueLayoutForState(state)
  const slotKey = state.parkingSlots.map((slot) => `${slot.kind}:${slot.unlocked ? 1 : 0}`).join(',')

  return [
    state.level,
    state.boardWidth,
    state.boardHeight,
    layout.straightLength.toFixed(3),
    layout.capRadius.toFixed(3),
    slotKey,
  ].join('|')
}

function buildStaticScene(content: THREE.Group, state: GameState): void {
  content.add(createGround())
  content.add(createQueueTrack(state))
  content.add(createParkingRow(state))
  content.add(createField(state))
}

function buildDynamicScene(
  content: THREE.Group,
  state: GameState,
  previousState: GameState | null,
  passengers: PassengerRenderItem[],
  gatePassengers: PassengerRenderItem[],
  passengerLoopSlots: PassengerLoopSlot[],
  passengerOffsets: Map<string, number>,
  passengerGateCycles: Map<string, number>,
  fieldCarMeshes: Map<string, THREE.Group>,
  passengerPhase: number,
  movingCars: MovingCarRenderItem[],
  colorblindMode: boolean,
  feederPositions: Map<string, THREE.Vector3>,
  loopEntries: Map<string, NonNullable<PassengerRenderItem['entry']>>,
): number | null {
  const activeParkingCarIds = new Set(
    movingCars
      .filter((car) => car.movementKind === 'parking' && car.carId)
      .map((car) => car.carId as string),
  )
  const activeBlockedCarIds = new Set(
    movingCars
      .filter((car) => car.movementKind === 'blocked' && car.carId)
      .map((car) => car.carId as string),
  )

  for (const tunnel of state.tunnels) {
    if (tunnel.remaining > 0) {
      content.add(createGarage(tunnel.garagePosition.x, tunnel.garagePosition.y, tunnel.direction, tunnel.remaining))
    }
  }

  for (const slot of state.parkingSlots) {
    const car = slot.occupiedCarId ? state.cars.find((candidate) => candidate.id === slot.occupiedCarId) : null
    if (!car || activeParkingCarIds.has(car.id)) {
      continue
    }

    const target = parkingSlotPosition(slot.index, slot.kind)
    const mesh = createCarMesh(car, target, true, { colorblindMode })
    const previousCar = previousState?.cars.find((candidate) => candidate.id === car.id)
    if (previousCar?.status === 'field') {
      const route = createParkingRoute(previousCar, target)
      const segmentLengths = routeSegmentLengths(route)
      const totalLength = segmentLengths.reduce((total, length) => total + length, 0)
      const firstPoint = route[0]
      if (firstPoint) {
        mesh.position.copy(firstPoint.position)
        mesh.rotation.y = firstPoint.rotationY
      }
      movingCars.push({
        carId: previousCar.id,
        movementKind: 'parking',
        mesh,
        route,
        segmentLengths,
        totalLength,
        startedAt: performance.now() / 1000,
        duration: Math.max(MIN_CAR_MOVE_DURATION, totalLength * CAR_MOVE_SECONDS_PER_UNIT),
      })
    }
    content.add(mesh)
  }

  for (const car of state.cars) {
    if (car.status === 'field' && !activeBlockedCarIds.has(car.id) && !fieldCarMeshes.has(car.id)) {
      const mesh = createCarMesh(car, fieldPositionForCar(car), false, { colorblindMode })
      fieldCarMeshes.set(car.id, mesh)
      content.add(mesh)
    }
  }

  const queueLayout = queueLayoutForState(state)
  const passengerPools = createPassengerInstancePools(state.passengerQueue.length, { colorblindMode })
  for (const poolMesh of passengerInstancePoolMeshes(passengerPools)) {
    content.add(poolMesh)
  }
  const spacing = passengerSpacing()
  const now = performance.now() / 1000
  let nextPassengerQueueRefreshAt: number | null = null
  const loopPlan = planPassengerLoopSlots({
    capacity: loopPassengerCapacity(state),
    layout: queueLayout,
    now,
    passengers: state.passengerQueue,
    phase: passengerPhase,
    slots: passengerLoopSlots,
    spacing,
    speed: PASSENGER_SPEED,
  })
  passengerLoopSlots.splice(0, passengerLoopSlots.length, ...loopPlan.slots)
  const currentPassengerIds = new Set(state.passengerQueue.map((passenger) => passenger.id))
  for (const id of passengerOffsets.keys()) {
    if (!currentPassengerIds.has(id)) {
      passengerOffsets.delete(id)
      passengerGateCycles.delete(id)
    }
  }
  for (const id of loopEntries.keys()) {
    if (!currentPassengerIds.has(id)) {
      loopEntries.delete(id)
    }
  }

  for (const assignment of loopPlan.assignments) {
    const { entryStartedAt, offset, passenger, sourcePassengers } = assignment
    const laneOffset = passengerQueueLaneOffset(passenger.id)
    passengerOffsets.set(passenger.id, offset)
    if (!passengerGateCycles.has(passenger.id) || entryStartedAt !== null) {
      passengerGateCycles.set(passenger.id, passengerGateCycle(passengerPhase, offset, queueLayout))
    }
    // Loop passengers keep their slot (and offset) for life — boarding never re-indexes
    // them — so a passenger's `phase + offset` advances continuously. Its gate cycle is
    // therefore continuous and must NOT be reseeded; the crossing fires naturally as it
    // rolls up to the gate.

    const handle = createPassengerInstanceHandle(passengerPools, CAR_COLORS[passenger.color].hex, {
      colorblindMode,
      pattern: CAR_PATTERNS[passenger.color],
    })
    const position = queueVisualPosition(passengerPhase + offset, queueLayout, laneOffset)
    let entry: PassengerRenderItem['entry'] | null = null
    if (entryStartedAt !== null && sourcePassengers) {
      // `entryStartedAt` is when the empty slot reaches the feeder join — the moment
      // the walk-in should *finish*. Schedule the rebuild that releases the feeder
      // layout slot after the join plus the retention window.
      nextPassengerQueueRefreshAt = earlierRefreshAt(
        nextPassengerQueueRefreshAt,
        entryStartedAt + PASSENGER_LOOP_ENTRY_RETENTION_SECONDS + PASSENGER_QUEUE_REFRESH_EPSILON_SECONDS,
      )
      if (now < entryStartedAt) {
        // Reuse the in-flight entry across rebuilds (keyed by the same join time) so
        // a mid-walk rebuild never snaps the passenger back to the feeder; only its
        // live loop target moves.
        const existing = loopEntries.get(passenger.id)
        // Use the shared feeder layout (which lists every pending-entry passenger plus
        // the unassigned feeder) as the walk-in origin, so each pending passenger maps
        // to its own distinct feeder row. Per-passenger snapshots collapsed every
        // same-side pending entry to row 0, stacking them into a z-fight once the
        // single-file lanes removed the side-to-side jitter that used to mask it.
        entry = existing && Math.abs(existing.startedAt + existing.duration - entryStartedAt) < 1e-3
          ? existing
          : createPassengerEntryAnimation(passenger, loopPlan.feederLayoutPassengers, queueLayout, position, entryStartedAt)
        loopEntries.set(passenger.id, entry)
      } else {
        loopEntries.delete(passenger.id)
      }
    } else {
      // No shift animation: the phase pull-back keeps `phase + offset` invariant for
      // every remaining passenger, so a re-indexed passenger is already at its correct
      // world position and stays put. The gap simply opens at the gate and closes as
      // the loop rotates the next passenger up to it.
      loopEntries.delete(passenger.id)
    }
    if (entry) {
      setPassengerRenderHandleTransform(handle, entry.from, 0)
    } else {
      setPassengerRenderHandleTransform(handle, new THREE.Vector3(position.x, 0.12, position.z), 0)
    }
    const passengerRenderItem: PassengerRenderItem = {
      id: passenger.id,
      mesh: handle,
      offset,
      laneOffset,
      layout: queueLayout,
    }
    if (entry) {
      passengerRenderItem.entry = entry
    }
    passengers.push(passengerRenderItem)
    gatePassengers.push(passengerRenderItem)
  }

  const feederPassengers = selectFeederPassengersForRendering(loopPlan.feederPassengers)
  const feederLayoutPassengers = selectFeederPassengersForRendering(loopPlan.feederLayoutPassengers)
  const feederIds = new Set(feederPassengers.map((passenger) => passenger.id))
  for (const id of feederPositions.keys()) {
    if (!feederIds.has(id)) {
      feederPositions.delete(id)
    }
  }
  for (const passenger of feederPassengers) {
    const handle = createPassengerInstanceHandle(passengerPools, CAR_COLORS[passenger.color].hex, {
      colorblindMode,
      pattern: CAR_PATTERNS[passenger.color],
    })
    const target = feederPassengerPosition(passenger, feederLayoutPassengers, queueLayout)
    target.y = 0.1
    const previous = feederPositions.get(passenger.id)
    const fixedTarget = target.clone()
    const item: PassengerRenderItem = {
      id: passenger.id,
      mesh: handle,
      offset: 0,
      layout: queueLayout,
      fixedTarget,
    }
    if (previous && previous.distanceTo(target) > 0.01) {
      item.entry = {
        from: previous.clone(),
        startedAt: now,
        duration: 0.55,
      }
      setPassengerRenderHandleTransform(handle, previous, 0)
    } else {
      setPassengerRenderHandleTransform(handle, target, 0)
    }
    feederPositions.set(passenger.id, target.clone())
    passengers.push(item)
  }

  return nextPassengerQueueRefreshAt
}

function earlierRefreshAt(current: number | null, candidate: number): number {
  return current === null ? candidate : Math.min(current, candidate)
}
