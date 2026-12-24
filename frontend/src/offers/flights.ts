import type { Offer } from '../api/types'
import type { ListView, SortKey } from './listView'

/** One flight with the offers of every supplier that sells it. */
export type Flight = {
    key: string
    itinerary: Offer['itinerary']
    /** Cheapest first, never empty. */
    offers: [Offer, ...Offer[]]
}

/**
 * Built from the whole snapshot every time, so it does not matter in which order offers
 * arrive, change or disappear. The server decides which offers are the same flight.
 */
export function groupFlights(offers: Offer[]): Flight[] {
    const flights = new Map<string, Flight>()

    for (const offer of [...offers].sort(cheapestOffer)) {
        const flight = flights.get(offer.flight_key)
        if (flight) flight.offers.push(offer)
        else flights.set(offer.flight_key, { key: offer.flight_key, itinerary: offer.itinerary, offers: [offer] })
    }

    return [...flights.values()]
}

export function countFlights(offers: Offer[]): number {
    return new Set(offers.map((offer) => offer.flight_key)).size
}

export function arrangeFlights(flights: Flight[], { maxStops, sort }: ListView): Flight[] {
    return flights
        .filter(({ itinerary }) => maxStops === null || itinerary.stops <= maxStops)
        .sort((a, b) => ORDERS[sort](a, b) || ORDERS.price(a, b) || compareText(a.key, b.key))
}

const ORDERS: Record<SortKey, (a: Flight, b: Flight) => number> = {
    price: (a, b) => a.offers[0].price.amount_minor - b.offers[0].price.amount_minor,
    duration: (a, b) => a.itinerary.duration_minutes - b.itinerary.duration_minutes,
    departure: (a, b) => departure(a) - departure(b),
}

const departure = ({ itinerary }: Flight) => Date.parse(itinerary.segments[0]?.departs_at ?? '')

// Equal prices need a fixed order too, or rows would change places without a reason.
const cheapestOffer = (a: Offer, b: Offer) =>
    a.price.amount_minor - b.price.amount_minor || compareText(a.supplier, b.supplier) || compareText(a.id, b.id)

const compareText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)
