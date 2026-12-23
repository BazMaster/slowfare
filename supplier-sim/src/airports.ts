type Airport = { latitude: number; longitude: number; offsetFormat: Intl.DateTimeFormat }

// FAE is missing on purpose: nobody flies there, which shows the empty state.
const AIRPORTS = new Map<string, Airport>([
    ['LIS', airport(38.77, -9.13, 'Europe/Lisbon')],
    ['BER', airport(52.36, 13.5, 'Europe/Berlin')],
    ['WAW', airport(52.17, 20.97, 'Europe/Warsaw')],
    ['MAD', airport(40.47, -3.56, 'Europe/Madrid')],
    ['CDG', airport(49.01, 2.55, 'Europe/Paris')],
    ['AMS', airport(52.31, 4.76, 'Europe/Amsterdam')],
    ['VIE', airport(48.11, 16.57, 'Europe/Vienna')],
    ['CPH', airport(55.62, 12.65, 'Europe/Copenhagen')],
    ['ATH', airport(37.94, 23.94, 'Europe/Athens')],
    ['FCO', airport(41.8, 12.25, 'Europe/Rome')],
])

export const AIRPORT_CODES = [...AIRPORTS.keys()]

function airport(latitude: number, longitude: number, timeZone: string): Airport {
    const offsetFormat = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'longOffset' })

    return { latitude, longitude, offsetFormat }
}

function getAirport(code: string): Airport {
    const found = AIRPORTS.get(code)
    if (found === undefined) throw new Error(`Unknown airport ${code}`)

    return found
}

/** The difference between local time and UTC at this moment, in minutes. Knows summer time. */
export function offsetMinutes(code: string, time: number): number {
    const parts = getAirport(code).offsetFormat.formatToParts(time)
    const name = parts.find((part) => part.type === 'timeZoneName')?.value ?? ''

    // "GMT+02:00", or only "GMT" when there is no difference.
    const match = /^GMT(?:([+-])(\d\d):(\d\d))?$/.exec(name)
    if (match === null) throw new Error(`Unexpected offset "${name}" for ${code}`)
    const minutes = Number(match[2] ?? 0) * 60 + Number(match[3] ?? 0)

    return match[1] === '-' ? -minutes : minutes
}

/** Great-circle distance (haversine formula), in whole kilometres. */
export function distanceKm(from: string, to: string): number {
    const a = getAirport(from)
    const b = getAirport(to)
    const radians = Math.PI / 180
    const h =
        Math.sin(((b.latitude - a.latitude) * radians) / 2) ** 2 +
        Math.cos(a.latitude * radians) *
            Math.cos(b.latitude * radians) *
            Math.sin(((b.longitude - a.longitude) * radians) / 2) ** 2

    return Math.round(2 * 6371 * Math.asin(Math.sqrt(h)))
}
