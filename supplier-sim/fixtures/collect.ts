import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import { fileURLToPath } from 'node:url'
import { createSimulator } from '../src/server.ts'

export const FIXTURES_DIR = fileURLToPath(new URL('../../tests/Contract/fixtures', import.meta.url))

const FROZEN_TIME = Date.parse('2027-03-01T12:00:00Z')
const NO_DELAYS = { port: 0, alphaDelayMs: 0, bravoDelayMs: 0, charliePageDelayMs: 0, quoteDelayMs: 0 }

/** Asks a simulator with a frozen clock for every saved response. Returns file name => exact body. */
export async function collectFixtures(): Promise<Map<string, string>> {
    const server = createSimulator(NO_DELAYS, () => FROZEN_TIME, () => {})
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`

    const get = async (path: string) => (await fetch(base + path)).text()
    const send = async (method: string, path: string, data: unknown) =>
        (await fetch(base + path, { method, body: JSON.stringify(data) })).text()

    const files = new Map<string, string>()
    try {
        const alphaSearch = { from: 'LIS', to: 'BER', date: '2027-03-14', adults: 2 }
        files.set('alpha/search.json', await send('POST', '/alpha/v1/search', alphaSearch))
        files.set('alpha/empty.json', await send('POST', '/alpha/v1/search', { ...alphaSearch, to: 'FAE' }))
        files.set('alpha/quote.json', await get('/alpha/v1/fares/AL-LIS-BER-2027-03-14-2-0'))

        files.set('bravo/search.xml', await get('/bravo/search.xml?origin=LIS&destination=BER&date=14032027&pax=2'))
        files.set('bravo/empty.xml', await get('/bravo/search.xml?origin=LIS&destination=FAE&date=14032027&pax=2'))
        files.set('bravo/price.xml', await get('/bravo/price.xml?ref=BR-LIS-BER-2027-03-14-2-0'))
        // Journey 5 is sold out in this minute.
        files.set('bravo/not-found.xml', await get('/bravo/price.xml?ref=BR-LIS-BER-2027-03-14-2-5'))
        await send('PUT', '/control/suppliers/bravo', { mode: 'down' })
        files.set('bravo/error.xml', await get('/bravo/price.xml?ref=BR-LIS-BER-2027-03-14-2-0'))

        const charlieSearch = '/charlie/flights?route=LIS-BER&day=2027-03-14&travellers=2&page='
        await get(`${charlieSearch}3`) // The first request for page 3 always fails.
        for (const page of [2, 3, 4, 5, 1]) {
            files.set(`charlie/page-${page}.json`, await get(charlieSearch + page))
        }
        files.set('charlie/empty.json', await get('/charlie/flights?route=LIS-FAE&day=2027-03-14&travellers=2&page=1'))
        const priceCheck = (index: number) =>
            send('POST', '/charlie/price-check', { id: `CH-LIS-BER-2027-03-14-2-${index}` })
        files.set('charlie/price-check.json', await priceCheck(0))
        // No Charlie offer is sold out in this minute. An offer that does not exist gets the same answer.
        files.set('charlie/sold-out.json', await priceCheck(99))
    } finally {
        server.close()
        server.closeAllConnections()
    }

    return files
}
