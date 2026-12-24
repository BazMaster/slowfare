import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Offer, Selection, Snapshot, Supplier } from '../src/api/types'
import { App } from '../src/App'
import { at, makeOffer, makeRun, makeSnapshot } from './factories'

vi.mock('../src/api/realtime', () => ({ watchSearch: () => () => {} }))

type Answer = { status?: number; body: unknown }
type Handler = (body: Record<string, unknown>) => Answer

/** Answers for "METHOD /path". A missing one gives 404, like the real API. */
let api: Record<string, Handler>

const supplier: Supplier = {
    key: 'one',
    name: 'Supplier One',
    mode: 'normal',
    circuit: { state: 'closed', retry_at: null },
}
const offer = makeOffer()
const completed = makeSnapshot({
    status: 'completed',
    completed_at: at(3),
    server_time: at(3),
    offers: [offer],
    suppliers: [makeRun({ status: 'completed', source: 'live', offers_count: 1, first_offer_at: at(2), finished_at: at(3) })],
})

beforeEach(() => {
    api = {
        'GET /api/airports': () => ({ body: { data: [{ code: 'LIS', city: 'Lisbon' }, { code: 'BER', city: 'Berlin' }] } }),
        'GET /api/suppliers': () => ({ body: { data: [supplier] } }),
        'GET /api/searches/search-1': () => ({ body: { data: completed } }),
    }
    vi.stubGlobal('fetch', async (path: string, init: RequestInit = {}) => {
        const handler = api[`${init.method ?? 'GET'} ${path}`]
        const body = typeof init.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : {}
        const answer: Answer = handler ? handler(body) : { status: 404, body: { message: 'Not found.' } }
        return Response.json(answer.body, { status: answer.status ?? 200 })
    })
})

const openSearch = () => {
    window.history.replaceState(null, '', '/?search=search-1')
    render(<App />)
}

describe('search', () => {
    it('shows a validation message at its field', async () => {
        api['POST /api/searches'] = () => ({
            status: 422,
            body: { message: 'Invalid.', errors: { departure_date: ['Choose today or a later date.'] } },
        })
        render(<App />)

        await userEvent.click(screen.getByRole('button', { name: 'Search' }))

        const date = screen.getByLabelText('Date')
        await waitFor(() => expect(date.getAttribute('aria-invalid')).toBe('true'))
        const message = document.getElementById(date.getAttribute('aria-describedby') ?? '')
        expect(message?.textContent).toBe('Choose today or a later date.')
        expect(screen.getByLabelText('To').getAttribute('aria-invalid')).toBe('false')
    })

    it('puts a new search in the URL, and the back button leaves it', async () => {
        const snapshot: Snapshot = { ...completed, id: 'search-2' }
        api['POST /api/searches'] = () => ({ status: 201, body: { data: snapshot } })
        render(<App />)

        await userEvent.click(screen.getByRole('button', { name: 'Search' }))
        expect(await screen.findByRole('heading', { name: '1 flight, 1 offer' })).toBeTruthy()
        expect(window.location.search).toBe('?search=search-2')

        window.history.back()
        expect(await screen.findByRole('heading', { name: /first fares/ })).toBeTruthy()
    })

    it('says so when the visitor joined a running search', async () => {
        api['POST /api/searches'] = () => ({ status: 200, body: { data: completed } })
        render(<App />)
        await userEvent.click(screen.getByRole('button', { name: 'Search' }))
        expect(await screen.findByText(/already running/)).toBeTruthy()
    })

    it('restores a search from the URL', async () => {
        openSearch()
        expect(await screen.findByText('€259.80')).toBeTruthy()
    })

    it('shows the age of live prices on a page that stays open', async () => {
        vi.useFakeTimers({ now: Date.parse(at(3)) })
        try {
            openSearch()
            await act(() => vi.advanceTimersByTimeAsync(0))
            expect(screen.getByText('€259.80')).toBeTruthy()

            // The price was checked at 2 s and stays fresh for 120 s.
            await act(() => vi.advanceTimersByTimeAsync(105_000))
            expect(screen.queryByText(/Cached price/)).toBeNull()

            await act(() => vi.advanceTimersByTimeAsync(15_000))
            expect(screen.getByText('Cached price, 2 min old')).toBeTruthy()
        } finally {
            vi.useRealTimers()
        }
    })

    it('explains a search that no longer exists', async () => {
        delete api['GET /api/searches/search-1']
        openSearch()
        expect(await screen.findByRole('heading', { name: 'This search is gone' })).toBeTruthy()
    })
})

describe('price check', () => {
    it('selects a changed price only after the visitor accepts it', async () => {
        const repriced: Offer = { ...offer, price: { amount_minor: 27220, currency: 'EUR' } }
        const expectedAmounts: unknown[] = []
        api['POST /api/offers/offer-1/select'] = ({ expected_amount_minor }) => {
            expectedAmounts.push(expected_amount_minor)
            const data: Selection =
                expected_amount_minor === 27220
                    ? { status: 'confirmed', offer: repriced, previous_price: null }
                    : { status: 'price_changed', offer: repriced, previous_price: offer.price }
            return { body: { data } }
        }
        openSearch()

        await userEvent.click(await screen.findByRole('button', { name: /^Select/ }))
        const dialog = within(await screen.findByRole('dialog', { name: 'The price has changed' }))
        expect(dialog.getByText('€259.80')).toBeTruthy()
        expect(dialog.getByText('€272.20')).toBeTruthy()

        await userEvent.click(dialog.getByRole('button', { name: 'Accept new price' }))
        expect(await screen.findByRole('dialog', { name: 'Price confirmed' })).toBeTruthy()
        expect(expectedAmounts).toEqual([25980, 27220])
    })

    it('offers to try again when the check fails', async () => {
        api['POST /api/offers/offer-1/select'] = () => ({ status: 500, body: {} })
        openSearch()

        await userEvent.click(await screen.findByRole('button', { name: /^Select/ }))
        const dialog = within(await screen.findByRole('dialog', { name: 'The price could not be checked' }))
        expect(dialog.getByRole('button', { name: 'Try again' })).toBeTruthy()
    })
})

it('breaks a supplier and explains the breaker', async () => {
    let current = supplier
    api['GET /api/suppliers'] = () => ({ body: { data: [current] } })
    api['PUT /api/suppliers/one/mode'] = ({ mode }) => {
        const retry_at = new Date(Date.now() + 20_000).toISOString()
        current = { ...supplier, mode: mode as Supplier['mode'], circuit: { state: 'open', retry_at } }
        return { body: { data: current } }
    }
    render(<App />)

    await userEvent.click(await screen.findByRole('button', { name: 'Break supplier: Supplier One' }))

    expect(await screen.findByRole('button', { name: 'Repair supplier: Supplier One' })).toBeTruthy()
    expect(screen.getByText('Breaker open.')).toBeTruthy()
    expect(screen.getByText(/A test call is allowed in \d+ s/)).toBeTruthy()
})
