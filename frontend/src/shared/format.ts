import type { Money, Segment } from '../api/types'

const LOCALE = 'en-GB'

/** Currencies have 0, 2 or 3 decimal digits. Intl knows how many. */
export function formatMoney({ amount_minor, currency }: Money): string {
    const format = new Intl.NumberFormat(LOCALE, { style: 'currency', currency })
    const digits = format.resolvedOptions().maximumFractionDigits ?? 2
    return format.format(amount_minor / 10 ** digits)
}

/**
 * "2027-03-14T08:15:00+01:00" -> "08:15". Reads the text on purpose: a Date
 * object would move the airport's local time into the browser's time zone.
 */
export function localTime(iso: string): string {
    return iso.slice(11, 16)
}

/** How many calendar days later the flight lands, by the local dates. */
export function dayDifference(departure: string, arrival: string): number {
    const day = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`)
    return (day(arrival) - day(departure)) / 86_400_000
}

/** "+1 day", "+2 days", "-1 day", or null for the same day. */
export function dayMarker(departure: string, arrival: string): string | null {
    const days = dayDifference(departure, arrival)
    if (days === 0) return null
    return `${days > 0 ? '+' : '-'}${Math.abs(days)} ${Math.abs(days) === 1 ? 'day' : 'days'}`
}

export function formatDate(date: string): string {
    return new Intl.DateTimeFormat(LOCALE, {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
    }).format(new Date(`${date}T00:00:00Z`))
}

export function formatFlightDuration(minutes: number): string {
    return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')} min`
}

export function formatStops(segments: Segment[], stops: number): string {
    if (stops === 0) return 'Direct'
    const via = segments.slice(0, -1).map((segment) => segment.destination)
    return `${plural(stops, 'stop')}${via.length > 0 ? ` · ${via.join(', ')}` : ''}`
}

export function formatSeconds(milliseconds: number): string {
    return `${(Math.max(0, milliseconds) / 1000).toFixed(1)} s`
}

export function formatPriceAge(checkedAt: string, now: number): string {
    const minutes = Math.floor((now - Date.parse(checkedAt)) / 60_000)
    return minutes < 1 ? 'Cached price, under 1 min old' : `Cached price, ${minutes} min old`
}

export function plural(count: number, word: string): string {
    return `${count} ${word}${count === 1 ? '' : 's'}`
}
