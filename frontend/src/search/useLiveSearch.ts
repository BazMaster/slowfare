import { useCallback, useEffect, useRef, useState } from 'react'
import { fetchSearch, NotFoundError } from '../api/client'
import { watchSearch } from '../api/realtime'
import type { Snapshot } from '../api/types'
import { coalesce, newerSnapshot, pollInterval } from './liveUpdates'

export type LiveSearch = {
    snapshot: Snapshot | null
    /** Server clock minus browser clock, in milliseconds. */
    clockOffset: number
    problem: 'not_found' | 'network' | null
    /** True while the WebSocket is connected. */
    connected: boolean
    refresh: () => void
}

const offsetFrom = (snapshot: Snapshot) => Date.parse(snapshot.server_time) - Date.now()

/**
 * Keeps one search up to date until it is completed.
 *
 * The snapshot from the API is the only source of truth. A WebSocket signal, a
 * new connection and the polling timer all do the same thing: load it again.
 * Give the component a `key` with the search id, so that each search starts clean.
 */
export function useLiveSearch(searchId: string, initial: Snapshot | null): LiveSearch {
    const [snapshot, setSnapshot] = useState(initial)
    const [clockOffset, setClockOffset] = useState(() => (initial ? offsetFrom(initial) : 0))
    const [problem, setProblem] = useState<LiveSearch['problem']>(null)
    const [connected, setConnected] = useState(false)
    const loader = useRef<() => void>(() => {})
    const refresh = useCallback(() => loader.current(), [])

    useEffect(() => {
        const abort = new AbortController()

        loader.current = coalesce(async () => {
            if (abort.signal.aborted) return
            try {
                const incoming = await fetchSearch(searchId, abort.signal)
                if (abort.signal.aborted) return
                setSnapshot((current) => newerSnapshot(current, incoming, searchId))
                setClockOffset(offsetFrom(incoming))
                setProblem(null)
            } catch (error) {
                if (abort.signal.aborted) return
                setProblem(error instanceof NotFoundError ? 'not_found' : 'network')
            }
        })

        return () => abort.abort()
    }, [searchId])

    const hasSnapshot = snapshot !== null
    useEffect(() => {
        if (!hasSnapshot) refresh()
    }, [hasSnapshot, refresh])

    const running = snapshot?.status === 'running' && problem !== 'not_found'
    useEffect(() => {
        if (!running) return
        return watchSearch(searchId, { onSignal: refresh, onConnectionChange: setConnected })
    }, [running, searchId, refresh])

    useEffect(() => {
        if (!running) return
        const timer = setInterval(refresh, pollInterval(connected))
        return () => clearInterval(timer)
    }, [running, connected, refresh])

    return { snapshot, clockOffset, problem, connected, refresh }
}
