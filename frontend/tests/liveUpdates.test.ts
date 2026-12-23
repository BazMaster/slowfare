import { describe, expect, it, vi } from 'vitest'
import { coalesce, newerSnapshot } from '../src/search/liveUpdates'
import { makeSnapshot } from './factories'

describe('newerSnapshot', () => {
    const shown = makeSnapshot({ version: 5 })

    it('takes a newer version', () => {
        const next = makeSnapshot({ version: 6 })
        expect(newerSnapshot(shown, next, 'search-1')).toBe(next)
    })

    it('ignores an older version that arrives late', () => {
        expect(newerSnapshot(shown, makeSnapshot({ version: 4 }), 'search-1')).toBe(shown)
    })

    it('ignores another search, even with a higher version', () => {
        expect(newerSnapshot(shown, makeSnapshot({ id: 'search-2', version: 9 }), 'search-1')).toBe(shown)
    })
})

describe('coalesce', () => {
    it('turns many calls during a request into one follow-up', async () => {
        const finish: (() => void)[] = []
        const load = vi.fn(() => new Promise<void>((resolve) => finish.push(resolve)))
        const run = coalesce(load)

        run()
        run()
        run()
        run()
        expect(load).toHaveBeenCalledTimes(1)

        finish[0]?.()
        await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(2))

        finish[1]?.()
        await Promise.resolve()
        await new Promise((resolve) => setTimeout(resolve))
        expect(load).toHaveBeenCalledTimes(2)
    })
})
