import { expect, test } from '@playwright/test'

/** A day nobody has searched yet, so the first search cannot come from the cache. */
function randomDate() {
    const days = 20 + Math.floor(Math.random() * 300)

    return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10)
}

test.afterEach(async ({ request }) => {
    await request.put('/api/suppliers/bravo/mode', { data: { mode: 'normal' } })
})

test('a visitor finds, reloads, selects, and survives a broken supplier', async ({ page }) => {
    const headline = page.getByRole('heading', { level: 1 })
    const supplier = (name) => page.locator('.board-row', { hasText: name })
    const search = () => page.getByRole('button', { name: 'Search', exact: true }).click()

    await page.goto('/')
    await expect(page.getByLabel('From')).toBeEnabled()
    await page.getByLabel('From').selectOption('LIS')
    await page.getByLabel('To').selectOption('BER')
    await page.getByLabel('Date').fill(randomDate())

    await test.step('first offers appear while other suppliers are still working', async () => {
        await search()
        await expect(headline).toHaveText(/^\d+ flights, \d+ offers so far$/)
        await expect(page.getByText('Live connection', { exact: true })).toBeVisible()
        await expect(page.locator('.offer').first()).toBeVisible()
    })

    await test.step('a reload in the middle loses nothing', async () => {
        const address = page.url()
        const before = await page.locator('.offer').count()
        await page.reload()
        await expect(page.locator('.offer').first()).toBeVisible()
        expect(await page.locator('.offer').count()).toBeGreaterThanOrEqual(before)
        expect(page.url()).toBe(address)
        await expect(headline).toHaveText('34 flights, 40 offers')
    })

    await test.step('a flight sold by several suppliers is one card with all their offers', async () => {
        await expect(page.locator('.flight')).toHaveCount(34)
        const card = page.locator('.flight', { has: page.getByRole('button', { name: /^Compare 3 offers/ }) }).first()
        const lowestPrice = await card.locator('.offer-price p').first().textContent()
        await card.getByRole('button', { name: /^Compare 3 offers/ }).click()

        const offers = page.locator('.supplier-offer')
        await expect(offers).toHaveCount(3)
        await expect(offers.first()).toContainText(lowestPrice)
        for (const name of ['Alpha', 'Bravo', 'Charlie']) {
            await expect(offers.filter({ hasText: name })).toHaveCount(1)
        }
        await page.getByRole('button', { name: /^Hide 3 offers/ }).click()
    })

    await test.step('the filter and the order work with the keyboard and survive a reload', async () => {
        await page.getByRole('radio', { name: 'Any' }).focus()
        await page.keyboard.press('ArrowRight')
        await page.getByRole('radio', { name: 'Price' }).focus()
        await page.keyboard.press('ArrowRight')
        await expect(page).toHaveURL(/&stops=0&sort=duration$/)
        const directFlights = await page.locator('.flight').count()
        expect(directFlights).toBeLessThan(34)

        await page.reload()
        await expect(page.getByRole('radio', { name: 'Direct' })).toBeChecked()
        await expect(page.getByRole('radio', { name: 'Duration' })).toBeChecked()
        await expect(page.locator('.flight')).toHaveCount(directFlights)
        await expect(page.locator('.offer-journey', { hasText: 'stop' })).toHaveCount(0)

        await page.getByRole('button', { name: 'Reset' }).click()
        await expect(page.locator('.flight')).toHaveCount(34)
    })

    await test.step('the price is checked before an offer is selected', async () => {
        const dialog = page.getByRole('dialog')
        const title = dialog.getByRole('heading')

        // Prices really change and offers sell out, so a visitor may need more than one try.
        for (let i = 0; i < 5; i++) {
            await page.locator('.flight').nth(i).getByRole('button', { name: /^Select/ }).first().click()
            await expect(title).toHaveText(/Price confirmed|The price has changed|No longer available/)

            const accept = dialog.getByRole('button', { name: 'Accept new price' })
            if (await accept.isVisible()) {
                await accept.click()
                await expect(title).toHaveText(/Price confirmed|No longer available/)
            }

            if ((await title.textContent()) === 'Price confirmed') break
            await dialog.getByRole('button', { name: 'Back to offers' }).click()
        }

        await expect(title).toHaveText('Price confirmed')
        await dialog.getByRole('button', { name: 'Back to offers' }).click()
    })

    await test.step('the same search again comes from the cache and says so', async () => {
        await search()
        await expect(supplier('Charlie Air')).toContainText('From cache')
        await expect(headline).toHaveText('34 flights, 40 offers')
        await expect(page.locator('.offer').first()).toContainText('Cached price')
    })

    await test.step('a broken supplier does not stop the search', async () => {
        await page.getByRole('button', { name: 'Break supplier: Bravo Travel' }).click()
        await expect(page.getByRole('button', { name: 'Repair supplier: Bravo Travel' })).toBeVisible()
        await page.getByLabel('Skip cache').check()
        await search()
        await expect(supplier('Bravo Travel')).toContainText('Failed')
        await expect(headline).toHaveText('26 flights, 28 offers')
    })
})
