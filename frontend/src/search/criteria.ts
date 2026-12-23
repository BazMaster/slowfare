import type { SearchCriteria } from '../api/types'

const DEFAULT_DAYS_AHEAD = 30

/** A date in the visitor's own calendar as YYYY-MM-DD. */
export function daysFromToday(days: number): string {
    const date = new Date()
    date.setDate(date.getDate() + days)
    const pad = (value: number) => String(value).padStart(2, '0')
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function defaultCriteria(): SearchCriteria {
    return {
        origin: 'LIS',
        destination: 'BER',
        departure_date: daysFromToday(DEFAULT_DAYS_AHEAD),
        adults: 1,
        skip_cache: false,
    }
}

export const EXAMPLES = [
    { label: 'Lisbon → Berlin', origin: 'LIS', destination: 'BER' },
    { label: 'Route without flights', origin: 'LIS', destination: 'FAE' },
]
