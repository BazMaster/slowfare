import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchSearch, NotFoundError } from '../src/api/client'
import { watchSearch } from '../src/api/realtime'
import { useLiveSearch } from '../src/search/useLiveSearch'
import { at, makeSnapshot } from './factories'

vi.mock('../src/api/client', async (original) => ({ ...(await original<object>()), fetchSearch: vi.fn() }))
vi.mock('../src/api/realtime', () => ({ watchSearch: vi.fn() }))

const load = vi.mocked(fetchSearch)
const stopWatching = vi.fn()
let socket: Parameters<typeof watchSearch>[1]

const advance = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

beforeEach(() => {
    vi.useFakeTimers()
    load.mockReset()
    stopWatching.mockReset()
    vi.mocked(watchSearch).mockImplementation((_id, listener) => {
        socket = listener
        return stopWatching
    })
})

describe('useLiveSearch', () => {
    it('loads the snapshot again after a signal', async () => {
        load.mockResolvedValue(makeSnapshot({ version: 2 }))
        const { result } = renderHook(() => useLiveSearch('search-1', makeSnapshot()))
        expect(load).not.toHaveBeenCalled()

        act(() => socket.onSignal())
        await advance(0)

        expect(result.current.snapshot?.version).toBe(2)
    })

    it('polls every 2 s without a socket and every 10 s with one', async () => {
        load.mockResolvedValue(makeSnapshot())
        renderHook(() => useLiveSearch('search-1', makeSnapshot()))

        await advance(4_000)
        expect(load).toHaveBeenCalledTimes(2)

        act(() => socket.onConnectionChange(true))
        await advance(9_000)
        expect(load).toHaveBeenCalledTimes(2)
        await advance(1_000)
        expect(load).toHaveBeenCalledTimes(3)
    })

    it('stops polling and listening when the search is completed', async () => {
        load.mockResolvedValue(makeSnapshot({ version: 2, status: 'completed', completed_at: at(3) }))
        renderHook(() => useLiveSearch('search-1', makeSnapshot()))

        await advance(2_000)
        await advance(60_000)

        expect(load).toHaveBeenCalledTimes(1)
        expect(stopWatching).toHaveBeenCalled()
    })

    it('keeps the last results while the network is down, then recovers', async () => {
        load.mockRejectedValueOnce(new Error('offline')).mockResolvedValue(makeSnapshot({ version: 3 }))
        const { result } = renderHook(() => useLiveSearch('search-1', makeSnapshot()))

        await advance(2_000)
        expect(result.current).toMatchObject({ problem: 'network', snapshot: { version: 1 } })

        await advance(2_000)
        expect(result.current).toMatchObject({ problem: null, snapshot: { version: 3 } })
    })

    it('reports a search that does not exist', async () => {
        load.mockRejectedValue(new NotFoundError())
        const { result } = renderHook(() => useLiveSearch('search-1', null))

        await advance(0)

        expect(result.current.problem).toBe('not_found')
    })
})
