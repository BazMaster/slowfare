import type { Offer, Snapshot, SupplierRun } from '../src/api/types'

export const START = Date.parse('2027-03-01T10:00:00Z')

/** ISO time, some seconds after the start of the search. */
export const at = (seconds: number) => new Date(START + seconds * 1000).toISOString()

export function makeRun(part: Partial<SupplierRun> = {}): SupplierRun {
    return {
        key: 'one',
        name: 'Supplier One',
        status: 'running',
        source: null,
        offers_count: 0,
        error: null,
        started_at: at(0),
        first_offer_at: null,
        finished_at: null,
        ...part,
    }
}

export function makeOffer(part: Partial<Offer> = {}): Offer {
    return {
        id: 'offer-1',
        supplier: 'one',
        price: { amount_minor: 25980, currency: 'EUR' },
        price_state: 'live',
        price_checked_at: at(2),
        itinerary: {
            duration_minutes: 200,
            stops: 0,
            segments: [
                {
                    flight_number: 'ZZ 204',
                    origin: 'LIS',
                    destination: 'BER',
                    departs_at: '2027-03-14T08:15:00+00:00',
                    arrives_at: '2027-03-14T12:35:00+01:00',
                },
            ],
        },
        ...part,
    }
}

export function makeSnapshot(part: Partial<Snapshot> = {}): Snapshot {
    return {
        id: 'search-1',
        version: 1,
        status: 'running',
        server_time: at(1),
        started_at: at(0),
        deadline_at: at(45),
        completed_at: null,
        criteria: { origin: 'LIS', destination: 'BER', departure_date: '2027-03-14', adults: 1, skip_cache: false },
        suppliers: [makeRun()],
        fresh_seconds: 120,
        offers: [],
        ...part,
    }
}
