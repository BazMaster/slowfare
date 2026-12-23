import { json, notFound, parseJsonObject, type Answer, type SimRequest } from './http.ts'

const SUPPLIERS = ['alpha', 'bravo', 'charlie'] as const
const MODES = ['normal', 'down', 'hang'] as const

export type SupplierName = (typeof SUPPLIERS)[number]
type Mode = (typeof MODES)[number]
type State = Record<SupplierName, { mode: Mode }>

export type Control = { state: State; handle: (request: SimRequest) => Promise<Answer> }

/** Lets the demo buttons and tests break a supplier. */
export function createControl(): Control {
    const state: State = {
        alpha: { mode: 'normal' },
        bravo: { mode: 'normal' },
        charlie: { mode: 'normal' },
    }

    return {
        state,
        async handle(request) {
            const path = request.url.pathname
            if (request.method === 'GET' && path === '/control/suppliers') return json(200, state)

            const name = SUPPLIERS.find((supplier) => path === `/control/suppliers/${supplier}`)
            if (request.method !== 'PUT' || name === undefined) return notFound()

            const input = parseJsonObject(await request.readBody())
            const mode = MODES.find((candidate) => candidate === input.mode)
            if (mode === undefined) return json(400, { error: `mode must be one of: ${MODES.join(', ')}` })
            state[name].mode = mode

            return json(200, state[name])
        },
    }
}
