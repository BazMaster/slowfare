import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'
import { readConfig } from '../src/config.ts'
import { startSimulator, type Simulator } from './helpers.ts'

const ALPHA_BODY = { from: 'LIS', to: 'BER', date: '2027-03-14', adults: 2 }

// One search and one price check for every supplier.
const REQUESTS = {
    alpha: [
        (sim: Simulator, signal?: AbortSignal) => sim.send('POST', '/alpha/v1/search', ALPHA_BODY, signal),
        (sim: Simulator, signal?: AbortSignal) => sim.get('/alpha/v1/fares/AL-LIS-BER-2027-03-14-2-0', signal),
    ],
    bravo: [
        (sim: Simulator, signal?: AbortSignal) =>
            sim.get('/bravo/search.xml?origin=LIS&destination=BER&date=14032027&pax=2', signal),
        (sim: Simulator, signal?: AbortSignal) => sim.get('/bravo/price.xml?ref=BR-LIS-BER-2027-03-14-2-0', signal),
    ],
    charlie: [
        (sim: Simulator, signal?: AbortSignal) =>
            sim.get('/charlie/flights?route=LIS-BER&day=2027-03-14&travellers=2&page=1', signal),
        (sim: Simulator, signal?: AbortSignal) =>
            sim.send('POST', '/charlie/price-check', { id: 'CH-LIS-BER-2027-03-14-2-0' }, signal),
    ],
}

const DOWN = {
    alpha: { status: 500, body: /^\{"message":"Internal error"\}$/ },
    bravo: { status: 200, body: /^<Error code="SYSTEM_DOWN">[^<]+<\/Error>$/ },
    charlie: { status: 503, body: /^\{"error":"try again later"\}$/ },
}

const SUPPLIERS = ['alpha', 'bravo', 'charlie'] as const

test('waits for the configured delay', async (t) => {
    const sim = await startSimulator(t, {
        alphaDelayMs: 60,
        bravoDelayMs: 120,
        charliePageDelayMs: 180,
        quoteDelayMs: 90,
    })
    const searchDelays = { alpha: 60, bravo: 120, charlie: 180 }

    for (const name of SUPPLIERS) {
        for (const [request, delay] of [[REQUESTS[name][0]!, searchDelays[name]], [REQUESTS[name][1]!, 90]] as const) {
            const startedAt = performance.now()
            await request(sim)
            const elapsed = performance.now() - startedAt
            // Timers may fire a few milliseconds early.
            assert.ok(elapsed >= delay - 5, `${name} answered after ${elapsed}ms instead of ${delay}ms`)
        }
    }
})

test('a supplier that is down answers at once with its own error', async (t) => {
    const hour = 3_600_000
    const sim = await startSimulator(t, {
        alphaDelayMs: hour,
        bravoDelayMs: hour,
        charliePageDelayMs: hour,
        quoteDelayMs: hour,
    })

    for (const name of SUPPLIERS) {
        await sim.send('PUT', `/control/suppliers/${name}`, { mode: 'down' })
        for (const request of REQUESTS[name]) {
            const answer = await request(sim, AbortSignal.timeout(5000))
            assert.equal(answer.status, DOWN[name].status)
            assert.match(answer.text, DOWN[name].body)
        }
    }
})

test('a supplier that hangs never answers, and the others still work', async (t) => {
    const sim = await startSimulator(t)
    await sim.send('PUT', '/control/suppliers/bravo', { mode: 'hang' })

    for (const request of REQUESTS.bravo) {
        await assert.rejects(request(sim, AbortSignal.timeout(100)), { name: 'TimeoutError' })
    }
    assert.equal((await REQUESTS.alpha[0]!(sim)).status, 200)

    await sim.send('PUT', '/control/suppliers/bravo', { mode: 'normal' })
    assert.equal((await REQUESTS.bravo[0]!(sim)).status, 200)
})

test('shows and changes the modes', async (t) => {
    const sim = await startSimulator(t)
    const modes = async () => (await sim.get('/control/suppliers')).text
    assert.equal(await modes(), '{"alpha":{"mode":"normal"},"bravo":{"mode":"normal"},"charlie":{"mode":"normal"}}')

    const answer = await sim.send('PUT', '/control/suppliers/charlie', { mode: 'down' })
    assert.equal(answer.text, '{"mode":"down"}')
    assert.equal(await modes(), '{"alpha":{"mode":"normal"},"bravo":{"mode":"normal"},"charlie":{"mode":"down"}}')

    assert.equal((await sim.send('PUT', '/control/suppliers/charlie', { mode: 'sleepy' })).status, 400)
    assert.equal((await sim.send('PUT', '/control/suppliers/charlie', 'not json')).status, 400)
    assert.equal((await sim.send('PUT', '/control/suppliers/delta', { mode: 'down' })).status, 404)
})

test('stops waiting and stays alive when the client goes away', async (t) => {
    const sim = await startSimulator(t, { alphaDelayMs: 200 })
    await assert.rejects(REQUESTS.alpha[0]!(sim, AbortSignal.timeout(50)))

    while (sim.log.length === 0) await sleep(5)
    assert.match(sim.log[0]!, /^POST \/alpha\/v1\/search client left \d+ms$/)
    await sleep(300)
    assert.equal(sim.clockReads, 0, 'the supplier did not go on to calculate prices')
    assert.equal((await sim.get('/health')).status, 200)
})

test('answers 404 to unknown paths and 413 to a huge body', async (t) => {
    const sim = await startSimulator(t)

    for (const path of ['/', '/delta', '/alpha/v1/search', '/bravo/', '/charlie/nothing', '/control/nothing']) {
        assert.equal((await sim.get(path)).status, 404, path)
    }
    assert.equal((await sim.send('POST', '/alpha/v1/search', 'x'.repeat(10_001))).status, 413)
})

test('logs one line for each request', async (t) => {
    const sim = await startSimulator(t)
    await sim.get('/health')
    await sim.get('/nothing?a=1')

    while (sim.log.length < 2) await sleep(5)
    assert.equal(sim.log.length, 2)
    assert.match(sim.log[0]!, /^GET \/health 200 \d+ms$/)
    assert.match(sim.log[1]!, /^GET \/nothing\?a=1 404 \d+ms$/)
})

test('reads the configuration from the environment', () => {
    assert.deepEqual(readConfig({ SIM_ALPHA_DELAY_MS: '5', SIM_QUOTE_DELAY_MS: '0' }), {
        port: 8080,
        alphaDelayMs: 5,
        bravoDelayMs: 8000,
        charliePageDelayMs: 6000,
        quoteDelayMs: 0,
    })
    assert.throws(() => readConfig({ PORT: 'abc' }), /PORT must be a whole number/)
})
