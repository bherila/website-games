#!/usr/bin/env node
/**
 * Rebuilds Parking Pickup campaign levels from their plans in `levels/plans.ts`.
 *
 *   node scripts/parking-pickup/generate-levels.mjs [--seconds N] [--seed N] [--dry-run] [level ...]
 *
 * With no level numbers it rebuilds all but the lessons at the start, which are laid out by hand. Each run searches for N seconds per level (default 6)
 * and keeps the level closest to its plan, so a rerun can pick a different level.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { register } from 'node:module'
import { availableParallelism } from 'node:os'
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads'

register('../marble-works/ts-hooks.mjs', import.meta.url)

const LEVELS = new URL('../../resources/js/games/parking-pickup/levels/', import.meta.url)
const { LEVEL_PLANS } = await import(new URL('plans.ts', LEVELS))

if (isMainThread) {
  const args = process.argv.slice(2)
  const option = (name, fallback) => {
    const index = args.indexOf(name)
    return index < 0 ? fallback : Number(args.splice(index, 2)[1])
  }
  const seconds = option('--seconds', 6)
  const seed = option('--seed', 1)
  const dryRun = args.includes('--dry-run')
  const chosen = args.filter((arg) => /^\d+$/.test(arg)).map(Number)
  const byHand = (number) => 'teaches' in (LEVEL_PLANS[number - 1] ?? {})
  if (chosen.some(byHand)) {
    console.error(`Edit levels.json for ${chosen.filter(byHand).join(', ')}: lessons are laid out by hand.`)
    process.exit(1)
  }
  const queue = (chosen.length ? chosen : LEVEL_PLANS.map((_, index) => index + 1)).filter((number) => !byHand(number))
  const file = new URL('levels.json', LEVELS)
  let levels = []
  try {
    levels = JSON.parse(readFileSync(file, 'utf8'))
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
  const report = []
  await Promise.all(Array.from({ length: Math.min(queue.length, availableParallelism()) }, () => new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { seconds, seed } })
    const next = () => (queue.length ? worker.postMessage(queue.shift()) : worker.terminate().then(resolve))
    worker.on('error', reject)
    worker.on('message', ({ number, text, error, random, careful, choices }) => {
      if (error) report.push([number, `failed: ${error}`])
      else {
        levels[number - 1] = text
        const { boarding, places } = LEVEL_PLANS[number - 1]
        report.push([number, `${boarding} ${places}, ${text.vehicles.length} vehicles, ${text.lines.join('').length} people, random ${Math.round(random * 100)}% (plan ${Math.round(LEVEL_PLANS[number - 1].random * 100)}%), careful ${Math.round(careful * 100)}%, ${choices.toFixed(1)} choices`])
      }
      next()
    })
    next()
  })))
  report.sort(([a], [b]) => a - b).forEach(([number, line]) => console.log(`${number}. ${line}`))
  if (report.some(([, line]) => line.startsWith('failed'))) process.exitCode = 1
  else if (!dryRun) writeFileSync(file, `${JSON.stringify(levels, null, 2)}\n`)
} else {
  const { searchLevel } = await import(new URL('generator.ts', LEVELS))
  const { writeLevel } = await import(new URL('levelText.ts', LEVELS))
  parentPort.on('message', (number) => {
    try {
      const { level, ...measured } = searchLevel(LEVEL_PLANS[number - 1], workerData.seed * 1000 + number, workerData.seconds * 1000)
      parentPort.postMessage({ number, text: writeLevel(level), ...measured })
    } catch (error) {
      parentPort.postMessage({ number, error: error.message })
    }
  })
}
