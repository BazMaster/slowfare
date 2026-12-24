import type { Config } from './config.ts'
import { json, notFound, parseJsonObject, type Answer, type Clock, type SimRequest, type Supplier } from './http.ts'
import { findAvailableOffer, findOffers, formatCents, type Catalogue, type Offer } from './offers.ts'
import { readSearch } from './search.ts'

const CATALOGUE: Catalogue = { supplier: 'charlie', idPrefix: 'CH', size: 20 }
const PAGE_SIZE = 4
const UNRELIABLE_PAGE = 3

/** Charlie: the slow one. Sends results page by page, and page 3 fails at first. */
export function createCharlie(config: Config, clock: Clock): Supplier {
    const down = json(503, { error: 'try again later' })

    // Searches whose page 3 has already failed once. Asking for page 1 starts a search again.
    const alreadyFailed = new Set<string>()

    async function flights(request: SimRequest): Promise<Answer> {
        const query = request.url.searchParams
        const [origin, destination, ...rest] = (query.get('route') ?? '').split('-')
        const criteria = readSearch(origin, destination, query.get('day'), Number(query.get('travellers')))
        const page = Number(query.get('page'))
        if (criteria === undefined || rest.length > 0 || !Number.isInteger(page) || page < 1) {
            return json(400, { error: 'invalid request' })
        }

        const searchKey = `${origin}-${destination}|${criteria.date}|${criteria.passengers}`
        const hasFlights = findOffers(CATALOGUE, criteria, clock()).length > 0
        if (page === 1) alreadyFailed.delete(searchKey)
        if (page === UNRELIABLE_PAGE && hasFlights && !alreadyFailed.has(searchKey)) {
            alreadyFailed.add(searchKey)

            return down
        }

        await request.wait(config.charliePageDelayMs)
        const offers = findOffers(CATALOGUE, criteria, clock())
        const start = (page - 1) * PAGE_SIZE

        return json(200, {
            page,
            pages: Math.ceil(offers.length / PAGE_SIZE),
            results: offers.slice(start, start + PAGE_SIZE).map(toResult),
        })
    }

    async function priceCheck(request: SimRequest): Promise<Answer> {
        const { id } = parseJsonObject(await request.readBody())
        if (typeof id !== 'string') return json(400, { error: 'invalid request' })

        await request.wait(config.quoteDelayMs)
        const offer = findAvailableOffer(CATALOGUE, id, clock())
        if (offer === undefined) return json(200, { id, available: false })

        return json(200, { id, available: true, price: formatPrice(offer.priceCents) })
    }

    return {
        down,
        async handle(request) {
            const path = request.url.pathname
            if (request.method === 'GET' && path === '/charlie/flights') return flights(request)
            if (request.method === 'POST' && path === '/charlie/price-check') return priceCheck(request)

            return notFound()
        },
    }
}

function toResult(offer: Offer) {
    return {
        id: offer.id,
        price: formatPrice(offer.priceCents),
        hops: offer.flight.segments.map((segment) => ({
            code: `${segment.carrier}${segment.number}`,
            airports: [segment.from, segment.to],
            dep: segment.departure / 1000,
            depOffset: segment.departureOffset,
            arr: segment.arrival / 1000,
            arrOffset: segment.arrivalOffset,
        })),
    }
}

/** 125980 becomes "EUR 1,259.80". */
function formatPrice(cents: number): string {
    return `EUR ${formatCents(cents).replace(/\B(?=(\d{3})+\.)/g, ',')}`
}
