import { findFlights, pick, type Flight } from './flights.ts'
import { readSearch, type Search } from './search.ts'

/** What makes the offers of one supplier different from the others. */
export type Catalogue = { supplier: string; idPrefix: string; size: number }

export type Offer = { id: string; index: number; priceCents: number; flight: Flight }

/** All offers for a search, with the prices of this minute. */
export function findOffers(catalogue: Catalogue, search: Search, now: number): Offer[] {
    return findFlights(catalogue.supplier, search, catalogue.size).map((flight, index) => ({
        id: offerId(catalogue, search, index),
        index,
        priceCents: totalPrice(flight, search.passengers, now),
        flight,
    }))
}

/** Finds an offer again by its id alone. Undefined: the id is wrong or the offer is sold out. */
export function findAvailableOffer(catalogue: Catalogue, id: string, now: number): Offer | undefined {
    const match = /^([A-Z]{2})-([A-Z]{3})-([A-Z]{3})-(\d{4}-\d\d-\d\d)-(\d)-(\d{1,2})$/.exec(id)
    if (match === null || match[1] !== catalogue.idPrefix) return undefined

    const search = readSearch(match[2], match[3], match[4], Number(match[5]))
    if (search === undefined) return undefined

    const offer = findOffers(catalogue, search, now).find((candidate) => candidate.id === id)

    return offer === undefined || isSoldOut(offer.flight, now) ? undefined : offer
}

/** Example: AL-LIS-BER-2027-03-14-2-0 is Alpha's first offer for 2 passengers. */
function offerId(catalogue: Catalogue, search: Search, index: number): string {
    const { origin, destination, date, passengers } = search

    return [catalogue.idPrefix, origin, destination, date, passengers, index].join('-')
}

/** About 40% of the offers get a new price every minute, at most 5% away from the normal fare. */
function totalPrice(flight: Flight, passengers: number, now: number): number {
    const drifts = pick(`${flight.key}|drifts`, 100) < 40
    if (!drifts) return flight.fareCents * passengers

    const change = pick(`${flight.key}|price|${minuteOf(now)}`, 1001) - 500 // hundredths of a percent

    return Math.round((flight.fareCents * (10_000 + change)) / 10_000) * passengers
}

/** About 5% of the offers are sold out in any minute. */
function isSoldOut(flight: Flight, now: number): boolean {
    return pick(`${flight.key}|sold out|${minuteOf(now)}`, 100) < 5
}

function minuteOf(now: number): number {
    return Math.floor(now / 60_000)
}

/** 25980 becomes "259.80". */
export function formatCents(cents: number): string {
    return `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, '0')}`
}
