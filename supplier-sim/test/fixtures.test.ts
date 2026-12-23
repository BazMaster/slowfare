import assert from 'node:assert/strict'
import { existsSync, globSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { collectFixtures, FIXTURES_DIR } from '../fixtures/collect.ts'

// Outside the repository (for example in a Docker build) the PHP tests and their fixtures do not exist.
// Inside the repository missing fixtures are an error, so the test runs and fails.
const inRepository = existsSync(fileURLToPath(new URL('../../.git', import.meta.url)))
const skip = !inRepository && !existsSync(FIXTURES_DIR) ? `no fixtures directory at ${FIXTURES_DIR}` : false

test('the saved responses for the PHP contract tests are up to date', { skip }, async () => {
    const expected = await collectFixtures()
    const savedNames = globSync('{alpha,bravo,charlie}/*', { cwd: FIXTURES_DIR }).map((name) => name.replaceAll('\\', '/'))

    assert.deepEqual(savedNames.sort(), [...expected.keys()].sort(), 'run "npm run fixtures"')
    for (const [name, body] of expected) {
        assert.equal(readFileSync(join(FIXTURES_DIR, name), 'utf8'), body, `${name} is old: run "npm run fixtures"`)
    }
})
