export type Search = { origin: string; destination: string; date: string; passengers: number }

/** Checks the values of a search. Returns undefined when any of them is invalid. */
export function readSearch(
    origin: unknown,
    destination: unknown,
    date: unknown,
    passengers: unknown,
): Search | undefined {
    if (!isAirportCode(origin) || !isAirportCode(destination) || origin === destination) return undefined
    if (!isDate(date)) return undefined
    if (typeof passengers !== 'number' || !Number.isInteger(passengers)) return undefined
    if (passengers < 1 || passengers > 9) return undefined

    return { origin, destination, date, passengers }
}

function isAirportCode(value: unknown): value is string {
    return typeof value === 'string' && /^[A-Z]{3}$/.test(value)
}

function isDate(value: unknown): value is string {
    if (typeof value !== 'string' || !/^20\d\d-\d\d-\d\d$/.test(value)) return false
    const date = new Date(`${value}T00:00:00Z`)

    // JavaScript turns 30 February into 2 March, so compare with the input.
    return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value)
}
