import { hash } from 'node:crypto'
import { AIRPORT_CODES, distanceKm, offsetMinutes } from './airports.ts'
import type { Search } from './search.ts'

const MINUTE = 60_000

export type Segment = {
    carrier: string
    number: number
    from: string
    to: string
    /** Milliseconds since 1970, with the local offset in minutes next to it. */
    departure: number
    departureOffset: number
    arrival: number
    arrivalOffset: number
}

export type Flight = {
    /** Identifies one supplier's offer of a flight. The same key always gives the same flight. */
    key: string
    /** Price for one adult in cents, before price changes. */
    fareCents: number
    segments: Segment[]
}

/** Each supplier has an airline of its own. */
const CARRIERS: Record<string, string> = { alpha: 'VL', bravo: 'NW', charlie: 'KT' }

/** Some offers are flights of another supplier's airline, sold at a different price: index => whose flight, and which. */
const RESOLD: Record<string, Record<number, [supplier: string, index: number]>> = {
    bravo: { 2: ['alpha', 0], 7: ['alpha', 5] },
    charlie: { 3: ['alpha', 3], 6: ['alpha', 0], 8: ['bravo', 6], 13: ['bravo', 9] },
}

/** A number from 0 to size - 1 that looks random but is always the same for the same text. */
export function pick(text: string, size: number): number {
    return parseInt(hash('sha256', text).slice(0, 8), 16) % size
}

export function findFlights(supplier: string, search: Search, count: number): Flight[] {
    const known = AIRPORT_CODES.includes(search.origin) && AIRPORT_CODES.includes(search.destination)
    if (!known) return []

    return Array.from({ length: count }, (_, index) => findFlight(supplier, search, index))
}

function findFlight(supplier: string, search: Search, index: number): Flight {
    const original = RESOLD[supplier]?.[index]
    if (original === undefined) return createFlight(supplier, search, index)

    // The same plane at the same time. Only the price, its changes and the free seats are the reseller's own.
    const flight = createFlight(original[0], search, original[1])
    const key = flightKey(supplier, search, index)
    const percent = 94 + pick(`${key}|resale`, 13) // 94% to 106%

    return { ...flight, key, fareCents: Math.round((flight.fareCents * percent) / 100) }
}

function flightKey(supplier: string, { origin, destination, date }: Search, index: number): string {
    return `${supplier}|${origin}|${destination}|${date}|${index}`
}

function createFlight(supplier: string, search: Search, index: number): Flight {
    const { origin, destination, date } = search
    const key = flightKey(supplier, search, index)
    const carrier = CARRIERS[supplier]!

    // Local departure between 06:00 and 20:55, in steps of 5 minutes.
    const minutesAfterMidnight = 6 * 60 + 5 * pick(`${key}|departure`, 180)
    const departure = localMidnight(origin, date) + minutesAfterMidnight * MINUTE

    // Every second flight has one stop.
    const isDirect = index % 2 === 0
    if (isDirect) {
        const segment = createSegment(`${key}|1`, carrier, origin, destination, departure)

        return { key, fareCents: fare(key, origin, destination, isDirect), segments: [segment] }
    }

    const stop = chooseStop(key, origin, destination)
    const first = createSegment(`${key}|1`, carrier, origin, stop, departure)
    const connectionMinutes = 50 + 5 * pick(`${key}|connection`, 27) // 50 to 180
    const second = createSegment(`${key}|2`, carrier, stop, destination, first.arrival + connectionMinutes * MINUTE)

    return { key, fareCents: fare(key, origin, destination, isDirect), segments: [first, second] }
}

function createSegment(key: string, carrier: string, from: string, to: string, departure: number): Segment {
    // 40 minutes for take-off and landing, then 13 km a minute, rounded to 5 minutes.
    const minutes = 5 * Math.round((40 + distanceKm(from, to) / 13) / 5)
    const arrival = departure + minutes * MINUTE

    return {
        carrier,
        number: 100 + pick(`${key}|number`, 900),
        from,
        to,
        departure,
        departureOffset: offsetMinutes(from, departure),
        arrival,
        arrivalOffset: offsetMinutes(to, arrival),
    }
}

/** One of the four airports with the smallest detour. */
function chooseStop(key: string, origin: string, destination: string): string {
    const detour = (stop: string) => distanceKm(origin, stop) + distanceKm(stop, destination)
    const stops = AIRPORT_CODES.filter((code) => code !== origin && code !== destination)
        .sort((a, b) => detour(a) - detour(b))
        .slice(0, 4)

    return stops[pick(`${key}|stop`, stops.length)]!
}

function fare(key: string, origin: string, destination: string, isDirect: boolean): number {
    const base = 3000 + 4 * distanceKm(origin, destination)
    const variation = 80 + pick(`${key}|fare`, 61) // 80% to 140%
    const stopDiscount = isDirect ? 100 : 85
    const cabin = pick(`${key}|cabin`, 10) === 0 ? 5 : 1 // about 10% are business class

    return Math.round((base * variation * stopDiscount * cabin) / 10_000)
}

/**
 * The moment from which "minutes after midnight" gives the right local time during the day.
 * European clocks change before 06:00, so the offset at noon is right for every departure.
 */
function localMidnight(airport: string, date: string): number {
    const noonUtc = Date.parse(`${date}T12:00:00Z`)

    return Date.parse(`${date}T00:00:00Z`) - offsetMinutes(airport, noonUtc) * MINUTE
}
