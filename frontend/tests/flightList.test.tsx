import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Offer, Selection, Snapshot } from '../src/api/types'
import { App } from '../src/App'
import { at, makeFlightOffer, makeRun, makeSnapshot } from './factories'

/** Sends the page a WebSocket signal: "there is something new". */
let signal: () => void

vi.mock('../src/api/realtime', () => ({
    watchSearch: (_id: string, { onSignal }: { onSignal: () => void }) => {
        signal = onSignal
        return () => {}
    },
}))

const suppliers = [makeRun(), makeRun({ key: 'two', name: 'Supplier Two' })]
const direct = makeFlightOffer('direct-one', 'one', { key: 'direct', price: 20000, minutes: 200 })
const directElsewhere = makeFlightOffer('direct-two', 'two', { key: 'direct', price: 18000, minutes: 200 })
const withStop = makeFlightOffer('stop-one', 'one', {
    key: 'stop',
    price: 19000,
    minutes: 400,
    stops: 1,
    departs: '2027-03-14T06:30:00+00:00',
})

let snapshot: Snapshot
let answers: Record<string, () => Selection | null>

beforeEach(() => {
    answers = {}
    snapshot = makeSnapshot({ suppliers, offers: [withStop, direct] })
    vi.stubGlobal('fetch', async (path: string, init: RequestInit = {}) => {
        // Not a real Response: reading its body takes an unknown time, and `receive` has to know when the page is ready.
        const reply = (data: unknown, status = 200) =>
            ({ status, ok: status < 400, headers: new Headers(), json: async () => ({ data }) }) as Response
        if (path === '/api/searches' && init.method === 'POST') return reply({ ...snapshot, id: 'search-2' }, 201)
        if (path.startsWith('/api/searches/')) return reply({ ...snapshot, id: path.split('/').at(-1) })
        const selection = answers[path.split('/')[3] ?? '']?.()
        if (selection) return reply(selection)
        return path === '/api/airports' || path === '/api/suppliers' ? reply([]) : reply(null, 404)
    })
})

const open = async (query = '') => {
    window.history.replaceState(null, '', `/?search=search-1${query}`)
    const page = render(<App />)
    await screen.findByRole('heading', { name: 'Flights' })
    return page
}

/** The server has a new state of the search, and the page hears about it. */
const receive = async (offers: Offer[], part: Partial<Snapshot> = {}) => {
    snapshot = { ...snapshot, ...part, version: snapshot.version + 1, offers }
    await act(async () => {
        signal()
        await new Promise((resolve) => setTimeout(resolve, 0))
    })
}

const cards = () => [...document.querySelectorAll<HTMLElement>('.flight')]
const prices = () => cards().map((card) => card.querySelector('.offer-price p')?.textContent)
const supplierOffers = () => [...document.querySelectorAll('.supplier-offer')].map((row) => row.textContent)
const radio = (name: string) => screen.getByRole<HTMLInputElement>('radio', { name })
const checked = (offer: Offer, status: Selection['status'], previous: Offer | null = null): Selection => ({
    status,
    offer,
    previous_price: previous?.price ?? null,
})

describe('one flight from several suppliers', () => {
    it('is one card that takes the lowest price when a cheaper supplier answers later', async () => {
        await open()
        expect(prices()).toEqual(['€190.00', '€200.00'])
        const card = cards()[1]

        await receive([directElsewhere, withStop, direct])

        expect(prices()).toEqual(['€180.00', '€190.00'])
        // The same element moved. It was not built again, so focus and open details survive.
        expect(cards()[0]).toBe(card)
        expect(screen.getByRole('heading', { name: '2 flights, 3 offers so far' })).toBeTruthy()
    })

    it('stays open while offers arrive, and lists every supplier with its own price', async () => {
        snapshot.offers = [directElsewhere, direct]
        await open()
        expect(supplierOffers()).toEqual([])

        const compare = screen.getByRole('button', { name: 'Compare 2 offers for the 08:15 flight' })
        compare.focus()
        await userEvent.keyboard('{Enter}')
        await receive([{ ...directElsewhere, price: { amount_minor: 21000, currency: 'EUR' } }, withStop, direct])

        expect(supplierOffers()).toEqual([
            expect.stringMatching(/^Supplier One€200\.00/),
            expect.stringMatching(/^Supplier Two€210\.00/),
        ])
        expect(document.activeElement).toBe(compare)
        expect(compare.getAttribute('aria-expanded')).toBe('true')
    })

    it('has nothing to compare when only one supplier sells it', async () => {
        await open()
        expect(screen.queryByRole('button', { name: /^Compare/ })).toBeNull()
    })

    it('checks the chosen offer, not the cheapest one', async () => {
        snapshot.offers = [directElsewhere, direct]
        answers['direct-one'] = () => checked(direct, 'confirmed')
        await open()

        await userEvent.click(screen.getByRole('button', { name: /^Compare/ }))
        await userEvent.click(screen.getByRole('button', { name: 'Select 08:15 flight for €200.00 from Supplier One' }))

        const dialog = within(await screen.findByRole('dialog', { name: 'Price confirmed' }))
        expect(dialog.getByText(/Supplier One/)).toBeTruthy()
        expect(dialog.queryByText(/sells the same flight/)).toBeNull()
    })

    it('continues with the next supplier when the cheapest offer is sold out', async () => {
        snapshot.offers = [directElsewhere, direct]
        answers['direct-two'] = () => {
            snapshot = { ...snapshot, version: snapshot.version + 1, offers: [direct] }
            return checked(directElsewhere, 'unavailable')
        }
        await open()

        await userEvent.click(screen.getByRole('button', { name: 'Select 08:15 flight for €180.00 from Supplier Two' }))
        const dialog = within(await screen.findByRole('dialog', { name: 'No longer available' }))
        expect(await dialog.findByText(/^Supplier One sells the same flight for €200\.00\. Baggage and fare rules may differ\.$/)).toBeTruthy()

        await userEvent.click(dialog.getByRole('button', { name: 'Back to offers' }))
        expect(prices()).toEqual(['€200.00'])
        expect(screen.getByRole('button', { name: 'Select 08:15 flight for €200.00 from Supplier One' })).toBeTruthy()
    })

    it('offers the other supplier when the cheapest offer becomes more expensive', async () => {
        const repriced = { ...directElsewhere, price: { amount_minor: 23000, currency: 'EUR' } }
        snapshot.offers = [directElsewhere, direct]
        answers['direct-two'] = () => {
            snapshot = { ...snapshot, version: snapshot.version + 1, offers: [direct, repriced] }
            return checked(repriced, 'price_changed', directElsewhere)
        }
        await open()

        await userEvent.click(screen.getByRole('button', { name: /from Supplier Two$/ }))
        const dialog = within(await screen.findByRole('dialog', { name: 'The price has changed' }))
        expect(dialog.getByText(/^Supplier One sells the same flight for €200\.00\. Baggage and fare rules may differ\.$/)).toBeTruthy()

        await userEvent.click(dialog.getByRole('button', { name: 'Keep looking' }))
        await waitFor(() => expect(prices()).toEqual(['€200.00']))
    })

    it('loads the list again when somebody else already found the offer sold out', async () => {
        snapshot.offers = [directElsewhere, direct]
        await open()
        snapshot = { ...snapshot, version: 2, offers: [direct] }

        await userEvent.click(screen.getByRole('button', { name: /from Supplier Two$/ })) // The API answers 404.

        await screen.findByRole('dialog', { name: 'No longer available' })
        await waitFor(() => expect(prices()).toEqual(['€200.00']))
    })

    it('gives the focus a new place when the button is gone with the last offer', async () => {
        snapshot.offers = [direct]
        await open()
        snapshot = { ...snapshot, version: 2, offers: [] }
        await userEvent.click(screen.getByRole('button', { name: /^Select/ }))
        await userEvent.click(await screen.findByRole('button', { name: 'Back to offers' }))

        expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Flights' }))
    })
})

describe('focus', () => {
    it('moves to the heading when the list changes after the dialog is closed', async () => {
        await open()
        const select = screen.getByRole('button', { name: /€200\.00/ })
        select.focus()
        await receive([withStop, direct])
        expect(document.activeElement).toBe(select)

        await receive([withStop])
        expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Flights' }))
    })

    it('stays where it is when something else on the page is in use', async () => {
        await open()
        screen.getByRole('button', { name: /€200\.00/ }).focus()
        const date = screen.getByLabelText('Date')
        date.focus()
        await receive([withStop])
        expect(document.activeElement).toBe(date)
    })
})

describe('filter and order', () => {
    it('tells screen readers about a change of the view, but not about every offer', async () => {
        await open()
        await userEvent.click(radio('Direct'))
        const message = screen.getByText('Showing 1 of 2 flights, sorted by price.')
        expect(message.closest('[role=status]')).toBeTruthy()

        await receive([withStop, direct, makeFlightOffer('new', 'two')])
        expect(message.textContent).toBe('Showing 1 of 2 flights, sorted by price.')
    })

    it('applies to offers that are here and to those that arrive later', async () => {
        await open()
        await userEvent.click(radio('Direct'))
        expect(prices()).toEqual(['€200.00'])
        expect(screen.getByText(/Showing 1 of 2\. /)).toBeTruthy()

        const cheaperStop = makeFlightOffer('stop-two', 'two', { price: 5000, stops: 1 })
        const cheaperDirect = makeFlightOffer('new', 'two', { price: 6000 })
        await receive([cheaperStop, cheaperDirect, withStop, direct])

        expect(prices()).toEqual(['€60.00', '€200.00'])
    })

    it('puts new offers in their place in the chosen order', async () => {
        await open()
        await userEvent.click(radio('Duration'))
        expect(prices()).toEqual(['€200.00', '€190.00'])

        await receive([withStop, direct, makeFlightOffer('new', 'two', { price: 30000, minutes: 300 })])
        expect(prices()).toEqual(['€200.00', '€300.00', '€190.00'])
    })

    it('works with the arrow keys', async () => {
        await open()
        radio('Price').focus()
        await userEvent.keyboard('{ArrowRight}{ArrowRight}')

        expect(radio('Departure').checked).toBe(true)
        expect(prices()).toEqual(['€190.00', '€200.00'])
        expect(window.location.search).toBe('?search=search-1&sort=departure')
    })

    it('survives a reload', async () => {
        const page = await open()
        await userEvent.click(radio('Direct'))
        await userEvent.click(radio('Duration'))
        expect(window.location.search).toBe('?search=search-1&stops=0&sort=duration')
        page.unmount()

        render(<App />)
        await screen.findByRole('heading', { name: 'Flights' })
        expect(radio('Direct').checked).toBe(true)
        expect(radio('Duration').checked).toBe(true)
        expect(prices()).toEqual(['€200.00'])
    })

    it('goes along to a new search, and "Back" brings the filter of the old one', async () => {
        await open()
        await userEvent.click(radio('Direct'))
        await userEvent.click(screen.getByRole('button', { name: 'Search' }))
        await waitFor(() => expect(window.location.search).toBe('?search=search-2&stops=0'))
        await userEvent.click(radio('Any'))
        expect(prices()).toHaveLength(2)

        window.history.back()

        await waitFor(() => expect(window.location.search).toBe('?search=search-1&stops=0'))
        await waitFor(() => expect(prices()).toEqual(['€200.00']))
    })

    it('says when it hides everything, and can be cleared without changing the order', async () => {
        snapshot.offers = [withStop]
        await open('&stops=0&sort=duration')
        const status = screen.getByText('No direct flights yet. Some suppliers are still answering.')
        expect(status.closest('[role=status]')).toBeTruthy()

        await receive([withStop], { status: 'completed', completed_at: at(30) })
        expect(screen.getByText('No direct flights in this search.')).toBeTruthy()

        await userEvent.click(screen.getByRole('button', { name: 'Show all flights' }))
        expect(prices()).toEqual(['€190.00'])
        expect(window.location.search).toBe('?search=search-1&sort=duration')
        expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Flights' }))
    })

    it('resets the filter and the order together', async () => {
        await open('&stops=0&sort=duration')
        await userEvent.click(screen.getByRole('button', { name: 'Reset' }))

        expect(prices()).toEqual(['€190.00', '€200.00'])
        expect(window.location.search).toBe('?search=search-1')
        expect(screen.queryByRole('button', { name: 'Reset' })).toBeNull()
    })

    it('keeps the details of a flight open while the filter hides it', async () => {
        snapshot.offers = [withStop, { ...withStop, id: 'stop-two', supplier: 'two' }, direct]
        await open()
        await userEvent.click(screen.getByRole('button', { name: /^Compare/ }))
        await userEvent.click(radio('Direct'))
        expect(supplierOffers()).toHaveLength(0)
        await userEvent.click(radio('Any'))
        expect(supplierOffers()).toHaveLength(2)
    })
})
