import { mkdir, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { collectFixtures, FIXTURES_DIR } from './collect.ts'

const files = await collectFixtures()

for (const supplier of ['alpha', 'bravo', 'charlie']) {
    await rm(join(FIXTURES_DIR, supplier), { recursive: true, force: true })
}
for (const [name, body] of files) {
    const path = join(FIXTURES_DIR, name)
    await mkdir(dirname(path), { recursive: true })
    await writeFile(path, body)
}

console.log(`Saved ${files.size} responses to ${FIXTURES_DIR}`)
