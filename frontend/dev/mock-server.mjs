// Development only: the browser API from docs/architecture.md with invented data.
// Usage: node dev/mock-server.mjs   (then: API_TARGET=http://localhost:8112 npm run dev)
// PORT (8112), SPEED (1; 4 is four times faster), NO_SOCKET=1 turns WebSockets off.
import { createHash, randomUUID } from 'node:crypto'
import { createServer } from 'node:http'

const PORT = Number(process.env.PORT ?? 8112)
const SPEED = Number(process.env.SPEED ?? 1)
const DEADLINE_MS = 45_000 / SPEED
const BREAKER_MS = 30_000

const airports = [
    ['LIS', 'Lisbon'], ['BER', 'Berlin'], ['OSL', 'Oslo'], ['VIE', 'Vienna'], ['FAE', 'Vagar'],
].map(([code, city]) => ({ code, city }))

// `batches` are the seconds at which each supplier delivers a part of its offers.
const suppliers = [
    { key: 'meridian', name: 'Meridian Air Desk', batches: [2], prefix: 'MD' },
    { key: 'harbour', name: 'Old Harbour Fares', batches: [8], prefix: 'OH' },
    { key: 'paperplane', name: 'Paperplane', batches: [6, 12, 18, 24, 30], prefix: 'PP' },
].map((supplier) => ({ ...supplier, mode: 'normal', failures: 0, openUntil: 0 }))

const searches = new Map()
const offersById = new Map()
const cache = new Map()
const sockets = new Set()

const iso = (time = Date.now()) => new Date(time).toISOString()
const supplierView = ({ key, name, mode, failures, openUntil }) => {
    const state = openUntil > Date.now() ? 'open' : failures >= 3 ? 'half_open' : 'closed'
    return { key, name, mode, circuit: { state, retry_at: state === 'open' ? iso(openUntil) : null } }
}
const view = ({ timers, ...search }) => ({ ...search, server_time: iso() })

function makeOffers(supplier, criteria, batch) {
    if ([criteria.origin, criteria.destination].includes('FAE')) return []
    return [0, 1, 2, 3].map((n) => {
        const { origin, destination, departure_date: date } = criteria
        const hour = (6 + n * 5 + batch * 3) % 24
        const time = (h) => {
            const day = new Date(Date.parse(date) + Math.floor(h / 24) * 86_400_000).toISOString().slice(0, 10)
            return `${day}T${String(h % 24).padStart(2, '0')}:${n}5:00`
        }
        // Every supplier sells the first flight of the first batch.
        const flight = (k) => `${batch + n === 0 ? 'MD' : supplier.prefix}${200 + batch * 10 + n + k}`
        const leg = (from, to, start, end, k) => ({
            flight_number: flight(k), origin: from, destination: to,
            departs_at: `${time(start)}+00:00`, arrives_at: `${time(end)}+01:00`,
        })
        const direct = n % 2 === 0
        const segments = direct
            ? [leg(origin, destination, hour, hour + 4, 0)]
            : [leg(origin, 'VIE', hour, hour + 4, 0), leg('VIE', destination, hour + 6, hour + 8, 5)]
        const amount_minor = (8_990 + ((n * 3_710 + batch * 1_930 + supplier.name.length * 670) % 21_000)) * criteria.adults
        return {
            id: randomUUID(), supplier: supplier.key,
            flight_key: segments.map((s) => Object.values(s).join('_')).join('+'), price: { amount_minor, currency: 'EUR' },
            price_state: 'live', price_checked_at: iso(),
            itinerary: { duration_minutes: direct ? 180 : 420, stops: segments.length - 1, segments },
        }
    })
}

function changed(search) {
    search.version += 1
    search.offers.sort((a, b) => a.price.amount_minor - b.price.amount_minor)
    search.offers.forEach((offer) => offersById.set(offer.id, offer))
    publish(search)
}

function startSearch(criteria) {
    const now = Date.now()
    const search = {
        id: randomUUID(), version: 1, status: 'running', started_at: iso(now), deadline_at: iso(now + DEADLINE_MS),
        completed_at: null, criteria, fresh_seconds: 120, offers: [], timers: [],
        suppliers: suppliers.map(({ key, name }) => ({
            key, name, status: 'running', source: null, offers_count: 0, error: null,
            started_at: iso(now), first_offer_at: null, finished_at: null,
        })),
    }
    searches.set(search.id, search)
    const later = (seconds, action) => search.timers.push(setTimeout(action, (seconds * 1000) / SPEED))

    const finish = (run, status, error = null) => {
        Object.assign(run, { status, error, finished_at: iso() })
        if (search.suppliers.every((other) => other.finished_at)) {
            Object.assign(search, { status: 'completed', completed_at: iso() })
        }
        changed(search)
    }

    suppliers.forEach((supplier, index) => {
        const run = search.suppliers[index]
        const cacheKey = JSON.stringify([supplier.key, { ...criteria, skip_cache: null }])
        const cached = criteria.skip_cache ? null : cache.get(cacheKey)
        const add = (offers) => {
            search.offers.push(...offers)
            run.offers_count += offers.length
            if (offers.length) run.first_offer_at ??= iso()
        }

        if (cached) {
            add(cached.map((offer) => ({ ...offer, id: randomUUID(), price_state: 'cached' })))
            run.source = cached.length ? 'cache' : null
            // Only the first supplier's cache is "fresh", the others refresh theirs.
            if (index === 0) return finish(run, 'completed')
        }
        if (supplierView(supplier).circuit.state === 'open') {
            return finish(run, 'skipped', 'This supplier failed too often, so it was not asked.')
        }
        if (supplier.mode === 'down') {
            return later(0.4, () => {
                if (++supplier.failures >= 3) supplier.openUntil = Date.now() + BREAKER_MS
                finish(run, 'failed', 'The supplier answered with an error.')
            })
        }
        if (supplier.mode === 'hang') return

        const fresh = []
        supplier.batches.forEach((seconds, batch) => later(seconds, () => {
            if (batch === 0 && cached) {
                search.offers = search.offers.filter((offer) => offer.supplier !== supplier.key)
                run.offers_count = 0
            }
            const offers = makeOffers(supplier, criteria, batch)
            fresh.push(...offers)
            add(offers)
            if (offers.length) run.source = 'live'
            if (batch < supplier.batches.length - 1) return changed(search)
            Object.assign(supplier, { failures: 0, openUntil: 0 })
            cache.set(cacheKey, fresh)
            finish(run, 'completed')
        }))
    })

    later(DEADLINE_MS / 1000 * SPEED, () => search.suppliers.filter((run) => !run.finished_at)
        .forEach((run) => finish(run, 'timed_out', 'No full answer before the deadline.')))
    return search
}

// The cheapest offer always has a new price; every 5th is sold out; every 7th check fails.
function select(offer, expected) {
    const search = [...searches.values()].find((s) => s.offers.includes(offer))
    const position = search.offers.indexOf(offer)
    const answer = (status, previous_price = null) => ({ status, offer, previous_price })
    if (position % 7 === 6) return answer('check_failed')
    if (position % 5 === 4) {
        search.offers.splice(position, 1)
        offersById.delete(offer.id)
        changed(search)
        return answer('unavailable')
    }
    if (position === 0 && !offer.repriced) {
        Object.defineProperty(offer, 'repriced', { value: true })
        offer.price = { ...offer.price, amount_minor: offer.price.amount_minor + 1_240 }
    }
    Object.assign(offer, { price_state: 'live', price_checked_at: iso() })
    if (offer.price.amount_minor === expected) return answer('confirmed')
    return answer('price_changed', { ...offer.price, amount_minor: expected })
}

function validate({ origin, destination, departure_date }) {
    const errors = {}
    if (origin === destination) errors.destination = ['Choose two different airports.']
    if (!departure_date || departure_date < iso().slice(0, 10)) errors.departure_date = ['Choose today or a later date.']
    return errors
}

async function route(method, path, body) {
    const [, , resource, id, action] = path.split('/')
    const missing = [404, { message: 'Not found.' }]

    if (resource === 'airports') return [200, { data: airports }]
    if (resource === 'suppliers' && method === 'GET') return [200, { data: suppliers.map(supplierView) }]
    if (resource === 'suppliers' && action === 'mode') {
        const supplier = suppliers.find(({ key }) => key === id)
        if (!supplier) return missing
        supplier.mode = body.mode
        return [200, { data: supplierView(supplier) }]
    }
    if (resource === 'searches' && method === 'POST') {
        const errors = validate(body)
        if (Object.keys(errors).length) return [422, { message: 'The given data was invalid.', errors }]
        const same = [...searches.values()].find(
            (s) => s.status === 'running' && JSON.stringify(s.criteria) === JSON.stringify(body),
        )
        return same ? [200, { data: view(same) }] : [201, { data: view(startSearch(body)) }]
    }
    if (resource === 'searches') return searches.has(id) ? [200, { data: view(searches.get(id)) }] : missing
    if (resource === 'offers' && action === 'select') {
        await new Promise((resolve) => setTimeout(resolve, 600))
        return offersById.has(id) ? [200, { data: select(offersById.get(id), body.expected_amount_minor) }] : missing
    }
    return missing
}

const server = createServer(async (request, response) => {
    let text = ''
    for await (const chunk of request) text += chunk
    const [status, body] = await route(request.method, request.url, text ? JSON.parse(text) : {})
    response.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body))
})

// The few parts of the Pusher protocol that Laravel Echo needs, over a minimal WebSocket.
function send(socket, message) {
    const payload = Buffer.from(JSON.stringify({ ...message, data: JSON.stringify(message.data) }))
    const header = payload.length < 126 ? [0x81, payload.length] : [0x81, 126, payload.length >> 8, payload.length & 255]
    socket.write(Buffer.concat([Buffer.from(header), payload]))
}

function publish({ id, version }) {
    for (const socket of sockets) {
        if (socket.channel === `searches.${id}`) {
            send(socket, { event: 'search.updated', channel: socket.channel, data: { id, version } })
        }
    }
}

server.on('upgrade', (request, socket) => {
    if (process.env.NO_SOCKET) return socket.destroy()
    const accept = createHash('sha1')
        .update(`${request.headers['sec-websocket-key']}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`)
        .digest('base64')
    socket.write(
        `HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`,
    )
    sockets.add(socket)
    socket.on('close', () => sockets.delete(socket)).on('error', () => sockets.delete(socket))
    socket.on('data', (frame) => {
        // Browser messages are short and masked: 2 bytes of header (4 when longer than 125), then the mask.
        if ((frame[0] & 15) === 8) return socket.end()
        const long = (frame[1] & 127) === 126
        const start = long ? 8 : 6
        const length = long ? frame.readUInt16BE(2) : frame[1] & 127
        const mask = frame.subarray(start - 4, start)
        const text = frame.subarray(start, start + length).map((byte, index) => byte ^ mask[index % 4])
        const { event, data } = JSON.parse(Buffer.from(text).toString())
        if (event === 'pusher:ping') send(socket, { event: 'pusher:pong', data: {} })
        if (event === 'pusher:subscribe') {
            socket.channel = data.channel
            send(socket, { event: 'pusher_internal:subscription_succeeded', channel: data.channel, data: {} })
        }
    })
    send(socket, { event: 'pusher:connection_established', data: { socket_id: '1.1', activity_timeout: 30 } })
})

server.listen(PORT, () => console.log(`Mock API on http://localhost:${PORT}`))
