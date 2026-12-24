import type { Config } from './config.ts'
import { json, notFound, parseJsonObject, type Answer, type Clock, type SimRequest, type Supplier } from './http.ts'
import { findAvailableOffer, findOffers, formatCents, type Catalogue, type Offer } from './offers.ts'
import { readSearch } from './search.ts'

const CATALOGUE: Catalogue = { supplier: 'alpha', idPrefix: 'AL', size: 8 }
const FARES_PATH = '/alpha/v1/fares/'

/** Alpha: the fast one. Clean JSON. */
export function createAlpha(config: Config, clock: Clock): Supplier {
    async function search(request: SimRequest): Promise<Answer> {
        const input = parseJsonObject(await request.readBody())
        const criteria = readSearch(input.from, input.to, input.date, input.adults)
        if (criteria === undefined) return json(400, { message: 'Invalid search' })

        await request.wait(config.alphaDelayMs)
        const fares = findOffers(CATALOGUE, criteria, clock()).map(toFare)

        return json(200, { data: { currency: 'EUR', fares } })
    }

    async function quote(request: SimRequest, fareId: string): Promise<Answer> {
        await request.wait(config.quoteDelayMs)
        const offer = findAvailableOffer(CATALOGUE, fareId, clock())
        if (offer === undefined) return json(404, { message: 'Fare not found' })

        return json(200, { fareId, totalPrice: formatCents(offer.priceCents), currency: 'EUR' })
    }

    return {
        down: json(500, { message: 'Internal error' }),
        async handle(request) {
            const path = request.url.pathname
            if (request.method === 'POST' && path === '/alpha/v1/search') return search(request)
            if (request.method === 'GET' && path.startsWith(FARES_PATH)) {
                return quote(request, path.slice(FARES_PATH.length))
            }

            return notFound()
        },
    }
}

function toFare(offer: Offer) {
    return {
        fareId: offer.id,
        totalPrice: formatCents(offer.priceCents),
        segments: offer.flight.segments.map((segment) => ({
            flight: `${segment.carrier} ${segment.number}`,
            from: segment.from,
            to: segment.to,
            departsAt: isoWithOffset(segment.departure, segment.departureOffset),
            arrivesAt: isoWithOffset(segment.arrival, segment.arrivalOffset),
        })),
    }
}

/** 2027-03-14T08:15:00+01:00. Every offset in our airports is zero or positive. */
function isoWithOffset(time: number, offset: number): string {
    const local = new Date(time + offset * 60_000).toISOString().slice(0, 19)
    const hours = String(Math.floor(offset / 60)).padStart(2, '0')
    const minutes = String(offset % 60).padStart(2, '0')

    return `${local}+${hours}:${minutes}`
}
