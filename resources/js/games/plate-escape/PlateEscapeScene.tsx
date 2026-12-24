import { type ReactElement, useEffect, useLayoutEffect, useRef } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

import { t } from '@/i18n/translate'

import { cordPoints, createCord, createPulleys, placeCord } from './counterweight'
import { dialAngle } from './dial'
import { bearingLock, type PuzzleState, screwLock } from './engine'
import { coverStandoff, createPlateMesh, createStage, decoratePlate, plateOutline, plateQuaternion, screwAnchorOn, throughShafts } from './houseGeometry'
import { COLORS, getLevel, heldPlates, type ScrewColor } from './level'
import { FADE_SECONDS, FALL_SECONDS, fallPose, HINGE_SECONDS, hingePose, nextRotorSpeed, outlinedPlates, RAIL_SECONDS, railPose, restingPose, ROTOR_IDLE_SECONDS, rotorPose } from './plateMotion'
import { disposeScene, safely } from './sceneResources'
import { SCREW_MARKS } from './screwMarks'
import { facesCamera, ORBIT_POLAR, traceScrew } from './screwVisibility'
import { STAGES } from './stage'

export interface ScrewTarget {
  id: string
  x: number
  y: number
  coveredBy?: string | undefined
  /** The part resting on this plate, which keeps its last screw in place. */
  holdsUp?: string | undefined
}
export interface ViewCommand { action: 'left' | 'right' | 'reset', sequence: number }
/** A part starts to fall, a hinged panel swings open, a shutter drops down its rail, or a part lands or splashes. */
export type PlateEvent = 'fall' | 'swing' | 'slide' | 'land' | 'splash'
interface Props {
  state: PuzzleState
  view: ViewCommand
  /** The player's Motion setting; turning parts also stay still under reduced motion. */
  motion: boolean
  onTargets: (targets: ScrewTarget[]) => void
  onError: (message: string) => void
  onReady: () => void
  onPlateEvent?: (event: PlateEvent) => void
}

const UP = new THREE.Vector3(0, 1, 0)
const NORMAL = new THREE.Vector3(0, 0, 1)

export function PlateEscapeScene({ state, view, motion, onTargets, onError, onReady, onPlateEvent }: Props): ReactElement {
  const level = getLevel(state.level)
  const { plates: PLATES, screws: SCREWS } = level
  const hostRef = useRef<HTMLDivElement>(null)
  const latestRef = useRef({ state, motion, onTargets, onError, onReady, onPlateEvent })
  const commandRef = useRef<((action: ViewCommand['action']) => void) | null>(null)
  useLayoutEffect(() => { latestRef.current = { state, motion, onTargets, onError, onReady, onPlateEvent } }, [state, motion, onTargets, onError, onReady, onPlateEvent])
  useEffect(() => { commandRef.current?.(view.action) }, [view])

  useEffect(() => {
    const container = hostRef.current
    if (!container) return
    let graphics: THREE.WebGLRenderer | undefined
    let orbitControls: OrbitControls | undefined
    let observer: ResizeObserver | undefined
    let frame = 0
    let disposed = false
    let ready = false
    let reconstructing = true
    let sceneResources: THREE.Scene | undefined
    const listeners = new AbortController()
    function cleanup(): void {
      if (disposed) return
      disposed = true
      safely(() => cancelAnimationFrame(frame))
      safely(() => observer?.disconnect())
      safely(() => listeners.abort())
      safely(() => orbitControls?.dispose())
      commandRef.current = null
      if (sceneResources) disposeScene(sceneResources)
      safely(() => graphics?.dispose())
      safely(() => graphics?.forceContextLoss())
      safely(() => graphics?.domElement.remove())
    }
    function fail(): void {
      if (disposed) return
      cleanup()
      latestRef.current.onTargets([])
      latestRef.current.onError(t('The 3D view is unavailable. Retry graphics to continue this puzzle.'))
    }
    try {
      const scene = new THREE.Scene()
      sceneResources = scene
      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
      graphics = renderer
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5))
      renderer.setClearColor(0, 0)
      renderer.shadowMap.enabled = true
      renderer.shadowMap.type = THREE.PCFSoftShadowMap
      renderer.shadowMap.autoUpdate = false
      renderer.domElement.setAttribute('aria-label', 'Rotatable plate assembly. Drag to turn; use the labeled screw buttons to unscrew.')
      renderer.domElement.style.touchAction = 'none'
      container.appendChild(renderer.domElement)
      const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100)
      const stage = level.stage ?? 'garden'
      const target = new THREE.Vector3().fromArray(STAGES[stage].target)
      const distance = STAGES[stage].distance ?? 1
      camera.position.set(6.4, 4.1, 10).multiplyScalar(distance).add(target)
      const controls = new OrbitControls(camera, renderer.domElement)
      orbitControls = controls
      controls.target.copy(target)
      controls.enablePan = false
      controls.enableDamping = true
      controls.rotateSpeed = 0.65
      controls.minDistance = 10 * distance
      controls.maxDistance = 16 * distance
      controls.minPolarAngle = ORBIT_POLAR[0]
      controls.maxPolarAngle = ORBIT_POLAR[1]
      controls.update()
      controls.saveState()
      commandRef.current = (action) => {
        if (disposed || !ready) return
        try {
          // Explicit view commands must stop the preceding drag's damping delta.
          controls.enableDamping = false
          controls.update()
          controls.enableDamping = true
          if (action === 'reset') controls.reset()
          else {
            const offset = camera.position.clone().sub(controls.target)
            offset.applyAxisAngle(UP, action === 'left' ? -Math.PI / 4 : Math.PI / 4)
            camera.position.copy(controls.target).add(offset)
          }
          controls.update()
        } catch { fail() }
      }
      scene.add(new THREE.HemisphereLight(0xffffff, 0xa5a2b6, 2.4))
      const light = new THREE.DirectionalLight(0xffffff, 3)
      light.position.set(4, 8, 7)
      light.castShadow = true
      light.shadow.mapSize.set(512, 512)
      light.shadow.camera.left = -6
      light.shadow.camera.right = 6
      light.shadow.camera.top = 6
      light.shadow.camera.bottom = -6
      light.shadow.camera.near = 1
      light.shadow.camera.far = 24
      light.shadow.camera.updateProjectionMatrix()
      light.shadow.bias = -0.0008
      light.shadow.normalBias = 0.03
      scene.add(light)
      const rim = new THREE.DirectionalLight(0xe1eaff, 2)
      rim.position.set(-5, 1, -5)
      scene.add(rim)

      const assembly = new THREE.Group()
      scene.add(assembly)
      const plateGroups = new Map<string, THREE.Group>()
      const screwGroups = new Map<string, THREE.Group>()
      const garden = createStage(level)
      scene.add(garden)
      const hitObjects: THREE.Object3D[] = [garden]
      const plateFrames = new Map(PLATES.map((plate) => [plate.id, plateQuaternion(plate)]))
      for (const plate of PLATES) {
        const group = new THREE.Group()
        group.position.fromArray(plate.position)
        group.quaternion.copy(plateFrames.get(plate.id)!)
        assembly.add(group)
        plateGroups.set(plate.id, group)
        const screws = SCREWS.filter((screw) => screw.plate === plate.id)
        const mesh = createPlateMesh(plate, screws)
        group.add(mesh)
        group.add(decoratePlate(plate, coverStandoff(plate, PLATES), screws, level.id))
        for (const shaft of throughShafts(plate, SCREWS, PLATES)) group.add(shaft)
        hitObjects.push(group)
        for (const screw of screws) {
          const screwGroup = makeScrew(COLORS[screw.color].hex, screw.color)
          screwGroup.position.set(screw.position[0], screw.position[1], 0.18)
          screwGroup.userData.screwId = screw.id
          group.add(screwGroup)
          screwGroups.set(screw.id, screwGroup)
        }
      }
      // A dashed outline shows where each captive cover will come to rest before it is freed, where each
      // part a counterweight drives will open to, and where the weight itself will hang.
      const landings = new Map<string, THREE.LineLoop>()
      for (const plate of outlinedPlates(level)) {
        const pose = restingPose(plate, new THREE.Vector3().fromArray(plate.position), plateFrames.get(plate.id)!)
        const points = plateOutline(plate).getPoints(12).map((point) => new THREE.Vector3(point.x, point.y, 0.15))
        const loop = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineDashedMaterial({ color: '#fff8e6', dashSize: 0.12, gapSize: 0.08, transparent: true, opacity: 0.85 }))
        loop.computeLineDistances()
        loop.position.copy(pose.position)
        loop.quaternion.copy(pose.quaternion)
        loop.raycast = () => {}
        loop.userData.landing = plate.id
        assembly.add(loop)
        landings.set(plate.id, loop)
      }
      // Each counterweight's cord runs from the weight over pulleys on the host to the part it drives.
      const cords = PLATES.filter((plate) => plate.drivenBy).map((driven) => {
        const host = PLATES.find((plate) => plate.id === driven.host)!
        plateGroups.get(host.id)!.add(createPulleys(driven, host, plateFrames.get(host.id)!))
        const cord = createCord((driven.cord?.length ?? 0) + 1)
        scene.add(cord)
        return { driven, weight: PLATES.find((plate) => plate.id === driven.drivenBy)!, cord }
      })

      // Every screw that pins a plate, including shared screws whose head is on another part,
      // and where each one crosses it.
      const plateScrews = new Map(PLATES.map((plate) => [plate.id, SCREWS.filter((screw) => heldPlates(screw).includes(plate.id))]))
      const anchors = new Map(PLATES.flatMap((plate) => plateScrews.get(plate.id)!.map((screw) => [`${screw.id}/${plate.id}`, screwAnchorOn(screw, plate, PLATES)] as const)))
      const rotor = level.rotor
      const rotorPlates = new Set(rotor?.plates ?? [])

      const resize = (): void => {
        if (disposed) return
        try {
          const width = Math.max(1, container.clientWidth)
          const height = Math.max(1, container.clientHeight)
          renderer.setSize(width, height)
          camera.aspect = width / height
          camera.updateProjectionMatrix()
        } catch { fail() }
      }
      observer = new ResizeObserver(resize)
      observer.observe(container)
      resize()
      if (disposed) return cleanup
      const lost = (event: Event): void => {
        event.preventDefault()
        fail()
      }
      renderer.domElement.addEventListener('webglcontextlost', lost, { signal: listeners.signal })
      const removedAt = new Map(latestRef.current.state.removed.map((id) => [id, performance.now() / 1000 - 60]))
      // A bearing wall stays square on its last screw; it starts to hang only once its load has gone.
      const bearingPlates = new Set<string>()
      const loadReleasedAt = new Map<string, number>()
      const falling = new Set<string>()
      const landed = new Set<string>()
      const faded = new Map<string, number>()
      const swung = new Set<string>()
      // Where each dial is drawn: it eases toward its stop, the short way round.
      const dialAngles = new Map<string, number>()
      const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
      // A rotor stops while the player reaches for the board: any press, drag, wheel, key or
      // mouse movement over it, or keyboard focus resting on a screw, and resumes once idle.
      const surface = container.parentElement ?? container
      let lastActivity = -Infinity
      const touched = (): void => { lastActivity = performance.now() / 1000 }
      const activity = ['pointerdown', 'pointermove', 'wheel', 'focusin', 'keydown'] as const
      for (const type of activity) surface.addEventListener(type, touched, { passive: true, signal: listeners.signal })
      const aiming = (): boolean => {
        const active = document.activeElement
        return active instanceof HTMLElement && active !== document.body && surface.contains(active) && active.matches(':focus-visible')
      }
      let rotorAngle = 0
      let rotorSpeed = 0
      let previousFrame = performance.now() / 1000
      // A turning part lets go at whatever angle it had reached.
      const releaseAngle = new Map<string, number>()
      const basePosition = new THREE.Vector3()
      const baseQuaternion = new THREE.Quaternion()
      // Materials are created per panel, so fading one part never touches another.
      const setOpacity = (group: THREE.Group, id: string, opacity: number): void => {
        if ((faded.get(id) ?? 1) === opacity) return
        faded.set(id, opacity)
        group.traverse((object) => {
          if (!(object instanceof THREE.Mesh || object instanceof THREE.LineSegments)) return
          for (const material of [object.material].flat() as THREE.Material[]) {
            material.userData.opacity ??= material.opacity
            material.userData.transparent ??= material.transparent
            const transparent = opacity < 1 || (material.userData.transparent as boolean)
            if (material.transparent !== transparent) material.needsUpdate = true
            material.transparent = transparent
            material.opacity = (material.userData.opacity as number) * opacity
          }
        })
      }
      const ray = new THREE.Raycaster()
      const world = new THREE.Vector3()
      const facing = new THREE.Vector3()
      const quaternion = new THREE.Quaternion()
      let previousRemoved: string[] = latestRef.current.state.removed
      let lastMotionAt = performance.now() / 1000
      let lastTargets = -1
      const animate = (): void => {
        if (disposed) return
        try {
          const now = performance.now() / 1000
          const removed = latestRef.current.state.removed
          if (previousRemoved.length !== removed.length || previousRemoved.some((id, index) => id !== removed[index])) lastMotionAt = now
          for (const id of previousRemoved) if (!removed.includes(id)) removedAt.delete(id)
          for (const id of removed) if (!removedAt.has(id)) removedAt.set(id, now)
          previousRemoved = removed
          const dt = Math.min(0.1, Math.max(0, now - previousFrame))
          previousFrame = now
          if (rotor) {
            const turning = !reduceMotion && latestRef.current.motion && now - lastActivity >= ROTOR_IDLE_SECONDS && !aiming()
            rotorSpeed = nextRotorSpeed(rotor, rotorSpeed, turning ? Math.PI * 2 / rotor.period : 0, dt)
            rotorAngle = (rotorAngle + rotorSpeed * dt) % (Math.PI * 2)
            if (rotorSpeed > 0) lastMotionAt = now
          }
          const remainingOn = (id: string): number => plateScrews.get(id)!.filter((screw) => !removed.includes(screw.id)).length
          const releasedAt = (id: string): number => Math.max(...plateScrews.get(id)!.map((screw) => removedAt.get(screw.id) ?? -Infinity))
          for (const plate of PLATES) {
            const group = plateGroups.get(plate.id)!
            const screws = plateScrews.get(plate.id)!
            const remaining = screws.filter((screw) => !removed.includes(screw.id))
            const latest = releasedAt(plate.id)
            if (remaining.length > 0) releaseAngle.delete(plate.id)
            else if (!releaseAngle.has(plate.id)) releaseAngle.set(plate.id, rotorAngle)
            basePosition.fromArray(plate.position)
            baseQuaternion.copy(plateFrames.get(plate.id)!)
            const turns = rotor !== undefined && rotorPlates.has(plate.id)
            if (turns) {
              const turned = rotorPose(rotor, basePosition, baseQuaternion, releaseAngle.get(plate.id) ?? rotorAngle)
              basePosition.copy(turned.position)
              baseQuaternion.copy(turned.quaternion)
            }
            let fall = 0
            const landing = landings.get(plate.id)
            if (plate.dial) {
              // A dial turns clockwise through its stops and comes away with its host.
              const target = dialAngle(plate.dial, latestRef.current.state.dials[plate.id] ?? 0)
              const shown = dialAngles.get(plate.id) ?? target
              const delta = Math.atan2(Math.sin(target - shown), Math.cos(target - shown))
              const angle = reduceMotion || Math.abs(delta) < 0.002 ? target : shown + delta * Math.min(1, dt * 14)
              if (angle !== shown) lastMotionAt = now
              dialAngles.set(plate.id, angle)
              group.position.copy(basePosition)
              group.quaternion.copy(baseQuaternion).multiply(quaternion.setFromAxisAngle(NORMAL, angle))
              if (remainingOn(plate.host!) === 0) fall = Math.max(0, now - releasedAt(plate.host!) - 0.45)
            } else if (plate.hinge || plate.rail) {
              // A captive panel swings open or drops down its rail and stays with its host; it falls only when the host does.
              // A part a counterweight drives opens the same way once the weight's last screw is out.
              const driver = plate.drivenBy
              const open = driver ? remainingOn(driver) === 0 : remaining.length === 0
              const since = driver ? releasedAt(driver) : latest
              const lasts = plate.hinge ? HINGE_SECONDS : RAIL_SECONDS
              if (landing) landing.visible = !open && remainingOn(plate.host!) > 0
              if (!open) swung.delete(plate.id)
              else if (!swung.has(plate.id)) {
                swung.add(plate.id)
                if (!reconstructing) latestRef.current.onPlateEvent?.(plate.hinge ? 'swing' : 'slide')
              }
              const settle = reduceMotion ? lasts : now - since
              const pose = !open ? { position: basePosition, quaternion: baseQuaternion }
                : plate.hinge ? hingePose(plate, basePosition, baseQuaternion, settle) : railPose(plate, basePosition, baseQuaternion, settle)
              if (open && now - since < lasts) lastMotionAt = now
              group.position.copy(pose.position)
              group.quaternion.copy(pose.quaternion)
              const host = plate.host
              if (host !== undefined && remainingOn(host) === 0) fall = Math.max(0, now - releasedAt(host) - 0.45)
            } else {
              const held = remaining.length === 1 && bearingLock(latestRef.current.state, plate.id, heldPlates(remaining[0]!)) !== null
              if (held) bearingPlates.add(plate.id)
              else if (bearingPlates.delete(plate.id)) loadReleasedAt.set(plate.id, now)
              const hangFrom = Math.max(latest, loadReleasedAt.get(plate.id) ?? -Infinity)
              // Turning parts hang from the hub rather than tilting about it.
              const pivot = held || turns ? undefined : remaining.length === 1 ? remaining[0]
                : remaining.length === 0 ? screws.find((screw) => removedAt.get(screw.id) === latest) : undefined
              const anchor = pivot ? anchors.get(`${pivot.id}/${plate.id}`)! : undefined
              // The unsupported side swings downward around the last screw, whichever
              // side it is on; a released plate keeps that tilt as it falls.
              const swing = anchor && anchor[0] > 0 ? 1 : -1
              const angle = anchor && Number.isFinite(hangFrom) ? swing * 0.3 * Math.min(1, Math.max(0, (now - hangFrom - 0.3) * 3)) : 0
              group.quaternion.copy(baseQuaternion).multiply(quaternion.setFromAxisAngle(NORMAL, angle))
              group.position.copy(basePosition)
              if (anchor) {
                const point = new THREE.Vector3(anchor[0], anchor[1], 0)
                group.position.add(point.clone().applyQuaternion(baseQuaternion)).sub(point.applyQuaternion(group.quaternion))
              }
              fall = remaining.length === 0 ? Math.max(0, now - latest - 0.45) : 0
            }
            if (fall > 0) {
              if (!falling.has(plate.id)) {
                falling.add(plate.id)
                if (!reconstructing) latestRef.current.onPlateEvent?.('fall')
              }
              const lasts = reduceMotion ? FADE_SECONDS : FALL_SECONDS
              // A part that has faded away needs no simulation, and its shadow stops refreshing.
              if (fall >= lasts) {
                group.visible = false
                continue
              }
              const pose = fallPose(plate, group.position, group.quaternion, reduceMotion ? 0 : fall, stage)
              group.position.copy(pose.position)
              group.quaternion.copy(pose.quaternion)
              if ((pose.grounded || pose.wet) && !landed.has(plate.id)) {
                landed.add(plate.id)
                if (!reconstructing) latestRef.current.onPlateEvent?.(pose.wet ? 'splash' : 'land')
              }
              setOpacity(group, plate.id, Math.min(1, (lasts - fall) / FADE_SECONDS))
              group.visible = true
              lastMotionAt = now
            } else {
              falling.delete(plate.id)
              landed.delete(plate.id)
              setOpacity(group, plate.id, 1)
              group.visible = true
            }
          }
          for (const { driven, weight, cord } of cords) {
            // The cord stays taut between the two parts while their host is on; it is not drawn once the host lets go.
            cord.visible = remainingOn(driven.host!) > 0
            if (!cord.visible) continue
            const from = plateGroups.get(weight.id)!
            const to = plateGroups.get(driven.id)!
            placeCord(cord, cordPoints(driven, weight, to, from, { driven: plateFrames.get(driven.id)!, weight: plateFrames.get(weight.id)! }))
          }
          for (const screw of SCREWS) {
            const group = screwGroups.get(screw.id)!
            const began = removedAt.get(screw.id)
            const progress = began === undefined ? 0 : Math.min(1, (now - began) / 0.45)
            group.visible = progress < 1
            group.position.z = 0.18 + progress * 0.7
            group.rotation.z = progress * Math.PI * 6
            group.scale.setScalar(1 - progress * 0.5)
          }
          controls.update()
          scene.updateMatrixWorld(true)
          camera.updateMatrixWorld(true)
          renderer.shadowMap.needsUpdate = now - lastMotionAt < 1.8
          renderer.render(scene, camera)
          if (disposed) return
          reconstructing = false
          if (now - lastTargets > 0.1) {
            lastTargets = now
            const targets: ScrewTarget[] = []
            for (const screw of SCREWS) {
              if (removed.includes(screw.id)) continue
              const group = screwGroups.get(screw.id)!
              group.getWorldPosition(world)
              group.getWorldQuaternion(quaternion)
              facing.copy(NORMAL).applyQuaternion(quaternion)
              if (!facesCamera(facing, camera.position.clone().sub(world).normalize())) continue
              const projected = world.clone().project(camera)
              if (Math.abs(projected.x) > 0.92 || Math.abs(projected.y) > 0.92 || projected.z > 1) continue
              ray.setFromCamera(new THREE.Vector2(projected.x, projected.y), camera)
              const sight = traceScrew(ray, hitObjects)
              if (sight?.screwId !== screw.id) continue
              const lock = screwLock(latestRef.current.state, screw)
              const locker = PLATES.find((plate) => plate.id === lock?.plate)
              targets.push({
                id: screw.id, x: (projected.x + 1) * container.clientWidth / 2, y: (1 - projected.y) * container.clientHeight / 2,
                coveredBy: lock?.kind === 'cover' || lock?.kind === 'dial' ? locker?.name : sight.coveredBy,
                holdsUp: lock?.kind === 'bearing' ? locker?.name : undefined,
              })
            }
            latestRef.current.onTargets(targets)
          }
          if (!ready) {
            ready = true
            latestRef.current.onReady()
          }
          if (!disposed) frame = requestAnimationFrame(animate)
        } catch { fail() }
      }
      animate()
    } catch { fail() }
    return cleanup
  }, [level, PLATES, SCREWS])
  return <div ref={hostRef} className="absolute inset-x-0 bottom-16 top-0" data-testid="plate-escape-scene" />
}

const HEAD_RADIUS = 0.245

function makeScrew(color: string, kind: ScrewColor): THREE.Group {
  const group = new THREE.Group()
  const metal = new THREE.MeshStandardMaterial({ color, metalness: 0.45, roughness: 0.27 })
  const head = new THREE.Mesh(new THREE.CylinderGeometry(HEAD_RADIUS, HEAD_RADIUS, 0.12, 24), metal)
  head.rotation.x = Math.PI / 2
  head.castShadow = true
  group.add(head)
  const washer = new THREE.Mesh(new THREE.TorusGeometry(0.265, 0.025, 6, 24), new THREE.MeshStandardMaterial({ color: '#f3e6cf', metalness: 0.45, roughness: 0.38 }))
  washer.position.z = -0.035
  group.add(washer)
  // The drive shape stands just proud of the head, matching the tray and storage icons.
  const mark = new THREE.Shape(SCREW_MARKS[kind].map(([x, y]) => new THREE.Vector2(x * HEAD_RADIUS, y * HEAD_RADIUS)))
  const drive = new THREE.Mesh(new THREE.ExtrudeGeometry(mark, { depth: 0.02, bevelEnabled: false }), new THREE.MeshStandardMaterial({ color: '#263747', roughness: 0.8 }))
  drive.position.z = 0.06
  drive.userData.mark = kind
  group.add(drive)
  return group
}
