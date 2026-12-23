import { createServer, type IncomingMessage, type Server } from 'node:http'
import { setTimeout as sleep } from 'node:timers/promises'
import { createAlpha } from './alpha.ts'
import { createBravo } from './bravo.ts'
import { createCharlie } from './charlie.ts'
import type { Config } from './config.ts'
import { createControl, type SupplierName } from './control.ts'
import { json, notFound, type Answer, type Clock, type SimRequest, type Supplier } from './http.ts'

const MAX_BODY_BYTES = 10_000

class BodyTooLarge extends Error {}

export function createSimulator(
    config: Config,
    clock: Clock = Date.now,
    log: (line: string) => void = console.log,
): Server {
    const control = createControl()
    const suppliers: Record<SupplierName, Supplier> = {
        alpha: createAlpha(config, clock),
        bravo: createBravo(config, clock),
        charlie: createCharlie(config, clock),
    }

    /** Returns undefined when the supplier hangs: then nobody ever answers. */
    async function answer(request: SimRequest): Promise<Answer | undefined> {
        const path = request.url.pathname
        if (path === '/health') return json(200, { status: 'ok' })
        if (path.startsWith('/control/')) return control.handle(request)

        for (const name of ['alpha', 'bravo', 'charlie'] as const) {
            if (!path.startsWith(`/${name}/`)) continue
            const { mode } = control.state[name]
            if (mode === 'hang') return undefined
            if (mode === 'down') return suppliers[name].down

            return suppliers[name].handle(request)
        }

        return notFound()
    }

    return createServer(async (request, response) => {
        const startedAt = performance.now()
        const clientLeft = new AbortController()

        // "close" comes after a finished answer and also when the client goes away.
        response.on('close', () => {
            clientLeft.abort()
            const result = response.writableFinished ? response.statusCode : 'client left'
            log(`${request.method} ${request.url} ${result} ${Math.round(performance.now() - startedAt)}ms`)
        })

        try {
            const url = URL.parse(request.url ?? '', 'http://simulator')
            const result =
                url === null
                    ? json(400, { error: 'Invalid URL' })
                    : await answer({
                          method: request.method ?? '',
                          url,
                          readBody: () => readBody(request),
                          wait: (ms) => sleep(ms, undefined, { signal: clientLeft.signal }),
                      })
            if (result !== undefined) send(result)
        } catch (error) {
            if (request.socket.destroyed) return // The client left: nobody to answer.
            if (error instanceof BodyTooLarge) return send(json(413, { error: 'Request body too large' }))
            console.error(error)
            send(json(500, { error: 'Simulator error' }))
        }

        function send({ status, contentType, body }: Answer): void {
            response.writeHead(status, {
                'Content-Type': contentType,
                'Content-Length': Buffer.byteLength(body),
            })
            response.end(body)
        }
    })
}

/** Reads the whole body, but never keeps more than the limit in memory. */
async function readBody(request: IncomingMessage): Promise<string> {
    const chunks: Buffer[] = []
    let size = 0
    for await (const chunk of request) {
        size += chunk.length
        if (size <= MAX_BODY_BYTES) chunks.push(chunk)
    }
    if (size > MAX_BODY_BYTES) throw new BodyTooLarge()

    return Buffer.concat(chunks).toString('utf8')
}
