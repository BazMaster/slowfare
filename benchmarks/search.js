/*
 * Measures what a visitor feels: time from pressing "Search" to the first offers and to the full result.
 *
 *   docker compose run --rm benchmark
 *
 * "warm" repeats a search that is in the cache. "cold" skips the cache, and every search is different,
 * so no two visitors share a run.
 */
import exec from 'k6/execution'
import http from 'k6/http'
import { check, fail, sleep } from 'k6'
import { Trend } from 'k6/metrics'

const API = `${__ENV.BASE_URL || 'http://app:8080'}/api`
const POLL_SECONDS = 0.1
const VISITORS = 5
const COLD_PER_VISITOR = 4
const WARM_PER_VISITOR = 20

const visitors = Array.from({ length: VISITORS }, (_, index) => index + 1)

const firstOffers = new Trend('first_offers', true)
const fullResult = new Trend('full_result', true)

export const options = {
    setupTimeout: '90s',
    scenarios: {
        // Warm first: the cache stays fresh for two minutes after setup.
        // One scenario per visitor, so that each repeats a search of their own.
        ...Object.fromEntries(visitors.map((visitor) => [`warm_${visitor}`, {
            executor: 'per-vu-iterations',
            exec: 'warm',
            vus: 1,
            iterations: WARM_PER_VISITOR,
            env: { VISITOR: String(visitor) },
        }])),
        cold: {
            executor: 'per-vu-iterations',
            exec: 'cold',
            vus: VISITORS,
            iterations: COLD_PER_VISITOR,
            startTime: '60s',
            maxDuration: '5m',
        },
    },
    summaryTrendStats: ['min', 'med', 'p(95)', 'max', 'count'],
    // Thresholds on tags make k6 report the two cases separately.
    thresholds: {
        checks: ['rate==1'],
        'first_offers{cache:cold}': ['max>=0'],
        'full_result{cache:cold}': ['max>=0'],
        'first_offers{cache:warm}': ['max>=0'],
        'full_result{cache:warm}': ['max>=0'],
    },
}

const inDays = (days) => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10)

function search(input, tags) {
    const startedAt = Date.now()
    let sawOffers = false
    let response = http.post(`${API}/searches`, JSON.stringify({ origin: 'LIS', destination: 'BER', ...input }), {
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    })

    // 200 means that we joined a running search. Only the preparation may do that.
    const started = check(response, { 'search started': (r) => r.status === 201 || (!tags && r.status === 200) })
    if (!started) fail(`HTTP ${response.status}`)

    for (;;) {
        const snapshot = response.json('data')

        if (!sawOffers && snapshot.offers.length > 0) {
            sawOffers = true
            if (tags) firstOffers.add(Date.now() - startedAt, tags)
        }

        if (snapshot.status === 'completed') {
            if (tags) fullResult.add(Date.now() - startedAt, tags)
            check(snapshot, { 'all 40 offers arrived': (s) => s.offers.length === 40 })

            return
        }

        sleep(POLL_SECONDS)
        response = http.get(`${API}/searches/${snapshot.id}`)
    }
}

export function setup() {
    for (const visitor of visitors) {
        // Different days, or the visitors would join each other's search.
        http.post(`${API}/searches`, JSON.stringify(warmInput(visitor)), { headers: { 'Content-Type': 'application/json' } })
    }

    for (const visitor of visitors) search(warmInput(visitor), null)
}

const warmInput = (visitor) => ({ origin: 'LIS', destination: 'BER', departure_date: inDays(20 + visitor), adults: 1 })

export function warm() {
    search(warmInput(Number(__ENV.VISITOR)), { cache: 'warm' })
}

export function cold() {
    search({ departure_date: inDays(30 + exec.scenario.iterationInTest), adults: 2, skip_cache: true }, { cache: 'cold' })
}

export function handleSummary(data) {
    const seconds = (value) => `${(value / 1000).toFixed(2)} s`
    const row = (label, metric) => {
        const v = data.metrics[metric].values

        return `| ${label} | ${v.count} | ${seconds(v.med)} | ${seconds(v['p(95)'])} | ${seconds(v.max)} |`
    }
    const table = [
        `Date: ${new Date().toISOString().slice(0, 10)}. ${VISITORS} visitors at the same time, polling every ${POLL_SECONDS * 1000} ms.`,
        '',
        '| | Searches | Median | p95 | Max |',
        '|---|---|---|---|---|',
        row('Cold cache, first offers', 'first_offers{cache:cold}'),
        row('Cold cache, full result', 'full_result{cache:cold}'),
        row('Warm cache, first offers', 'first_offers{cache:warm}'),
        row('Warm cache, full result', 'full_result{cache:warm}'),
        '',
    ].join('\n')
    const checks = data.metrics.checks.values

    const output = { stdout: `\n${table}\nChecks passed: ${checks.passes}, failed: ${checks.fails}\n` }

    // Never keep numbers from a run in which something went wrong.
    if (checks.fails === 0) output['/results/latest.md'] = table

    return output
}
