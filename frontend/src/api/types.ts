// The browser API contract. See "Browser API" in docs/architecture.md.

export type Money = { amount_minor: number; currency: string }

export type Airport = { code: string; city: string }

export type SupplierMode = 'normal' | 'down' | 'hang' | 'unknown'

export type Supplier = {
    key: string
    name: string
    mode: SupplierMode
    circuit: { state: 'closed' | 'open' | 'half_open'; retry_at: string | null }
}

export type SearchCriteria = {
    origin: string
    destination: string
    departure_date: string
    adults: number
    skip_cache: boolean
}

export type SupplierRun = {
    key: string
    name: string
    status: 'pending' | 'running' | 'completed' | 'failed' | 'timed_out' | 'skipped'
    source: 'live' | 'cache' | null
    offers_count: number
    error: string | null
    started_at: string | null
    first_offer_at: string | null
    finished_at: string | null
}

export type Segment = {
    flight_number: string
    origin: string
    destination: string
    departs_at: string
    arrives_at: string
}

export type Offer = {
    id: string
    supplier: string
    /** The same for every offer of the same flight, whoever sells it. */
    flight_key: string
    price: Money
    price_state: 'live' | 'cached'
    price_checked_at: string
    itinerary: { duration_minutes: number; stops: number; segments: Segment[] }
}

export type Snapshot = {
    id: string
    version: number
    status: 'running' | 'completed'
    server_time: string
    started_at: string
    deadline_at: string
    completed_at: string | null
    criteria: SearchCriteria
    suppliers: SupplierRun[]
    /** A live price this old counts as cached. */
    fresh_seconds: number
    offers: Offer[]
}

export type Selection = {
    status: 'confirmed' | 'price_changed' | 'unavailable' | 'check_failed'
    offer: Offer
    previous_price: Money | null
}
