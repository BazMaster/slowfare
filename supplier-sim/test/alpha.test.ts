import assert from 'node:assert/strict'
import { test } from 'node:test'
import { findMinute, MINUTE, startSimulator } from './helpers.ts'

const SEARCH = { from: 'LIS', to: 'BER', date: '2027-03-14', adults: 2 }

type Segment = { flight: string; from: string; to: string; departsAt: string; arrivesAt: string }
type Fare = { fareId: string; totalPrice: string; segments: Segment[] }

test('answers with 8 fares, direct and with one stop', async (t) => {
    const sim = await startSimulator(t)
    const answer = await sim.send('POST', '/alpha/v1/search', SEARCH)

    assert.equal(answer.status, 200)
    assert.equal(answer.type, 'application/json')
    const { currency, fares } = answer.json().data
    assert.equal(currency, 'EUR')
    assert.equal(fares.length, 8)
    assert.deepEqual(new Set(fares.map((fare: Fare) => fare.segments.length)), new Set([1, 2]))
    for (const fare of fares as Fare[]) {
        assert.match(fare.totalPrice, /^\d+\.\d\d$/)
        assert.equal(fare.segments[0]!.from, 'LIS')
        assert.equal(fare.segments.at(-1)!.to, 'BER')
        assert.match(fare.segments[0]!.departsAt, /^2027-03-14T\d\d:\d\d:00\+00:00$/)
        assert.match(fare.segments.at(-1)!.arrivesAt, /^2027-03-1[45]T\d\d:\d\d:00\+01:00$/)
        for (const segment of fare.segments) assert.match(segment.flight, /^VL \d{3}$/)
    }
})

test('leaves 50 to 180 minutes for a connection', async (t) => {
    const sim = await startSimulator(t)
    const { fares } = (await sim.send('POST', '/alpha/v1/search', SEARCH)).json().data

    for (const { segments } of (fares as Fare[]).filter((fare) => fare.segments.length === 2)) {
        const [first, second] = segments as [Segment, Segment]
        const minutes = (Date.parse(second.departsAt) - Date.parse(first.arrivesAt)) / MINUTE
        assert.equal(first.to, second.from)
        assert.ok(minutes >= 50 && minutes <= 180, `${minutes} minutes`)
    }
})

test('uses summer time offsets in summer', async (t) => {
    const sim = await startSimulator(t)
    const { fares } = (await sim.send('POST', '/alpha/v1/search', { ...SEARCH, date: '2027-07-14' })).json().data

    assert.match(fares[0].segments[0].departsAt, /\+01:00$/)
    assert.match(fares[0].segments[0].arrivesAt, /\+02:00$/)
})

test('keeps the flights but changes some prices from minute to minute, by at most 5%', async (t) => {
    const sim = await startSimulator(t)
    const search = async (): Promise<Fare[]> => (await sim.send('POST', '/alpha/v1/search', SEARCH)).json().data.fares
    const before = await search()
    assert.deepEqual(await search(), before, 'nothing changes within a minute')
    sim.now += MINUTE
    const after = await search()

    const flights = (fares: Fare[]) => fares.map(({ fareId, segments }) => ({ fareId, segments }))
    assert.deepEqual(flights(after), flights(before))

    const changed = before.filter((fare, index) => fare.totalPrice !== after[index]!.totalPrice)
    assert.ok(changed.length > 0 && changed.length < before.length, `${changed.length} prices changed`)
    before.forEach((fare, index) => {
        // Both prices are within 5% of the same normal price.
        const ratio = Number(after[index]!.totalPrice) / Number(fare.totalPrice)
        assert.ok(ratio > 0.9 && ratio < 1.11, `changed by ${ratio}`)
    })
})

test('quotes the price of the search in the same minute, or answers 404 when sold out', async (t) => {
    const sim = await startSimulator(t)
    let soldOut = 0
    let quoted = 0

    await findMinute(sim, async () => {
        const { fares } = (await sim.send('POST', '/alpha/v1/search', SEARCH)).json().data
        for (const { fareId, totalPrice } of fares as Fare[]) {
            const quote = await sim.get(`/alpha/v1/fares/${fareId}`)
            if (quote.status === 404) {
                soldOut++
            } else {
                quoted++
                assert.deepEqual(quote.json(), { fareId, totalPrice, currency: 'EUR' })
            }
        }

        return soldOut > 0
    })

    assert.ok(quoted > soldOut)
})

test('finds no flights to FAE or to an unknown airport', async (t) => {
    const sim = await startSimulator(t)

    for (const to of ['FAE', 'XXX']) {
        const answer = await sim.send('POST', '/alpha/v1/search', { ...SEARCH, to })
        assert.equal(answer.text, '{"data":{"currency":"EUR","fares":[]}}')
    }
})

test('answers 400 to invalid searches', async (t) => {
    const sim = await startSimulator(t)
    const invalid = [
        '',
        'not json',
        'null',
        '[]',
        {},
        { ...SEARCH, from: 'lis' },
        { ...SEARCH, to: 'LIS' },
        { ...SEARCH, date: '2027-02-30' },
        { ...SEARCH, date: '14.03.2027' },
        { ...SEARCH, adults: 0 },
        { ...SEARCH, adults: 1.5 },
        { ...SEARCH, adults: '2' },
    ]

    for (const body of invalid) {
        const answer = await sim.send('POST', '/alpha/v1/search', body)
        assert.equal(answer.status, 400, JSON.stringify(body))
        assert.deepEqual(answer.json(), { message: 'Invalid search' })
    }
})

test('answers 404 to wrong fare ids', async (t) => {
    const sim = await startSimulator(t)
    const wrong = [
        '',
        'nonsense',
        '%zz',
        'AL-LIS-BER-2027-02-30-2-0',
        'AL-LIS-BER-2027-03-14-0-0',
        'AL-LIS-BER-2027-03-14-2-8',
        'AL-LIS-BER-2027-03-14-2-00',
        'AL-LIS-FAE-2027-03-14-2-0',
        'CH-LIS-BER-2027-03-14-2-0',
    ]

    for (const id of wrong) {
        assert.equal((await sim.get(`/alpha/v1/fares/${id}`)).status, 404, id)
    }
})
