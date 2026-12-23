import { render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { SupplierTimeline } from '../src/search/SupplierTimeline'
import { axisLength, axisTicks, timelineRow } from '../src/search/timeline'
import { at, makeRun, makeSnapshot, START } from './factories'

const row = (name: string) => within(screen.getByRole('heading', { name }).closest('li')!)

describe('SupplierTimeline', () => {
    it('shows in words what happened to every supplier', () => {
        const snapshot = makeSnapshot({
            status: 'completed',
            completed_at: at(45),
            suppliers: [
                makeRun({ key: 'a', name: 'Quick', status: 'completed', source: 'live', offers_count: 5, first_offer_at: at(2.1), finished_at: at(2.1) }),
                makeRun({ key: 'b', name: 'Stored', status: 'completed', source: 'cache', offers_count: 1, started_at: null, first_offer_at: at(0), finished_at: at(0) }),
                makeRun({ key: 'c', name: 'Broken', status: 'failed', error: 'The supplier answered with an error.', finished_at: at(0.4) }),
                makeRun({ key: 'd', name: 'Slow', status: 'timed_out', source: 'live', offers_count: 8, first_offer_at: at(6), finished_at: at(45) }),
                makeRun({ key: 'e', name: 'Guarded', status: 'skipped', source: 'cache', offers_count: 3, started_at: null, finished_at: at(0) }),
                makeRun({ key: 'f', name: 'Stored empty', status: 'completed', source: 'cache', started_at: null, finished_at: at(0) }),
            ],
        })
        render(<SupplierTimeline snapshot={snapshot} clockOffset={0} connected />)

        expect(row('Quick').getByText('Answered')).toBeTruthy()
        expect(row('Quick').getByText('5 offers')).toBeTruthy()
        expect(row('Quick').getByText('2.1 s')).toBeTruthy()
        expect(row('Quick').queryByText('Cached')).toBeNull()
        expect(row('Stored').getByText('Cached')).toBeTruthy()
        expect(row('Stored empty').getByText('No offers, no call needed')).toBeTruthy()
        expect(row('Broken').getByText('Failed')).toBeTruthy()
        expect(row('Broken').getByText('The supplier answered with an error.')).toBeTruthy()
        expect(row('Slow').getByText('Too slow')).toBeTruthy()
        expect(row('Guarded').getByText('Not called')).toBeTruthy()
        expect(row('Guarded').getByText('Showing 3 cached offers')).toBeTruthy()
    })

    it('uses the server clock for a running supplier when the browser clock is wrong', () => {
        vi.useFakeTimers({ now: START + 3_600_000 })
        const clockOffset = START + 7_000 - Date.now()

        render(<SupplierTimeline snapshot={makeSnapshot()} clockOffset={clockOffset} connected />)

        expect(row('Supplier One').getByText('7.0 s')).toBeTruthy()
        expect(row('Supplier One').getByText('Waiting')).toBeTruthy()
    })
})

describe('time axis', () => {
    it('reaches to the deadline while running and to the end when completed', () => {
        expect(axisLength(makeSnapshot(), START + 3_000)).toBe(45_000)
        expect(axisLength(makeSnapshot(), START + 50_000)).toBe(50_000)

        const completed = makeSnapshot({ status: 'completed', completed_at: at(30) })
        expect(axisLength(completed, START + 90_000)).toBe(30_000)
    })

    it('places a bar and its first offers', () => {
        const run = makeRun({ source: 'live', offers_count: 4, first_offer_at: at(9) })
        expect(timelineRow(run, makeSnapshot(), START + 18_000).bar).toEqual({ left: 0, width: 40, firstOffer: 20 })
    })

    it('labels round seconds', () => {
        expect(axisTicks(45_000)).toEqual([0, 10, 20, 30, 40])
        expect(axisTicks(5_000)).toEqual([0, 1, 2, 3, 4, 5])
    })
})
