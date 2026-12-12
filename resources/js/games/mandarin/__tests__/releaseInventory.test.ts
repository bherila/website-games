import manifest from '../../../../data/mandarin/audio-manifest.json'
import legacy from '../../../../data/mandarin/foundations.v1.json'
import recalls from '../../../../data/mandarin/recall-exercises.v2.json'
import { CONSTRUCTION_TILES } from '../domain/constructionTiles'
import { loadCourse, sourceKey } from '../domain/course'
import { parseCourse, validateCourseSemantics } from '../domain/courseSchema'

const { course, reservedUtteranceIds } = loadCourse()
const sources = manifest.sources.filter(
  (row) => row.course_id === course.courseId && row.content_version === course.contentVersion,
)
const keys = new Set(sources.map((row) => `${row.source_kind}:${row.source_id}:${row.variant}`))

it('rejects reserved construction sources even on courses without recall', () => {
  const fixture = parseCourse(legacy)
  const construction = fixture.constructionExercises[0]!
  construction.sourceUtteranceId = fixture.utterances.find((item) => item.usage === 'checkpoint_reserved')!.id
  expect(validateCourseSemantics(fixture)).toContain(`construction ${construction.id} sources a reserved utterance`)
})

it('uses each reserved recording once in the checkpoint and keeps the versioned recall set', () => {
  const prompts = course.checkpointExercises.flatMap((exercise) => exercise.promptAudio.map((ref) => ref.sourceId))
  expect(prompts.sort()).toEqual([...reservedUtteranceIds].sort())
  expect(course.recallExercises).toEqual(recalls)
})

it('resolves unique versioned mappings to listed assets, allowing shared recipes', () => {
  expect(keys.size).toBe(sources.length)
  const assets = new Set(manifest.assets.map((asset) => asset.recipe_hash))
  expect(sources.filter((row) => !assets.has(row.recipe_hash))).toEqual([])
})

it('covers the shipped prompts, both speech speeds, construction tiles and sound effects', () => {
  for (const exercise of [...course.exercises, ...course.checkpointExercises]) {
    for (const ref of exercise.promptAudio) expect(keys).toContain(sourceKey(ref))
  }
  for (const { id } of course.sfx) expect(keys).toContain(`sfx:${id}:default`)
  const tiles = course.constructionExercises.flatMap((exercise) => exercise.tiles.map((tile) => tile.id))
  expect(tiles.sort()).toEqual(Object.keys(CONSTRUCTION_TILES).sort())
  for (const id of tiles) {
    const ref = CONSTRUCTION_TILES[id]!.audio
    expect(ref).toMatchObject({ variant: 'normal' })
    expect(keys).toContain(sourceKey(ref!))
  }
  for (const variant of ['normal', 'slow']) {
    for (const { id } of course.targets) expect(keys).toContain(`target:${id}:${variant}`)
    for (const { id } of course.utterances) expect(keys).toContain(`utterance:${id}:${variant}`)
    // Glossary-only entries need no standalone recording. Mapped chunks need both speeds.
    for (const row of sources.filter((source) => source.source_kind === 'support')) {
      expect(keys).toContain(`support:${row.source_id}:${variant}`)
    }
  }
})
