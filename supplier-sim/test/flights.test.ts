import assert from 'node:assert/strict'
import { test } from 'node:test'
import { findFlights } from '../src/flights.ts'

const search = { origin: 'LIS', destination: 'BER', date: '2027-03-14', passengers: 1 }
const alpha = findFlights('alpha', search, 8)
const bravo = findFlights('bravo', search, 13)
const charlie = findFlights('charlie', search, 20)

test('some flights are sold by several suppliers, each with its own offer', () => {
    const sold = [alpha[0]!, bravo[2]!, charlie[6]!]

    for (const flight of sold) assert.deepEqual(flight.segments, alpha[0]!.segments)
    assert.equal(new Set(sold.map((flight) => flight.key)).size, 3)
    assert.equal(new Set(sold.map((flight) => flight.fareCents)).size, 3)
})

test('the 40 readable offers are 34 different flights', () => {
    const offers = [...alpha, ...bravo.filter((_, index) => index !== 4), ...charlie]

    assert.equal(offers.length, 40)
    assert.equal(new Set(offers.map((flight) => JSON.stringify(flight.segments))).size, 34)
})
