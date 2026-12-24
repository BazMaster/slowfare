/*
 * Records the README demo at real speed: npm run record
 * It prints the path of the video. CONTRIBUTING.md shows how to turn it into docs/demo.gif.
 */
import { chromium } from '@playwright/test'

const size = { width: 1100, height: 900 }
const browser = await chromium.launch()
const context = await browser.newContext({
    baseURL: process.env.BASE_URL ?? 'http://localhost:8110',
    viewport: size,
    recordVideo: { dir: 'test-results/demo', size },
})
const page = await context.newPage()
const pause = (ms) => page.waitForTimeout(ms)
const search = () => page.getByRole('button', { name: 'Search', exact: true }).click()
const date = new Date(Date.now() + (20 + Math.floor(Math.random() * 300)) * 86_400_000).toISOString().slice(0, 10)

await page.goto('/')
await page.getByLabel('From').selectOption('LIS')
await page.getByLabel('To').selectOption('BER')
await page.getByLabel('Date').fill(date)
await pause(800)

// Cold: first offers after about 2 seconds, the last ones after more than 30.
await search()
await page.getByRole('heading', { level: 1, name: '34 flights, 40 offers', exact: true }).waitFor({ timeout: 60_000 })
await pause(1500)

// One flight, three suppliers.
const compare = page.getByRole('button', { name: /^Compare 3 offers/ }).first()
await compare.scrollIntoViewIfNeeded()
await compare.click()
await pause(2000)
await page.getByRole('button', { name: /^Hide 3 offers/ }).click()

await page.getByRole('radio', { name: 'Direct' }).check({ force: true })
await pause(1200)
await page.getByRole('radio', { name: 'Departure' }).check({ force: true })
await pause(1500)
await page.getByRole('button', { name: 'Reset' }).click()
await pause(800)

// The price is asked for again before an offer counts as selected.
await page.locator('.flight').first().getByRole('button', { name: /^Select/ }).first().click()
await page.getByRole('dialog').waitFor()
await pause(2000)
await page.keyboard.press('Escape')

// Warm: everything from the cache, and marked.
await search()
await page.getByText('Cached price').first().waitFor()
await pause(2000)

// A broken supplier.
await page.getByRole('button', { name: 'Break supplier: Bravo Travel' }).click()
await pause(1000)
await page.getByLabel('Skip cache').check()
await search()
await page.locator('.offer').first().waitFor()
await pause(2500)

await page.request.put('/api/suppliers/bravo/mode', { data: { mode: 'normal' } }).catch(() => {})
await context.close()
console.log(await page.video().path())
await browser.close()
