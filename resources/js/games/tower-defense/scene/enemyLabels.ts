import * as THREE from 'three'

import { ENEMIES } from '../catalog'
import type { GameState } from '../gameTypes'

function createLabel(container: HTMLElement, template: HTMLElement) {
  const node = template.cloneNode(true) as HTMLElement
  container.appendChild(node)
  return {
    node,
    hp: node.querySelector<HTMLElement>('[data-hp]')!,
    ice: node.querySelector<HTMLElement>('[data-ice]')!,
    fire: node.querySelector<HTMLElement>('[data-fire]')!,
    poison: node.querySelector<HTMLElement>('[data-poison]')!,
    stacks: node.querySelector<HTMLElement>('[data-stacks]')!,
  }
}

/** Screen-space labels stay legible through a pinch. Pool nodes between waves. */
export function enemyLabels(container: HTMLElement, template: HTMLElement): (game: GameState, camera: THREE.Camera) => void {
  const projected = new THREE.Vector3()
  const labels: ReturnType<typeof createLabel>[] = []
  return (game, camera) => {
    const width = container.clientWidth
    const height = container.clientHeight
    let count = 0
    for (const enemy of game.enemies) {
      const ice = enemy.slowTimer > 0
      const burn = enemy.burnTimer > 0
      const poison = enemy.poisonTimer > 0
      if (enemy.hp >= enemy.maxHp && !ice && !burn && !poison) continue
      const altitude = (enemy.flying ? 0.95 : 0) + ENEMIES[enemy.kind].size * 1.5
      projected.set(enemy.x, altitude, enemy.y).project(camera)
      if (Math.abs(projected.x) > 1 || Math.abs(projected.y) > 1) continue
      const label = labels[count] ?? createLabel(container, template)
      labels[count++] = label
      label.node.hidden = false
      const hp = String(Math.ceil(enemy.hp))
      if (label.hp.textContent !== hp) label.hp.textContent = hp
      label.ice.hidden = !ice
      label.fire.hidden = !burn
      label.poison.hidden = !poison
      if (poison && label.stacks.textContent !== String(enemy.poisonStacks)) label.stacks.textContent = String(enemy.poisonStacks)
      label.node.style.boxShadow = ice ? '0 0 6px 2px #38bdf8' : 'none'
      // Place labels beside the model so a vertical column of enemies stays visible.
      const x = Math.round((1 + projected.x) * width / 2)
      const y = Math.round((1 - projected.y) * height / 2)
      const right = x < width - 100
      const offset = Math.ceil(ENEMIES[enemy.kind].size * 32) + 3
      label.node.style.transform = `translate(${x + (right ? offset : -offset)}px,${y}px) translate(${right ? 0 : '-100%'},-50%)`
    }
    for (let index = count; index < labels.length; index++) labels[index]!.node.hidden = true
  }
}
