import type { Snapshot } from '../api/types'

/**
 * Decides which snapshot to show. Answers can arrive out of order, so an older
 * version, or an answer for another search, never replaces the current one.
 */
export function newerSnapshot(current: Snapshot | null, incoming: Snapshot, searchId: string): Snapshot | null {
    if (incoming.id !== searchId) return current
    if (current !== null && incoming.version < current.version) return current
    return incoming
}

/** Polling is only a safety net while the WebSocket works. */
export function pollInterval(connected: boolean): number {
    return connected ? 10_000 : 2_000
}

/**
 * Wraps `load` so that at most one call is in flight. Calls made meanwhile
 * become one follow-up call, however many there were.
 */
export function coalesce(load: () => Promise<void>): () => void {
    let inFlight = false
    let again = false

    return function run() {
        if (inFlight) {
            again = true
            return
        }
        inFlight = true
        void load().finally(() => {
            inFlight = false
            if (again) {
                again = false
                run()
            }
        })
    }
}
