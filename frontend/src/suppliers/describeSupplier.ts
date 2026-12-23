import type { Supplier, SupplierMode } from '../api/types'

export function describeMode(mode: SupplierMode): string {
    switch (mode) {
        case 'normal':
            return 'Working'
        case 'down':
            return 'Broken'
        case 'hang':
            return 'Never answers'
        case 'unknown':
            return 'Cannot be reached'
    }
}

/** What the circuit breaker is doing, in plain words. `now` is server time. */
export function describeBreaker({ circuit, mode }: Supplier, now: number): { state: string; meaning: string } {
    switch (circuit.state) {
        case 'closed':
            return {
                state: 'Breaker closed',
                meaning: mode === 'normal' ? 'Calls go through.' : 'Calls still go out. Repeated failures open it.',
            }
        case 'open': {
            const seconds = circuit.retry_at === null ? 0 : Math.ceil((Date.parse(circuit.retry_at) - now) / 1000)
            const next = seconds > 0 ? `A test call is allowed in ${seconds} s.` : 'The next search makes a test call.'
            return { state: 'Breaker open', meaning: `This supplier is not called. ${next}` }
        }
        case 'half_open':
            return { state: 'Breaker half open', meaning: 'One test call decides if it closes again.' }
    }
}
