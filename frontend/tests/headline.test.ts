import { expect, it } from 'vitest'
import { describeSearch } from '../src/search/headline'
import { at, makeOffer, makeRun, makeSnapshot } from './factories'

const answered = makeRun({ status: 'completed', source: 'live', offers_count: 1, first_offer_at: at(2.1), finished_at: at(2.1) })
const failed = makeRun({ key: 'two', status: 'failed', finished_at: at(1) })
const done = { status: 'completed', completed_at: at(30.4) } as const

it('counts offers while the search is running', () => {
    const headline = describeSearch(makeSnapshot({ offers: [makeOffer()], suppliers: [answered, makeRun({ key: 'two' })] }))
    expect(headline).toMatchObject({ title: '1 flight, 1 offer so far', detail: 'First offers after 2.1 s' })
})

it('counts a flight once, however many suppliers sell it', () => {
    const offers = [makeOffer(), makeOffer({ id: 'offer-2', supplier: 'two' }), makeOffer({ id: 'offer-3', flight_key: 'flight-2' })]
    expect(describeSearch(makeSnapshot({ ...done, offers, suppliers: [answered] })).title).toBe('2 flights, 3 offers')
})

it('gives both times when the search is completed', () => {
    const { detail } = describeSearch(makeSnapshot({ ...done, offers: [makeOffer()], suppliers: [answered] }))
    expect(detail).toBe('Completed in 30.4 s · First offers after 2.1 s')
})

it('tells an empty route from failed suppliers', () => {
    const empty = makeRun({ status: 'completed', source: 'live', finished_at: at(2) })
    expect(describeSearch(makeSnapshot({ ...done, suppliers: [empty] })).title).toBe('No flights found')
    expect(describeSearch(makeSnapshot({ ...done, suppliers: [empty, failed] })).detail).toContain('1 of 2 suppliers')
    expect(describeSearch(makeSnapshot({ ...done, suppliers: [failed] })).title).toBe('No supplier answered')
})

it('does not announce every new offer', () => {
    const announce = (count: number) =>
        describeSearch(makeSnapshot({ offers: Array.from({ length: count }, () => makeOffer()) })).announcement
    expect(announce(5)).toBe(announce(9))
})

it('does not announce the end again when an offer turns out to be sold out', () => {
    const announce = (offers: number) =>
        describeSearch(makeSnapshot({ ...done, offers: Array.from({ length: offers }, () => makeOffer()), suppliers: [answered] })).announcement
    expect(announce(9)).toBe(announce(8))
})

it('does not count a supplier that is not asked', () => {
    const skipped = makeRun({ key: 'two', status: 'skipped', finished_at: at(0) })
    expect(describeSearch(makeSnapshot({ suppliers: [makeRun(), skipped] })).detail).toContain('Asking 1 supplier.')
})
