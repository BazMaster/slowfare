import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import type { TestContext } from 'node:test'
import type { Config } from '../src/config.ts'
import { createSimulator } from '../src/server.ts'

export const NOON = Date.parse('2027-03-01T12:00:00Z')
export const MINUTE = 60_000

/** Starts a simulator without delays on a free port. Tests move time by changing `sim.now`. */
export async function startSimulator(t: TestContext, delays: Partial<Config> = {}) {
    const config = { port: 0, alphaDelayMs: 0, bravoDelayMs: 0, charliePageDelayMs: 0, quoteDelayMs: 0, ...delays }
    const log: string[] = []
    const clock = () => {
        sim.clockReads++

        return sim.now
    }
    const server = createSimulator(config, clock, (line) => log.push(line))
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    t.after(() => {
        server.close()
        server.closeAllConnections()
    })
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`

    const sim = {
        now: NOON,
        clockReads: 0,
        log,
        async get(path: string, signal?: AbortSignal) {
            return read(await fetch(base + path, { signal: signal ?? null }))
        },
        async send(method: string, path: string, body: unknown, signal?: AbortSignal) {
            const text = typeof body === 'string' ? body : JSON.stringify(body)

            return read(await fetch(base + path, { method, body: text, signal: signal ?? null }))
        },
    }

    return sim
}

export type Simulator = Awaited<ReturnType<typeof startSimulator>>

async function read(response: Response) {
    const text = await response.text()

    return {
        status: response.status,
        type: response.headers.get('content-type'),
        text,
        json: () => JSON.parse(text),
    }
}

/** Moves the clock minute by minute until the check is true. */
export async function findMinute(sim: Simulator, check: () => Promise<boolean>): Promise<void> {
    for (let attempt = 0; attempt < 500; attempt++) {
        if (await check()) return
        sim.now += MINUTE
    }
    throw new Error('Nothing found in 500 minutes')
}
