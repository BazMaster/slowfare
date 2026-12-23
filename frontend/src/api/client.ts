import type { Airport, SearchCriteria, Selection, Snapshot, Supplier, SupplierMode } from './types'

const REQUEST_TIMEOUT_MS = 15_000

/** The API could not be reached or gave an unexpected answer. */
export class ApiError extends Error {}

export class NotFoundError extends ApiError {}

/** Laravel's 422 answer: messages for each form field. */
export class ValidationError extends ApiError {
    constructor(
        message: string,
        readonly fields: Record<string, string[]>,
    ) {
        super(message)
    }
}

type Reply<T> = { status: number; data: T; serverTime: number | null }

async function request<T>(path: string, init: RequestInit = {}): Promise<Reply<T>> {
    const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    let response: Response
    let body: unknown

    try {
        response = await fetch(`/api${path}`, {
            ...init,
            headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
            signal: init.signal ? AbortSignal.any([init.signal, timeout]) : timeout,
        })
        body = await response.json()
    } catch {
        throw new ApiError('SlowFare cannot be reached. Check your connection.')
    }

    if (response.status === 422) {
        const { message, errors } = body as { message: string; errors: Record<string, string[]> }
        throw new ValidationError(message, errors)
    }
    if (response.status === 404) throw new NotFoundError('Not found.')
    if (response.status === 429) throw new ApiError('Too many requests. Wait a moment and try again.')
    if (!response.ok) throw new ApiError('Something went wrong on the server. Try again.')

    const date = response.headers.get('Date')
    return {
        status: response.status,
        data: (body as { data: T }).data,
        serverTime: date === null ? null : Date.parse(date),
    }
}

const withBody = (method: 'POST' | 'PUT', body: object): RequestInit => ({ method, body: JSON.stringify(body) })

export async function fetchAirports(): Promise<Airport[]> {
    return (await request<Airport[]>('/airports')).data
}

/** The list has no server_time field, so the time comes from the HTTP Date header. */
export async function fetchSuppliers(): Promise<{ suppliers: Supplier[]; serverTime: number | null }> {
    const { data, serverTime } = await request<Supplier[]>('/suppliers')
    return { suppliers: data, serverTime }
}

export async function setSupplierMode(key: string, mode: SupplierMode): Promise<Supplier> {
    return (await request<Supplier>(`/suppliers/${encodeURIComponent(key)}/mode`, withBody('PUT', { mode }))).data
}

/** `joined` is true when the same search was already running and we now share it. */
export async function createSearch(criteria: SearchCriteria): Promise<{ snapshot: Snapshot; joined: boolean }> {
    const { data, status } = await request<Snapshot>('/searches', withBody('POST', criteria))
    return { snapshot: data, joined: status === 200 }
}

export async function fetchSearch(id: string, signal?: AbortSignal): Promise<Snapshot> {
    return (await request<Snapshot>(`/searches/${encodeURIComponent(id)}`, { signal })).data
}

export async function selectOffer(id: string, expectedAmountMinor: number): Promise<Selection> {
    const body = withBody('POST', { expected_amount_minor: expectedAmountMinor })
    return (await request<Selection>(`/offers/${encodeURIComponent(id)}/select`, body)).data
}
