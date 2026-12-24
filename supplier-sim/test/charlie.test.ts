import assert from 'node:assert/strict'
import { test } from 'node:test'
import { findMinute, startSimulator, type Simulator } from './helpers.ts'

const SEARCH = '/charlie/flights?route=LIS-BER&day=2027-03-14&travellers=2&page='

type Hop = { code: string; airports: string[]; dep: number; depOffset: number; arr: number; arrOffset: number }
type Result = { id: string; price: string; hops: Hop[] }

async function allResults(sim: Simulator): Promise<Result[]> {
    await sim.get(`${SEARCH}3`) // Use up the failure of page 3.
    const pages = await Promise.all([2, 3, 4, 5].map((page) => sim.get(SEARCH + page)))
    pages.unshift(await sim.get(`${SEARCH}1`))

    return pages.flatMap((page) => page.json().results)
}

test('answers with 20 different results on 5 pages', async (t) => {
    const sim = await startSimulator(t)
    const first = (await sim.get(`${SEARCH}1`)).json()
    assert.equal(first.page, 1)
    assert.equal(first.pages, 5)
    assert.equal(first.results.length, 4)

    const results = await allResults(sim)
    assert.equal(new Set(results.map((result) => result.id)).size, 20)
    for (const { price, hops } of results) {
        assert.match(price, /^EUR (\d{1,3}|\d{1,3},\d{3})\.\d\d$/)
        assert.equal(hops[0]!.airports[0], 'LIS')
        assert.equal(hops.at(-1)!.airports[1], 'BER')
        assert.equal(hops[0]!.depOffset, 0)
        assert.equal(hops.at(-1)!.arrOffset, 60)
        for (const hop of hops) {
            assert.match(hop.code, /^(KT|VL|NW)\d{3}$/)
            assert.ok(Number.isInteger(hop.dep) && hop.arr > hop.dep)
        }
    }
    assert.ok(results.some((result) => result.price.includes(',')), 'some price has a thousands separator')
})

test('fails the first request for page 3 of every search', async (t) => {
    const sim = await startSimulator(t)

    for (const attempt of ['first search', 'same search again']) {
        assert.equal((await sim.get(`${SEARCH}1`)).status, 200)
        const failure = await sim.get(`${SEARCH}3`)
        assert.equal(failure.status, 503, attempt)
        assert.deepEqual(failure.json(), { error: 'try again later' })
        const retry = await sim.get(`${SEARCH}3`)
        assert.equal(retry.status, 200, attempt)
        assert.equal(retry.json().results.length, 4)
    }

    const otherSearch = SEARCH.replace('travellers=2', 'travellers=1')
    assert.equal((await sim.get(`${otherSearch}3`)).status, 503, 'another search fails on its own')
})

test('checks a price like the search of the same minute, or says it is sold out', async (t) => {
    const sim = await startSimulator(t)
    let soldOut = 0
    let available = 0

    await findMinute(sim, async () => {
        for (const { id, price } of await allResults(sim)) {
            const answer = (await sim.send('POST', '/charlie/price-check', { id })).json()
            if (answer.available) {
                available++
                assert.deepEqual(answer, { id, available: true, price })
            } else {
                soldOut++
                assert.deepEqual(answer, { id, available: false })
            }
        }

        return soldOut > 0
    })

    assert.ok(available > soldOut)
})

test('finds no flights to FAE', async (t) => {
    const sim = await startSimulator(t)
    const answer = await sim.get(`${SEARCH.replace('BER', 'FAE')}1`)

    assert.equal(answer.text, '{"page":1,"pages":0,"results":[]}')
})

test('answers 400 to invalid requests and does not crash on a wrong id', async (t) => {
    const sim = await startSimulator(t)
    const invalid = [
        '/charlie/flights',
        `${SEARCH}0`,
        `${SEARCH}x`,
        `${SEARCH.replace('LIS-BER', 'LISBER')}1`,
        `${SEARCH.replace('LIS-BER', 'LIS-BER-WAW')}1`,
    ]
    for (const path of invalid) {
        const answer = await sim.get(path)
        assert.equal(answer.status, 400, path)
        assert.deepEqual(answer.json(), { error: 'invalid request' })
    }

    assert.equal((await sim.send('POST', '/charlie/price-check', { id: 5 })).status, 400)
    const wrongId = await sim.send('POST', '/charlie/price-check', { id: 'nonsense' })
    assert.deepEqual(wrongId.json(), { id: 'nonsense', available: false })
})
