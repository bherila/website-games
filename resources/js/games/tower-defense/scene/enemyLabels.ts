import * as THREE from 'three'

import { ENEMIES } from '../catalog'
import type { GameState } from '../gameTypes'

/** Screen-space labels stay legible through a pinch. Pool nodes between waves. */
export function enemyLabels(container: HTMLElement): (game: GameState, camera: THREE.Camera) => void {
  const projected = new THREE.Vector3()
  const labels: HTMLDivElement[] = []
  return (game, camera) => {
    const width = container.clientWidth
    const height = container.clientHeight
    let count = 0
    for (const enemy of game.enemies) {
      const ice = enemy.slowTimer > 0
      const burn = enemy.burnTimer > 0
      const poison = enemy.poisonTimer > 0
      if (enemy.hp >= enemy.maxHp && !ice && !burn && !poison) continue
      const altitude = (enemy.flying ? 0.95 : 0) + ENEMIES[enemy.kind].size * 2.6 + 0.3
      projected.set(enemy.x, altitude, enemy.y).project(camera)
      if (Math.abs(projected.x) > 1 || Math.abs(projected.y) > 1) continue
      let label = labels[count]
      if (!label) {
        label = document.createElement('div')
        label.className = 'absolute left-0 top-0 whitespace-nowrap rounded-md bg-slate-950/90 px-1 text-[11px] font-black leading-4 tabular-nums text-white'
        container.appendChild(label)
        labels.push(label)
      }
      count++
      label.hidden = false
      const text = `${Math.ceil(enemy.hp)}${ice ? ' ❄' : ''}${burn ? ' 🔥' : ''}${poison ? ' 🧪' + enemy.poisonStacks : ''}`
      if (label.textContent !== text) label.textContent = text
      label.style.color = ice ? '#a5f3fc' : poison ? '#bef264' : burn ? '#fdba74' : '#fff'
      label.style.boxShadow = ice ? '0 0 7px 2px #38bdf8' : 'none'
      const x = Math.round((1 + projected.x) * width / 2)
      const y = Math.round((1 - projected.y) * height / 2)
      label.style.transform = `translate(${x}px,${y}px) translate(-50%,-100%)`
    }
    for (const label of labels.slice(count)) label.hidden = true
  }
}
