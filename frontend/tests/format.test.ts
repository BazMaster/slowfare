import { afterEach, describe, expect, it } from 'vitest'
import { dayMarker, formatDate, formatMoney, formatPriceAge, localTime } from '../src/shared/format'

describe('money', () => {
    it.each([
        [25980, 'EUR', '€259.80'],
        [5, 'EUR', '€0.05'],
        [123456789, 'EUR', '€1,234,567.89'],
        [25980, 'JPY', 'JP¥25,980'],
        [25980, 'KWD', 'KWD 25.980'],
    ])('formats %i minor units of %s as %s', (amount_minor, currency, expected) => {
        expect(formatMoney({ amount_minor, currency }).replace(/\s/g, ' ')).toBe(expected)
    })
})

describe('flight times', () => {
    const originalZone = process.env.TZ
    afterEach(() => {
        process.env.TZ = originalZone
    })

    it.each([
        ['Pacific/Kiritimati', -840],
        ['America/Los_Angeles', 480],
    ])('shows the airport time to a visitor in %s', (zone, offset) => {
        process.env.TZ = zone
        expect(new Date('2027-01-01T00:00:00Z').getTimezoneOffset()).toBe(offset)

        expect(localTime('2027-03-14T23:15:00+01:00')).toBe('23:15')
        expect(dayMarker('2027-03-14T23:15:00+01:00', '2027-03-15T01:05:00+02:00')).toBe('+1 day')
        expect(formatDate('2027-03-14')).toBe('Sun, 14 Mar 2027')
    })

    it('compares local dates, not the time in the air', () => {
        expect(dayMarker('2027-03-14T00:10:00+00:00', '2027-03-14T23:50:00+01:00')).toBeNull()
        expect(dayMarker('2027-03-14T01:00:00+12:00', '2027-03-13T20:00:00-10:00')).toBe('-1 day')
        expect(dayMarker('2027-03-14T20:00:00+00:00', '2027-03-16T06:00:00+10:00')).toBe('+2 days')
    })
})

it('says how old a cached price is', () => {
    const checked = '2027-03-01T10:00:00Z'
    expect(formatPriceAge(checked, Date.parse('2027-03-01T10:04:59Z'))).toBe('Cached price, 4 min old')
    expect(formatPriceAge(checked, Date.parse('2027-03-01T10:00:20Z'))).toBe('Cached price, under 1 min old')
})
