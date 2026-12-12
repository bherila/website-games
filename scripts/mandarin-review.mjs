// Generate blank worksheets only. No learner data, dialogue, answers or recordings.
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

function read(name) {
  return JSON.parse(readFileSync(new URL(`../resources/data/mandarin/${name}.json`, import.meta.url), 'utf8'))
}

const course = read('foundations.v2')
const mapped = new Set(read('audio-manifest').sources
  .filter(row => row.course_id === course.courseId && row.content_version === course.contentVersion)
  .map(row => `${row.source_kind}:${row.source_id}:${row.variant}`))
const header = ['Revision', 'Type', 'Item ID', 'Node or scene', 'Normal mapped', 'Slow mapped',
  'Editorial decision', 'Normal audition', 'Slow audition', 'Finding or correction', 'Recheck date']
const general = [header]
const restricted = [header]
for (const [kind, items] of Object.entries({
  scene: course.scenes, target: course.targets, support: course.supportGlossary,
  utterance: course.utterances, choice: course.exercises, construction: course.constructionExercises,
  recall: course.recallExercises, checkpoint: course.checkpointExercises,
})) {
  for (const item of items) {
    const rows = kind === 'checkpoint' || item.usage === 'checkpoint_reserved' ? restricted : general
    const speeds = ['normal', 'slow'].map(variant => {
      if (!['target', 'utterance', 'support'].includes(kind)) return ''
      return mapped.has(`${kind}:${item.id}:${variant}`) ? 'yes' : 'no'
    })
    rows.push([course.contentVersion, kind, item.id, item.nodeId ?? item.introducedInNode ?? item.sceneId ?? '',
      ...speeds, '', '', '', '', ''])
  }
}

const parent = join(homedir(), 'mandarin-review')
mkdirSync(parent, { recursive: true, mode: 0o700 })
const directory = mkdtempSync(join(parent, 'worksheets-'))
function write(name, rows) {
  // Only fixed headers and course identifiers belong in the blank CSV files.
  for (const row of rows) {
    if (row.some(field => !/^(?:[a-zA-Z0-9][a-zA-Z0-9 ._-]*)?$/.test(field))) throw new Error('Invalid worksheet field')
  }
  writeFileSync(join(directory, name), rows.map(row => row.join(',') + '\r\n').join(''), { flag: 'wx', mode: 0o600 })
}
write('course-review.csv', general)
write('reserved-review.csv', restricted)
write('observation-template.csv', [['Study label', 'Session', 'Revision', 'Device', 'Actual practice time',
  'Minutes', 'Offline or synced', 'Sync time', 'Skill', 'New prompt', 'Prior exposure', 'Help or replays',
  'Delay', 'Timing confidence', 'Unaided outcome', 'Assisted outcome', 'Review workload', 'Confusion',
  'Return motivation', 'Decision', 'Limits']])
console.log(directory)
