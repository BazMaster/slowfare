import type { Config } from './config.ts'
import type { Segment } from './flights.ts'
import { notFound, xml, type Answer, type Clock, type SimRequest, type Supplier } from './http.ts'
import { findAvailableOffer, findOffers, type Catalogue, type Offer } from './offers.ts'
import { readSearch } from './search.ts'

// 12 good journeys and one that has no fare.
const CATALOGUE: Catalogue = { supplier: 'bravo', idPrefix: 'BR', size: 13 }
const BROKEN_INDEX = 4

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']

/** Bravo: old XML. Its errors come with HTTP 200, except for invalid requests. */
export function createBravo(config: Config, clock: Clock): Supplier {
    async function search(request: SimRequest): Promise<Answer> {
        const query = request.url.searchParams
        const date = (query.get('date') ?? '').replace(/^(\d\d)(\d\d)(\d{4})$/, '$3-$2-$1')
        const passengers = Number(query.get('pax'))
        const criteria = readSearch(query.get('origin'), query.get('destination'), date, passengers)
        if (criteria === undefined) return error(400, 'INVALID_REQUEST', 'Check origin, destination, date and pax')

        await request.wait(config.bravoDelayMs)
        const journeys = findOffers(CATALOGUE, criteria, clock()).map(toJourney).join('')

        return xml(200, `<AvailabilityResponse><Journeys>${journeys}</Journeys></AvailabilityResponse>`)
    }

    async function price(request: SimRequest): Promise<Answer> {
        const ref = request.url.searchParams.get('ref')
        if (!ref) return error(400, 'INVALID_REQUEST', 'The ref is missing')

        await request.wait(config.quoteDelayMs)
        const offer = findAvailableOffer(CATALOGUE, ref, clock())
        if (offer === undefined || offer.index === BROKEN_INDEX) {
            return error(200, 'REF_NOT_FOUND', 'This journey is not available')
        }

        return xml(200, `<PriceResponse ref="${offer.id}">${toFare(offer)}</PriceResponse>`)
    }

    return {
        down: error(200, 'SYSTEM_DOWN', 'The system is not available'),
        async handle(request) {
            const path = request.url.pathname
            if (request.method === 'GET' && path === '/bravo/search.xml') return search(request)
            if (request.method === 'GET' && path === '/bravo/price.xml') return price(request)

            return notFound()
        },
    }
}

// The values below are our own codes and numbers, so they need no XML escaping.

function error(status: number, code: string, message: string): Answer {
    return xml(status, `<Error code="${code}">${message}</Error>`)
}

function toJourney(offer: Offer): string {
    const fare = offer.index === BROKEN_INDEX ? '' : toFare(offer)

    return `<Journey ref="${offer.id}">${fare}${offer.flight.segments.map(toLeg).join('')}</Journey>`
}

function toFare(offer: Offer): string {
    return `<Fare currency="EUR" decimals="2">${offer.priceCents}</Fare>`
}

function toLeg(segment: Segment): string {
    const number = String(segment.number).padStart(4, '0')
    const departure = toMoment('Departure', segment.departure, segment.departureOffset)
    const arrival = toMoment('Arrival', segment.arrival, segment.arrivalOffset)

    return `<Leg carrier="${segment.carrier}" number="${number}" origin="${segment.from}" destination="${segment.to}">${departure}${arrival}</Leg>`
}

/** <Departure date="14MAR27" time="0815" offset="+0100"/> */
function toMoment(tag: string, time: number, offset: number): string {
    const local = new Date(time + offset * 60_000)
    const year = twoDigits(local.getUTCFullYear() % 100)
    const date = `${twoDigits(local.getUTCDate())}${MONTHS[local.getUTCMonth()]}${year}`
    const clockTime = `${twoDigits(local.getUTCHours())}${twoDigits(local.getUTCMinutes())}`
    const offsetText = `+${twoDigits(Math.floor(offset / 60))}${twoDigits(offset % 60)}`

    return `<${tag} date="${date}" time="${clockTime}" offset="${offsetText}"/>`
}

function twoDigits(value: number): string {
    return String(value).padStart(2, '0')
}
