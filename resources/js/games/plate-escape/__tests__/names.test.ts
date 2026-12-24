import spanish from '../lang/es.json'
import { LAB_LEVELS, LEVELS } from '../level'

// The other languages have the same sentences as Spanish; see tests-ts/translations.test.ts.
it.each([...LEVELS, ...LAB_LEVELS])('translates the names in level $id, $name', (level) => {
  const names = [level.name, level.introduction ?? level.name, ...level.plates.map((plate) => plate.name)]

  expect(names.filter((name) => !(name in spanish))).toEqual([])
})
