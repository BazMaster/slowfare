import { describe, expect, it } from 'vitest'
import type { Offer } from '../src/api/types'
import { arrangeFlights, groupFlights } from '../src/offers/flights'
import { DEFAULT_VIEW, readView, writeView, type ListView } from '../src/offers/listView'
import { makeFlightOffer as offer } from './factories'

const ids = (offers: Offer[]) => groupFlights(offers).map((flight) => flight.offers.map(({ id }) => id))
const keys = (offers: Offer[], view: Partial<ListView>) =>
    arrangeFlights(groupFlights(offers), { ...DEFAULT_VIEW, ...view }).map((flight) => flight.key)

describe('grouping', () => {
    const cheap = offer('a', 'one', { key: 'x', price: 100 })
    const middle = offer('b', 'two', { key: 'x', price: 200 })
    const other = offer('c', 'one', { key: 'y', price: 150 })

    it('makes one flight of offers with the same key, cheapest offer first', () => {
        expect(ids([middle, other, cheap])).toEqual([['a', 'b'], ['c']])
    })

    it('gives the same result in whatever order the offers arrive', () => {
        const equal = offer('d', 'three', { key: 'x', price: 100 })
        const expected = [['a', 'd', 'b'], ['c']]
        expect(ids([cheap, middle, other, equal])).toEqual(expected)
        expect(ids([equal, other, middle, cheap])).toEqual(expected)
    })
})

describe('sorting', () => {
    const offers = [
        offer('late', 'one', { price: 100, minutes: 300, departs: '2027-03-14T20:00:00+00:00' }),
        offer('short', 'one', { price: 300, minutes: 100, departs: '2027-03-14T12:00:00+00:00' }),
        // 07:30 UTC, although the local time reads 09:30.
        offer('early', 'one', { price: 200, minutes: 200, departs: '2027-03-14T09:30:00+02:00' }),
        offer('second', 'one', { price: 400, minutes: 400, departs: '2027-03-14T08:00:00+00:00' }),
    ]

    it.each([
        ['price', ['late', 'early', 'short', 'second']],
        ['duration', ['short', 'early', 'late', 'second']],
        ['departure', ['early', 'second', 'short', 'late']],
    ] as const)('sorts by %s', (sort, expected) => {
        expect(keys(offers, { sort })).toEqual(expected)
    })

    it('puts the cheaper flight first when the chosen values are equal', () => {
        expect(keys([offer('b', 'one', { price: 200 }), offer('c', 'one', { price: 100 })], { sort: 'duration' })).toEqual(['c', 'b'])
    })

    it('does not depend on the order of arrival when everything is equal', () => {
        expect(keys([offer('b', 'one'), offer('a', 'two')], {})).toEqual(['a', 'b'])
        expect(keys([offer('a', 'two'), offer('b', 'one')], {})).toEqual(['a', 'b'])
    })
})

it('filters by the number of stops', () => {
    const offers = [0, 1, 2].map((stops) => offer(`stops-${stops}`, 'one', { stops }))
    expect(keys(offers, { maxStops: 0 })).toEqual(['stops-0'])
    expect(keys(offers, { maxStops: 1 })).toEqual(['stops-0', 'stops-1'])
    expect(keys(offers, { maxStops: null })).toHaveLength(3)
})

describe('the view in the address', () => {
    it.each<ListView>([
        { maxStops: 0, sort: 'duration' },
        { maxStops: 1, sort: 'departure' },
        { maxStops: null, sort: 'price' },
    ])('is read as it was written: %o', (view) => {
        const params = new URLSearchParams('search=abc&stops=1&sort=duration')
        writeView(params, view)
        expect(readView(params)).toEqual(view)
        expect(params.get('search')).toBe('abc')
    })

    it('leaves out defaults and ignores unknown values', () => {
        const params = new URLSearchParams('search=abc&stops=7&sort=luck')
        expect(readView(params)).toEqual(DEFAULT_VIEW)
        writeView(params, DEFAULT_VIEW)
        expect(params.toString()).toBe('search=abc')
    })
})
