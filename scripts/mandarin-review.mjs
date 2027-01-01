// Generate blank worksheets only. No learner data, dialogue, answers or recordings.
import { createHash } from 'node:crypto'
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

// Unit lessons change independently of the immutable story course. Record
// which material was seen without copying dialogue or answers into the sheets.
const units = read('units.v1')
const revision = 'units-' + createHash('sha256').update(JSON.stringify(units)).digest('hex').slice(0, 12)
const lessons = units.units.flatMap(unit => unit.lessons)
const unitReview = [['Unit revision', 'Lesson', 'Type', 'Item ID', 'Sound cue present',
  'Editorial decision', 'Cue accuracy', 'Playback source', 'Normal audition', 'Finding or correction', 'Recheck date']]
for (const lesson of lessons) {
  unitReview.push([revision, lesson.id, 'lesson', lesson.id, '', '', '', '', '', '', ''])
}
for (const item of [...units.words, ...units.lines]) {
  const lesson = lessons.find(entry => entry.words.includes(item.id) || entry.tricks?.includes(item.id)
    || entry.steps.some(step => step.line === item.id) || entry.story.some(part => part.line === item.id))
  if (!lesson) throw new Error('Unit review found an item without a lesson')
  const type = lesson.words.includes(item.id) ? 'word' : lesson.tricks?.includes(item.id) ? 'extra' : 'line'
  unitReview.push([revision, lesson.id, type, item.id, item.sound ? 'yes' : 'no', '', '', '', '', '', ''])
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
write('unit-review.csv', unitReview)
write('unit-observations.csv', [['Unit revision', 'Study label', 'Session', 'Lesson', 'Step or item ID',
  'Practice time', 'Delay', 'Prior exposure', 'Task', 'Sound source', 'Subtitle duration ms',
  'First response', 'Cue or replay used', 'After help', 'Return visit', 'Confusion or decision']])
write('course-review.csv', general)
write('reserved-review.csv', restricted)
write('observation-template.csv', [['Study label', 'Session', 'Revision', 'Device', 'Actual practice time',
  'Minutes', 'Offline or synced', 'Sync time', 'Skill', 'New prompt', 'Prior exposure', 'Help or replays',
  'Delay', 'Timing confidence', 'Unaided outcome', 'Assisted outcome', 'Review workload', 'Confusion',
  'Return motivation', 'Decision', 'Limits']])
console.log(directory)
