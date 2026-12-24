import assert from 'node:assert/strict'
import { test } from 'node:test'
import { findMinute, startSimulator } from './helpers.ts'

const SEARCH = '/bravo/search.xml?origin=LIS&destination=BER&date=14032027&pax=2'

const LEG =
    '<Leg carrier="(?:NW|VL)" number="\\d{4}" origin="[A-Z]{3}" destination="[A-Z]{3}">' +
    '<Departure date="1[45]MAR27" time="\\d{4}" offset="\\+0[01]00"/>' +
    '<Arrival date="1[45]MAR27" time="\\d{4}" offset="\\+0[01]00"/></Leg>'
const JOURNEY = `<Journey ref="[^"]+">(<Fare currency="EUR" decimals="2">\\d+</Fare>)?(${LEG}){1,2}</Journey>`

test('answers with 12 good journeys and one without a fare', async (t) => {
    const sim = await startSimulator(t)
    const answer = await sim.get(SEARCH)

    assert.equal(answer.status, 200)
    assert.equal(answer.type, 'application/xml; charset=utf-8')
    assert.match(answer.text, new RegExp(`^<AvailabilityResponse><Journeys>(${JOURNEY}){13}</Journeys></AvailabilityResponse>$`))
    assert.equal(answer.text.match(/<Fare /g)?.length, 12)
})

test('prices a journey like the search of the same minute, or says it is sold out', async (t) => {
    const sim = await startSimulator(t)
    let soldOut = 0
    let priced = 0

    await findMinute(sim, async () => {
        const { text } = await sim.get(SEARCH)
        for (const [, ref, fare] of text.matchAll(/<Journey ref="([^"]+)">(<Fare .*?<\/Fare>)/g)) {
            const answer = await sim.get(`/bravo/price.xml?ref=${ref}`)
            assert.equal(answer.status, 200)
            if (answer.text.startsWith('<Error code="REF_NOT_FOUND">')) {
                soldOut++
            } else {
                priced++
                assert.equal(answer.text, `<PriceResponse ref="${ref}">${fare}</PriceResponse>`)
            }
        }

        return soldOut > 0
    })

    assert.ok(priced > soldOut)
})

test('does not know the price of the broken journey or of a wrong ref', async (t) => {
    const sim = await startSimulator(t)
    const broken = /<Journey ref="([^"]+)"><Leg/.exec((await sim.get(SEARCH)).text)?.[1]
    assert.ok(broken)

    for (const ref of [broken, 'nonsense', '%zz', '%22%3E%3Cx']) {
        const answer = await sim.get(`/bravo/price.xml?ref=${ref}`)
        assert.equal(answer.status, 200)
        assert.match(answer.text, /^<Error code="REF_NOT_FOUND">[^<]+<\/Error>$/)
    }
})

test('finds no flights to FAE', async (t) => {
    const sim = await startSimulator(t)
    const answer = await sim.get(SEARCH.replace('BER', 'FAE'))

    assert.equal(answer.text, '<AvailabilityResponse><Journeys></Journeys></AvailabilityResponse>')
})

test('answers 400 to invalid requests', async (t) => {
    const sim = await startSimulator(t)
    const invalid = [
        '/bravo/search.xml',
        SEARCH.replace('14032027', '2027-03-14x'),
        SEARCH.replace('14032027', '30022027'),
        SEARCH.replace('pax=2', 'pax=many'),
        SEARCH.replace('pax=2', 'pax=10'),
        '/bravo/price.xml',
    ]

    for (const path of invalid) {
        const answer = await sim.get(path)
        assert.equal(answer.status, 400, path)
        assert.match(answer.text, /^<Error code="INVALID_REQUEST">[^<]+<\/Error>$/)
    }
})
