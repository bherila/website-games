import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { it } from 'node:test'

const course = JSON.parse(readFileSync(new URL('../../resources/data/mandarin/foundations.v2.json', import.meta.url), 'utf8'))
const reservedUtteranceIds = new Set(course.utterances.filter(item => item.usage === 'checkpoint_reserved').map(item => item.id))

it('generates fresh, separate reviewer inventories and a blank observation sheet', () => {
  const home = mkdtempSync(join(tmpdir(), 'mandarin-review-'))
  try {
    const generate = () => execFileSync(process.execPath, ['scripts/mandarin-review.mjs'], {
      env: { ...process.env, HOME: home, USERPROFILE: home },
      encoding: 'utf8',
    }).trim()
    const directory = generate()
    assert.notEqual(generate(), directory)
    const rows = (name) => readFileSync(join(directory, name), 'utf8').trimEnd().split(/\r?\n/).slice(1)
    const general = rows('course-review.csv')
    const restricted = rows('reserved-review.csv')
    assert.equal(general.length, 271)
    assert.equal(restricted.length, 40)
    assert.deepEqual(rows('observation-template.csv'), [])
    for (const row of [...general, ...restricted]) {
      const [, kind, id] = row.split(',')
      const reserved = kind === 'checkpoint' || (kind === 'utterance' && reservedUtteranceIds.has(id))
      assert.equal(restricted.includes(row), reserved)
      assert.deepEqual(row.split(',').slice(6), ['', '', '', '', ''])
    }
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
})
