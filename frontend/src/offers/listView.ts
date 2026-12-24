/** What the visitor wants to see: kept in the page address, so a reload, a shared link and "Back" bring it again. */
export type ListView = { maxStops: 0 | 1 | null; sort: SortKey }

export type SortKey = 'price' | 'duration' | 'departure'

export const DEFAULT_VIEW: ListView = { maxStops: null, sort: 'price' }

/** Unknown values in the address mean the default. */
export function readView(params: URLSearchParams): ListView {
    const stops = params.get('stops')
    const sort = params.get('sort')

    return {
        maxStops: stops === '0' ? 0 : stops === '1' ? 1 : null,
        sort: sort === 'duration' || sort === 'departure' ? sort : 'price',
    }
}

/** Defaults are left out, so an ordinary address stays short. */
export function writeView(params: URLSearchParams, { maxStops, sort }: ListView): void {
    params.delete('stops')
    params.delete('sort')
    if (maxStops !== null) params.set('stops', String(maxStops))
    if (sort !== DEFAULT_VIEW.sort) params.set('sort', sort)
}

export function isDefaultView({ maxStops, sort }: ListView): boolean {
    return maxStops === DEFAULT_VIEW.maxStops && sort === DEFAULT_VIEW.sort
}
