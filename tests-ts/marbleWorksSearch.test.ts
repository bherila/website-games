/**
 * `pnpm run marble-works:search` imports the game's TypeScript in plain Node, with its own
 * import resolver, so an import that only Vite understands breaks it without failing a build.
 */

// The frontend tsconfig ships no Node types; see mandarinBoundary.test.ts.
declare function require(moduleName: string): unknown
declare const process: { cwd(): string, execPath: string }

const { spawnSync } = require('node:child_process') as {
  spawnSync(command: string, args: string[], options: { cwd: string, encoding: 'utf8' }): { status: number | null, stderr: string, stdout: string }
}

it('the Marble Works search loads the campaign in Node', () => {
  const { status, stderr, stdout } = spawnSync(process.execPath, ['scripts/marble-works/search.mjs', '1'], { cwd: process.cwd(), encoding: 'utf8' })

  expect({ status, stderr }).toEqual({ status: 0, stderr: expect.not.stringContaining('Error') })
  expect(stdout).toContain('level  1  ok')
})
