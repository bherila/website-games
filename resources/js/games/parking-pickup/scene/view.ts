import * as THREE from 'three'

import { clearGroup, disposeObject } from '../../_shared/three/threeUtils'
import { canvasSizeForContainer } from '../../_shared/three/viewport'
import { footprint, garageBox, heading } from '../engine/geometry'
import { isBroken, repairOf } from '../engine/rules'
import { COLORS, type GameState, LOT, type RideColor, SIZES, STARTING_SPACES, UNLOCK_PRICES, VIP_SPACE } from '../engine/types'
import { DEPARTURE_LANE, type Point, SIDEWALK, SPACE_Z, spaceX, type Track } from '../play/layout'
import type { Playback, VehicleView } from '../play/playback'
import type { Round } from '../play/round'
import { capMark, chainGeometry, crownGeometry, garageGeometry, PAINT, personGeometries, repairTruckGeometry, roundedShape, SKIN, smokeGeometry, stationGeometry, treeGeometry, vehicleGeometry } from './models'

export type Picked = { type: 'vehicle' | 'space', id: number }

export interface Look {
  /** Adds a shape for each color. */
  marks: boolean
  focused: number | null
  /** The station sign. */
  sign: string
  price: (coins: number) => string
}

export interface ParkingView {
  canvas: HTMLCanvasElement
  /** `insets` keep the lot clear of the controls that lie over the canvas, in pixels. */
  resize: (width: number, height: number, insets: { top: number, bottom: number }) => void
  draw: (round: Round, look: Look) => void
  /** What a tap at this point of the canvas means. Near misses count. */
  pick: (x: number, y: number) => Picked | null
  /** Where a point above the ground appears on the canvas. */
  project: (point: Point, height: number) => { x: number, y: number }
  dispose: () => void
}

const UP = new THREE.Vector3(0, 1, 0)
const RADIANS = Math.PI / 180
const TILT = 61 * RADIANS
const DECAL_SCALE = 128
const FONT = "'Space Grotesk Variable', system-ui, sans-serif"

type Draw = (context: CanvasRenderingContext2D, width: number, height: number) => void

/** A flat picture on the ground, drawn in lot units. */
function decal(width: number, height: number, draw: Draw): THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> {
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width * DECAL_SCALE)
  canvas.height = Math.round(height * DECAL_SCALE)
  const context = canvas.getContext('2d')
  if (context) {
    context.scale(DECAL_SCALE, DECAL_SCALE)
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    draw(context, width, height)
  }
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map, transparent: true }))
  mesh.rotation.x = -Math.PI / 2
  return mesh
}

/** Shrinks text until it fits, since translations differ in length. */
function fitText(context: CanvasRenderingContext2D, text: string, size: number, width: number, x: number, y: number): void {
  // At lot scale these fonts are under 1px. Mobile Chromium can round every
  // letter advance to zero, so lay out the text in texture pixels instead.
  context.save()
  context.resetTransform()
  context.font = `700 ${size * DECAL_SCALE}px ${FONT}`
  context.fillText(text, x * DECAL_SCALE, y * DECAL_SCALE, width * DECAL_SCALE)
  context.restore()
}

function drawSpace(context: CanvasRenderingContext2D, width: number, height: number, space: number, open: boolean, next: boolean, price: string): void {
  const box = (inset: number, radius: number): void => {
    context.beginPath()
    context.roundRect(inset, inset, width - inset * 2, height - inset * 2, radius)
  }
  if (space === VIP_SPACE) {
    context.fillStyle = '#b3122e'
    box(0.05, 0.12)
    context.fill()
    context.strokeStyle = '#ffcb2e'
    context.lineWidth = 0.07
    box(0.13, 0.08)
    context.stroke()
    context.fillStyle = '#ffcb2e'
    fitText(context, 'VIP', 0.5, width - 0.35, width / 2, height / 2)
  } else if (open) {
    context.fillStyle = 'rgba(48,54,70,.42)'
    box(0.05, 0.1)
    context.fill()
    context.strokeStyle = '#fff'
    context.lineWidth = 0.075
    context.beginPath()
    context.moveTo(0.05, height - 0.03)
    context.lineTo(0.05, 0.06)
    context.lineTo(width - 0.05, 0.06)
    context.lineTo(width - 0.05, height - 0.03)
    context.stroke()
  } else {
    const ink = next ? '#1d2230' : '#d5dae6'
    context.fillStyle = next ? '#ffcb2e' : '#525a6d'
    box(0.06, 0.14)
    context.fill()
    context.strokeStyle = next ? ink : '#aab1c2'
    context.lineWidth = 0.05
    context.setLineDash([0.18, 0.12])
    box(0.14, 0.1)
    context.stroke()
    context.setLineDash([])
    context.strokeStyle = ink
    context.lineWidth = 0.09
    context.beginPath()
    context.arc(width / 2, 1.24, 0.17, Math.PI, 0)
    context.lineTo(width / 2 + 0.17, 1.42)
    context.moveTo(width / 2 - 0.17, 1.24)
    context.lineTo(width / 2 - 0.17, 1.42)
    context.stroke()
    context.fillStyle = ink
    context.beginPath()
    context.roundRect(width / 2 - 0.29, 1.38, 0.58, 0.44, 0.08)
    context.fill()
    fitText(context, price, 0.44, width - 0.4, width / 2, 2.2)
  }
}

/** What a vehicle with a breakdown says about itself, or null when it runs fine. */
type Trouble = { state: 'warned' | 'broken' | 'repair', moves: number }

function troubleOf(state: GameState, id: number): Trouble | null {
  const vehicle = state.vehicles[id]
  if (vehicle?.status !== 'lot' || vehicle.breakdown === undefined) return null
  const repair = repairOf(state, id)
  if (repair) return { state: 'repair', moves: repair.left }
  return { state: isBroken(vehicle) ? 'broken' : 'warned', moves: vehicle.breakdown }
}

/** A warning shows its countdown, a breakdown an exclamation mark, and a repair its countdown on blue. */
function drawTrouble(context: CanvasRenderingContext2D, size: number, { moves, state }: Trouble): void {
  const middle = size / 2
  context.lineJoin = 'round'
  context.lineWidth = 0.09
  context.strokeStyle = '#1d2230'
  context.fillStyle = state === 'repair' ? '#1557c8' : state === 'broken' ? '#e0202e' : '#ffcb2e'
  context.beginPath()
  if (state === 'repair') {
    context.arc(middle, middle, size * 0.42, 0, Math.PI * 2)
    context.strokeStyle = '#fff'
  } else {
    context.moveTo(middle, size * 0.08)
    context.lineTo(size * 0.95, size * 0.88)
    context.lineTo(size * 0.05, size * 0.88)
    context.closePath()
  }
  if (state === 'broken') context.strokeStyle = '#fff'
  context.fill()
  context.stroke()
  context.fillStyle = state === 'warned' ? '#1d2230' : '#fff'
  fitText(context, state === 'broken' ? '!' : String(moves), size * (state === 'repair' ? 0.6 : 0.52), size, middle, size * (state === 'repair' ? 0.54 : 0.63))
}

/** A small sky, baked once, so the paint picks up soft highlights. */
function bakeSky(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const sky = new THREE.Scene()
  sky.background = new THREE.Color(0xaebfd6)
  const panel = (width: number, height: number, position: [number, number, number], light: number): void => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ color: new THREE.Color(light, light, light), side: THREE.DoubleSide }))
    mesh.position.set(...position)
    mesh.lookAt(0, 0, 0)
    sky.add(mesh)
  }
  panel(6, 3, [0, 7, -3], 3.4)
  panel(3, 6, [-7, 4, 2], 1.8)
  panel(14, 14, [0, -6, 0], 0.45)
  const generator = new THREE.PMREMGenerator(renderer)
  const target = generator.fromScene(sky, 0.03)
  generator.dispose()
  disposeObject(sky)
  return target
}

const matte = (color: number): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color, roughness: 0.95 })

function buildGround(paint: THREE.Material): THREE.Group {
  const ground = new THREE.Group()
  const slab = (left: number, right: number, back: number, front: number, top: number, color: number): void => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(right - left, 0.2, front - back), matte(color))
    mesh.position.set((left + right) / 2, top - 0.1, (back + front) / 2)
    mesh.receiveShadow = true
    ground.add(mesh)
  }
  slab(-30, 30, SIDEWALK.front, 24, 0, 0x747b8c)
  slab(LOT.left - 0.08, LOT.right + 0.08, LOT.back - 0.08, LOT.front + 0.08, 0.008, 0x848b9c)
  slab(-30, 30, SIDEWALK.back, SIDEWALK.front, SIDEWALK.height, 0xefe6d3)
  slab(-30, 30, SIDEWALK.front - 0.13, SIDEWALK.front, SIDEWALK.height + 0.02, 0xffffff)
  slab(-30, 30, -30, SIDEWALK.back, 0.1, 0x8ccf72)

  const line = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.34 })
  const stripe = (x: number, z: number, width: number, depth: number): void => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), line)
    mesh.rotation.x = -Math.PI / 2
    mesh.position.set(x, 0.013, z)
    ground.add(mesh)
  }
  for (let index = 0; index < 7; index++) for (const z of [0.55, 5.75]) stripe(-3.9 + index * 1.3, z, 0.06, 3)
  stripe(0, 3.15, 8, 0.06)
  for (let x = -5; x <= 5; x++) stripe(x, DEPARTURE_LANE + 0.53, 0.5, 0.06)

  for (const [x, z, size] of [[-4.9, -11.66, 1], [-2.9, -11.6, 1.1], [3, -11.62, 1.1], [5, -11.6, 1]] as const) {
    const tree = new THREE.Mesh(treeGeometry(size), paint)
    tree.position.set(x, 0.1, z)
    tree.castShadow = true
    ground.add(tree)
  }
  const station = new THREE.Mesh(stationGeometry(), paint)
  station.position.set(0, 0.1, -12)
  station.scale.x = 0.76
  station.castShadow = true
  ground.add(station)
  return ground
}

/** The oval people walk, with grass inside and a gate toward the spaces. */
function buildTrack(track: Track): THREE.Group {
  const group = new THREE.Group()
  const oval = (offset: number): THREE.Shape => {
    const shape = new THREE.Shape()
    shape.absarc(track.half, 0, track.radius + offset, -Math.PI / 2, Math.PI / 2, false)
    shape.absarc(-track.half, 0, track.radius + offset, Math.PI / 2, Math.PI * 1.5, false)
    shape.closePath()
    return shape
  }
  const lay = (shape: THREE.Shape, color: number, y: number): void => {
    const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape, 24), matte(color))
    mesh.rotation.x = -Math.PI / 2
    mesh.position.set(track.x, y, track.z)
    mesh.receiveShadow = true
    group.add(mesh)
  }
  const band = oval(0.27)
  band.holes.push(oval(-0.27))
  lay(band, 0x8fb4ee, SIDEWALK.height + 0.008)
  lay(oval(-0.3), 0x8ccf72, SIDEWALK.height + 0.007)
  const gate = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.09), new THREE.MeshBasicMaterial({ color: 0x1557c8 }))
  gate.rotation.x = -Math.PI / 2
  gate.position.set(track.x, SIDEWALK.height + 0.03, track.z + track.radius + 0.3)
  group.add(gate)
  return group
}

/** A dark-edged white outline that stays visible on any ground. */
function focusRing(length: number, width: number): THREE.Group {
  const ring = new THREE.Group()
  const outline = (inner: number, outer: number, color: number, y: number): void => {
    const rectangle = (grow: number): THREE.Shape => {
      const x = length / 2 + grow
      const z = width / 2 + grow
      return roundedShape([[-x, -z, 0.2], [x, -z, 0.2], [x, z, 0.2], [-x, z, 0.2]])
    }
    const shape = rectangle(outer)
    shape.holes.push(rectangle(inner))
    const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape, 6), new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true }))
    mesh.rotation.x = -Math.PI / 2
    mesh.position.y = y
    mesh.renderOrder = 5
    ring.add(mesh)
  }
  outline(-0.02, 0.17, 0x10131c, 0.5)
  outline(0.02, 0.12, 0xffffff, 0.501)
  return ring
}

/** Throws when the browser cannot start WebGL. */
export function createParkingView(): ParkingView {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.toneMapping = THREE.NoToneMapping

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x747b8c)
  const sky = bakeSky(renderer)
  scene.environment = sky.texture
  scene.environmentIntensity = 0.38
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb7b3c9, 0.95))
  const sun = new THREE.DirectionalLight(0xfff3dc, 2.1)
  sun.position.set(-7, 17, -5)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.radius = 3
  sun.shadow.bias = -0.0004
  sun.shadow.normalBias = 0.03
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 45 })
  scene.add(sun)

  const camera = new THREE.PerspectiveCamera(27, 1, 1, 90)
  const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.02 })
  const cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 })
  scene.add(buildGround(paint))

  const signs = new THREE.Group()
  const spaces = new THREE.Group()
  const lot = new THREE.Group()
  const crowd = new THREE.Group()
  const trackGroup = new THREE.Group()
  const troubles = new THREE.Group()
  scene.add(signs, spaces, lot, crowd, trackGroup, troubles)

  const ringNext = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.38, 32), new THREE.MeshBasicMaterial({ color: 0x1557c8 }))
  ringNext.rotation.x = -Math.PI / 2
  scene.add(ringNext)

  const models = new Map<string, THREE.BufferGeometry>()
  const modelFor = (key: string, build: () => THREE.BufferGeometry): THREE.BufferGeometry => {
    let model = models.get(key)
    if (!model) {
      model = build()
      models.set(key, model)
    }
    return model
  }

  // What the current playback shows

  interface GarageMesh { group: THREE.Group, front: number, inside: number, label: THREE.Mesh | null }
  interface Cast {
    playback: Playback
    marks: boolean
    vehicles: THREE.Mesh[]
    garages: Map<number, GarageMesh>
    chains: { mesh: THREE.Mesh, leader: number, trailer: number }[]
    clothes: THREE.InstancedMesh
    faces: THREE.InstancedMesh
    crowns: THREE.InstancedMesh
    capMarks: Map<RideColor, THREE.InstancedMesh>
  }
  let cast: Cast | null = null
  const badges = new Map<number, { text: string, mesh: THREE.Mesh, smoke: THREE.Mesh[] }>()
  let spacesShown = ''
  let signShown = ''
  let ring: { id: number, group: THREE.Group } | null = null

  const instanced = (geometry: THREE.BufferGeometry, material: THREE.Material, count: number): THREE.InstancedMesh => {
    const mesh = new THREE.InstancedMesh(geometry, material, count)
    mesh.castShadow = true
    mesh.frustumCulled = false
    crowd.add(mesh)
    return mesh
  }

  /** Vehicle geometry is shared and cached, so removing a mesh must not dispose it. */
  function clearCast(): void {
    lot.clear()
    for (const garage of cast?.garages.values() ?? []) if (garage.label) disposeObject(garage.label)
    for (const mesh of crowd.children) (mesh as THREE.InstancedMesh).dispose()
    crowd.clear()
    if (ring) disposeObject(ring.group)
    ring?.group.removeFromParent()
    ring = null
    clearGroup(trackGroup)
    for (const id of [...badges.keys()]) dropBadge(id)
    cast = null
  }

  function addVehicle({ id }: VehicleView): THREE.Mesh {
    const mesh = new THREE.Mesh(undefined, paint)
    mesh.castShadow = true
    mesh.receiveShadow = true
    mesh.userData.vehicle = id
    lot.add(mesh)
    return mesh
  }

  function dropBadge(id: number): void {
    const badge = badges.get(id)
    if (!badge) return
    disposeObject(badge.mesh)
    for (const mesh of [badge.mesh, ...badge.smoke]) mesh.removeFromParent()
    badges.delete(id)
  }

  /** Floats a sign over every vehicle with a breakdown, and smoke over those that stand still. */
  function drawTroubles({ playback, state }: Round): void {
    for (const view of playback.vehicles) {
      const trouble = troubleOf(state, view.id)
      const text = trouble ? `${trouble.state} ${trouble.moves}` : ''
      let badge = badges.get(view.id)
      if (badge && badge.text !== text) {
        dropBadge(view.id)
        badge = undefined
      }
      if (!trouble) continue
      if (!badge) {
        const mesh = decal(1.15, 1.15, (context, width) => { drawTrouble(context, width, trouble) })
        mesh.renderOrder = 3
        const smoke = trouble.state === 'broken' ? [0, 1, 2].map(() => new THREE.Mesh(modelFor('smoke', smokeGeometry), haze)) : []
        troubles.add(mesh, ...smoke)
        badge = { text, mesh, smoke }
        badges.set(view.id, badge)
      }
      const { x, z } = heading(view.angle)
      const nose = SIZES[view.kind].length / 2 - 0.3
      badge.mesh.position.set(view.x - x * 0.1, 1.5 + view.lift, view.z - z * 0.1)
      // Each puff rises from the nose, grows, and starts over.
      badge.smoke.forEach((puff, index) => {
        const rise = (playback.clock * 0.55 + index / 3) % 1
        puff.position.set(view.x + x * nose + rise * 0.3, 0.7 + rise * 1.1, view.z + z * nose - rise * 0.2)
        puff.scale.setScalar((0.5 + rise * 0.9) * Math.min(1, (1 - rise) * 3))
      })
    }
  }

  function setCast(round: Round, marks: boolean): Cast {
    clearCast()
    const { playback, state } = round
    const vehicles = playback.vehicles.map(addVehicle)
    const chains = state.vehicles.flatMap(({ trailer }, leader) => {
      if (trailer === undefined) return []
      const mesh = new THREE.Mesh(modelFor('chain', chainGeometry), paint)
      mesh.castShadow = true
      lot.add(mesh)
      return [{ mesh, leader, trailer }]
    })
    const people = state.people.length
    const person = { clothes: modelFor('clothes', () => personGeometries().clothes), face: modelFor('face', () => personGeometries().face) }
    const capMarks = new Map<RideColor, THREE.InstancedMesh>()
    if (marks) for (const color of COLORS) if (state.people.includes(color)) capMarks.set(color, instanced(modelFor(`cap ${color}`, () => capMark(color)), cloth, people))
    if (playback.track) trackGroup.add(buildTrack(playback.track))
    cast = {
      playback,
      marks,
      vehicles,
      garages: new Map(),
      chains,
      clothes: instanced(person.clothes, cloth, people),
      faces: instanced(person.face, skin, people),
      crowns: instanced(modelFor('crown', crownGeometry), cloth, Math.max(1, state.people.filter((rider) => rider === 'vip').length)),
      capMarks,
    }
    return cast
  }
  const skin = matte(0xffffff)
  const haze = new THREE.MeshStandardMaterial({ color: 0x4c5261, roughness: 1, transparent: true, opacity: 0.55, depthWrite: false })

  function drawVehicles({ chains, marks, vehicles }: Cast, round: Round): void {
    const { playback, state } = round
    for (const view of playback.vehicles) {
      // A repair truck joins after the level has started.
      const mesh = vehicles[view.id] ??= addVehicle(view)
      mesh.visible = view.stage !== 'gone' && view.emerged > 0 && !(view.kind === 'truck' && view.stage === 'queued')
      if (!mesh.visible) continue
      const { kind } = view
      const { color = null, tarp = false } = state.vehicles[view.id] ?? {}
      mesh.geometry = kind === 'truck' ? modelFor('truck', repairTruckGeometry) : modelFor(`${view.kind} ${tarp ? 'tarp' : color} ${marks}`, () => vehicleGeometry(kind, color, { tarp, marks }))
      // A vehicle rolls out of its garage nose first, while its tail stays inside.
      const shown = 0.45 + view.emerged * 0.55
      const { x, z } = heading(view.angle)
      const back = SIZES[view.kind].length * (1 - shown) / 2
      mesh.scale.x = shown
      mesh.position.set(view.x - x * back, view.lift, view.z - z * back)
      mesh.rotation.set(view.lean * RADIANS, -view.angle * RADIANS, 0, 'YXZ')
    }
    for (const { leader, mesh, trailer } of chains) {
      const front = playback.vehicles[leader]!
      const behind = playback.vehicles[trailer]!
      const hooked = [front, behind].every(({ stage }) => stage === 'lot' || stage === 'queued')
      mesh.visible = hooked
      if (!hooked) continue
      const { x, z } = heading(front.angle)
      const back = SIZES[front.kind].length / 2 + 0.08
      mesh.position.set(front.x - x * back, 0, front.z - z * back)
      mesh.rotation.y = -front.angle * RADIANS
    }
  }

  function drawGarages({ garages }: Cast, playback: Playback): void {
    const standing = playback.garages
    for (const { front, inside } of standing) {
      const id = front.garage!
      let garage = garages.get(id)
      if (!garage) {
        const { angle, length, width, x, z } = garageBox(front)
        const group = new THREE.Group()
        const walls = new THREE.Mesh(modelFor(`garage ${length} ${width}`, () => garageGeometry(length, width)), paint)
        walls.castShadow = true
        walls.receiveShadow = true
        walls.rotation.y = -angle * RADIANS
        group.position.set(x, 0, z)
        group.add(walls)
        lot.add(group)
        garage = { group, front: front.id, inside: -1, label: null }
        garages.set(id, garage)
      }
      garage.front = front.id
      garage.group.children[0]!.userData.vehicle = front.id
      if (garage.inside !== inside) {
        garage.inside = inside
        if (garage.label) {
          disposeObject(garage.label)
          garage.label.removeFromParent()
        }
        garage.label = decal(0.9, 0.9, (context, width, height) => {
          context.fillStyle = '#fff'
          fitText(context, String(inside), 0.8, width, width / 2, height / 2 + 0.04)
        })
        garage.label.position.y = 1.35
        garage.group.add(garage.label)
      }
    }
    for (const [id, garage] of garages) garage.group.visible = standing.some(({ front }) => front.garage === id)
  }

  const matrix = new THREE.Matrix4()
  const position = new THREE.Vector3()
  const rotation = new THREE.Quaternion()
  const scale = new THREE.Vector3()
  const tint = new THREE.Color()

  function drawPeople({ capMarks, clothes, crowns, faces }: Cast, playback: Playback): void {
    let crowned = 0
    const marked = new Map<RideColor, number>()
    playback.crowd.forEach((person, index) => {
      position.set(person.x, person.y, person.z)
      rotation.setFromAxisAngle(UP, person.facing)
      matrix.compose(position, rotation, scale.setScalar(person.scale))
      clothes.setMatrixAt(index, matrix)
      clothes.setColorAt(index, tint.setHex(PAINT[person.rider]))
      faces.setMatrixAt(index, matrix)
      faces.setColorAt(index, tint.setHex(SKIN[person.person * 7 % SKIN.length]!))
      if (person.rider === 'vip') {
        position.y += 0.79 * person.scale
        crowns.setMatrixAt(crowned++, matrix.compose(position, rotation, scale))
        return
      }
      const mark = capMarks.get(person.rider)
      if (!mark) return
      const count = marked.get(person.rider) ?? 0
      // Shapes stay upright for the player, whichever way the person faces.
      mark.setMatrixAt(count, matrix.compose(position, rotation.identity(), scale))
      marked.set(person.rider, count + 1)
    })
    clothes.count = playback.crowd.length
    faces.count = playback.crowd.length
    crowns.count = crowned
    for (const [color, mark] of capMarks) mark.count = marked.get(color) ?? 0
    for (const mesh of [clothes, faces, crowns, ...capMarks.values()]) {
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
    ringNext.visible = playback.upNext !== null
    if (playback.upNext) ringNext.position.set(playback.upNext.x, SIDEWALK.height + 0.012, playback.upNext.z)
  }

  function drawSpaces(round: Round, look: Look): void {
    const key = `${round.state.unlocked} ${look.price(UNLOCK_PRICES[0])}`
    if (spacesShown === key) return
    spacesShown = key
    clearGroup(spaces)
    round.state.spaces.forEach(({ open }, space) => {
      const nth = space - 1 - STARTING_SPACES
      const mesh = decal(1.24, 3.42, (context, width, height) => { drawSpace(context, width, height, space, open, nth === round.state.unlocked, look.price(UNLOCK_PRICES[nth] ?? 0)) })
      mesh.position.set(spaceX(space), 0.016, SPACE_Z)
      mesh.userData.space = space
      spaces.add(mesh)
    })
  }

  function drawSign(text: string): void {
    if (signShown === text) return
    signShown = text
    clearGroup(signs)
    const sign = decal(3, 0.9, (context, width, height) => {
      context.fillStyle = '#fff'
      fitText(context, text, 0.66, width - 0.2, width / 2, height / 2 + 0.03)
    })
    sign.position.set(0, 1.55, -11.7)
    signs.add(sign)
  }

  function drawRing(view: VehicleView | undefined): void {
    if (ring && ring.id !== view?.id) {
      disposeObject(ring.group)
      ring.group.removeFromParent()
      ring = null
    }
    if (!view) return
    if (!ring) {
      const { length, width } = footprint(view)
      ring = { id: view.id, group: focusRing(length, width) }
      scene.add(ring.group)
    }
    ring.group.position.set(view.x, view.lift, view.z)
    ring.group.rotation.y = -view.angle * RADIANS
  }

  const size = { width: 1, height: 1 }
  const probe = new THREE.Vector3()
  const raycaster = new THREE.Raycaster()

  return {
    canvas: renderer.domElement,

    resize(width, height, insets) {
      Object.assign(size, canvasSizeForContainer(width, height))
      renderer.setSize(size.width, size.height)
      camera.aspect = size.width / size.height
      const top = insets.top / size.height
      const bottom = insets.bottom / size.height
      const corners = [new THREE.Vector3(-5.2, 0, 8.6), new THREE.Vector3(5.2, 0, 8.6), new THREE.Vector3(-5.25, 0.6, -10), new THREE.Vector3(5.25, 0.6, -10), new THREE.Vector3(0, 1.6, -12.4)]
      // Step back until everything fits between the controls, then slide the picture to sit between them.
      for (let distance = 20; distance < 90; distance += 0.25) {
        camera.position.set(0, Math.sin(TILT) * distance, Math.cos(TILT) * distance - 0.6)
        camera.lookAt(0, 0, -0.6)
        camera.updateMatrixWorld()
        camera.updateProjectionMatrix()
        const seen = corners.map((corner) => corner.clone().project(camera))
        const high = Math.max(...seen.map(({ y }) => y))
        const low = Math.min(...seen.map(({ y }) => y))
        if (Math.max(...seen.map(({ x }) => Math.abs(x))) > 0.985 || high - low > 2 - 2 * (top + bottom)) continue
        camera.projectionMatrix.elements[9]! -= bottom - top - (high + low) / 2
        camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
        break
      }
    },

    draw(round, look) {
      const { playback } = round
      const current = cast?.playback === playback && cast.marks === look.marks ? cast : setCast(round, look.marks)
      drawSpaces(round, look)
      drawSign(look.sign)
      drawVehicles(current, round)
      drawGarages(current, playback)
      drawTroubles(round)
      drawPeople(current, playback)
      drawRing(look.focused === null ? undefined : playback.vehicles[look.focused])
      renderer.render(scene, camera)
    },

    pick(x, y) {
      raycaster.setFromCamera(new THREE.Vector2(x / size.width * 2 - 1, 1 - y / size.height * 2), camera)
      const hit = raycaster.intersectObjects([lot, spaces], true).find(({ object }) => {
        for (let parent: THREE.Object3D | null = object; parent; parent = parent.parent) if (!parent.visible) return false
        const { space, vehicle } = object.userData as { space?: number, vehicle?: number }
        // Look through a vehicle that is only driving past, to the one the player is aiming at.
        return space !== undefined || (vehicle !== undefined && cast?.playback.vehicles[vehicle]?.stage !== 'moving')
      })
      if (hit?.object.userData.vehicle !== undefined) return { type: 'vehicle', id: hit.object.userData.vehicle as number }
      if (hit) return { type: 'space', id: hit.object.userData.space as number }
      // A finger is wider than the gaps between vehicles, so take the nearest one.
      const ground = raycaster.ray.intersectPlane(new THREE.Plane(UP, -0.5), probe)
      if (!ground || !cast) return null
      const near = cast.playback.vehicles
        .filter(({ stage }) => stage === 'lot')
        .map((view) => {
          const { x: along, z: across } = heading(view.angle)
          const { length, width } = SIZES[view.kind]
          const dx = ground.x - view.x
          const dz = ground.z - view.z
          return { id: view.id, distance: Math.hypot(Math.max(0, Math.abs(dx * along + dz * across) - length / 2), Math.max(0, Math.abs(dz * along - dx * across) - width / 2)) }
        })
        .sort((a, b) => a.distance - b.distance)[0]
      return near && near.distance < 0.35 ? { type: 'vehicle', id: near.id } : null
    },

    project(point, height) {
      probe.set(point.x, height, point.z).project(camera)
      return { x: (probe.x + 1) / 2 * size.width, y: (1 - probe.y) / 2 * size.height }
    },

    dispose() {
      clearCast()
      disposeObject(scene)
      for (const model of models.values()) model.dispose()
      for (const material of [paint, cloth, skin, haze]) material.dispose()
      sky.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      renderer.domElement.remove()
    },
  }
}
