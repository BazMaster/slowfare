# Architecture

## The problem

Flight suppliers are slow, speak different formats and fail often. If a page waits for all of them, the slowest one decides how long the visitor waits. SlowFare shows each offer as soon as it is known.

## Parts

| Part | Job |
|---|---|
| `app` | FrankenPHP: serves the page and the JSON API, forwards `/app/*` WebSockets to Reverb |
| `horizon` | Queue workers, one pool per supplier |
| `reverb` | WebSocket server |
| `scheduler` | Deletes old searches |
| `postgres` | Searches, supplier runs, offers. The source of truth |
| `redis` | Queues, offer cache, circuit breaker state |
| `supplier-sim` | Three invented suppliers, in Node.js |

## One search, step by step

1. `POST /api/searches` calls `StartSearch`. If the same search is already running, the visitor joins it.
2. For each supplier in the registry, `StartSearch` looks in the cache:
   - fresh: cached offers are saved, the supplier is done, nothing is called;
   - stale: cached offers are saved and marked, and a job refreshes them;
   - nothing: only a job is queued.
3. Each `QuerySupplier` job runs in that supplier's own queue. The supplier yields batches of offers. Every batch is saved at once.
4. Every change increases `searches.version` and sends a small WebSocket signal `{id, version}`.
5. The browser answers a signal by loading `GET /api/searches/{id}`, the full snapshot. A lost signal does no harm: the next one, a reload, a reconnect or slow polling brings the same snapshot.
6. The search closes when every supplier is done, or at the deadline. Suppliers still working then are marked `timed_out`.

## One flight, several suppliers

The server gives every offer a `flight_key`, made from all its segments. Offers stay separate: each has its own supplier, price and price check. The browser puts offers with the same key on one card, at the lowest price, and does so again for every snapshot. So cards are correct in any order of arrival, after a reload and when a supplier fails. The rule is in [decision 7](decisions/0007-same-flight.md).

An offer that turns out to be sold out is removed from the search. The card goes on with the next offer.

The filter and the order live in the page address (`stops=0`, `stops=1`, `sort=duration`, `sort=departure`). The API does not know them.

## Boundaries

- `App\Search` knows only the `Supplier` interface and the registry. It never mentions Alpha, Bravo or Charlie.
- Each `App\Suppliers\*` folder turns one foreign format into `App\Offers\Offer`.
- A fourth supplier needs a new folder and an entry in `config/suppliers.php`. Horizon builds its worker pool from that entry.

## Browser API

All times are ISO 8601 with offset. Validation errors use Laravel's 422 format: `{message, errors}`.

`POST` and `PUT` accept only `application/json`; anything else gets 415. Browsers let other websites send forms, but not JSON.

| Request | Answer |
|---|---|
| `GET /api/airports` | `{data: [{code, city}]}` |
| `GET /api/suppliers` | `{data: [{key, name, mode, circuit: {state, retry_at}}]}` |
| `PUT /api/suppliers/{key}/mode` `{mode}` | same item in `data`. Demo control |
| `POST /api/searches` `{origin, destination, departure_date, adults, skip_cache}` | 201 new, 200 joined; `{data: Snapshot}` |
| `GET /api/searches/{id}` | `{data: Snapshot}` or 404 |
| `POST /api/offers/{id}/select` `{expected_amount_minor}` | `{data: Selection}` |

- `mode`: `normal`, `down`, `hang`, or `unknown` when the simulator cannot be reached.
- `circuit.state`: `closed`, `open` or `half_open`; `retry_at` is a time or null.

```ts
type Money = { amount_minor: number; currency: string }

type Snapshot = {
  id: string
  version: number                  // only grows; ignore a snapshot older than the one shown
  status: 'running' | 'completed'
  server_time: string
  started_at: string
  deadline_at: string
  completed_at: string | null
  criteria: { origin: string; destination: string; departure_date: string; adults: number; skip_cache: boolean }
  suppliers: {
    key: string
    name: string
    status: 'pending' | 'running' | 'completed' | 'failed' | 'timed_out' | 'skipped'
    source: 'live' | 'cache' | null // where the shown offers come from; null while there are none
    offers_count: number
    error: string | null           // short sentence for people
    started_at: string | null
    first_offer_at: string | null
    finished_at: string | null
  }[]
  fresh_seconds: number            // a live price this old is shown as cached
  offers: Offer[]                  // sorted by price
}

type Offer = {
  id: string
  supplier: string                 // supplier key
  flight_key: string               // equal for offers of the same flight; compare it, do not read it
  price: Money                     // total for all adults
  price_state: 'live' | 'cached'
  price_checked_at: string
  itinerary: {
    duration_minutes: number
    stops: number
    segments: { flight_number: string; origin: string; destination: string; departs_at: string; arrives_at: string }[]
  }
}

type Selection = {
  status: 'confirmed' | 'price_changed' | 'unavailable' | 'check_failed'
  offer: Offer                     // with the newest known price
  previous_price: Money | null     // set only for price_changed
}
```

`unavailable` also removes the offer from the search; asking for it again gives 404.

`skipped` means the circuit breaker did not allow a call. `price_changed` is not a selection: the visitor must accept the new price by sending it as `expected_amount_minor`.

WebSocket: public channel `searches.{id}`, event name `search.updated`, data `{id, version}`.

## Simulator API

Every supplier uses invented names and a different style on purpose. Prices in EUR, total for all passengers.

**Alpha** answers in about 2 s, JSON.

- `POST /alpha/v1/search` `{"from":"LIS","to":"BER","date":"2027-03-14","adults":2}`
- answers `{"data":{"currency":"EUR","fares":[{"fareId":"...","totalPrice":"259.80","segments":[{"flight":"VL 204","from":"LIS","to":"BER","departsAt":"2027-03-14T08:15:00+00:00","arrivesAt":"2027-03-14T12:35:00+01:00"}]}]}}`
- `GET /alpha/v1/fares/{fareId}` answers `{"fareId":"...","totalPrice":"259.80","currency":"EUR"}`, or 404 when sold out.
- When down: HTTP 500 `{"message":"Internal error"}`.

**Bravo** answers in about 8 s, XML. Prices are integers with a `decimals` attribute. Each non-empty answer contains one broken journey without a fare.

- `GET /bravo/search.xml?origin=LIS&destination=BER&date=14032027&pax=2`

```xml
<AvailabilityResponse><Journeys><Journey ref="..."><Fare currency="EUR" decimals="2">25980</Fare>
<Leg carrier="NW" number="0118" origin="LIS" destination="BER"><Departure date="14MAR27" time="0815" offset="+0000"/><Arrival date="14MAR27" time="1235" offset="+0100"/></Leg></Journey></Journeys></AvailabilityResponse>
```

- `GET /bravo/price.xml?ref=...` answers `<PriceResponse ref="..."><Fare currency="EUR" decimals="2">25980</Fare></PriceResponse>`
- Errors come with HTTP 200 (only an invalid request answers 400): `<Error code="SYSTEM_DOWN">...</Error>`, `<Error code="REF_NOT_FOUND">...</Error>` when sold out.

**Charlie** needs about 30 s: 5 pages, about 6 s each, 4 results per page. Times are Unix seconds plus the local offset in minutes. Every first request for page 3 of a search fails with 503, the next one works.

- `GET /charlie/flights?route=LIS-BER&day=2027-03-14&travellers=2&page=1`
- answers `{"page":1,"pages":5,"results":[{"id":"...","price":"EUR 1,259.80","hops":[{"code":"KT77","airports":["LIS","BER"],"dep":1804925700,"depOffset":0,"arr":1804937700,"arrOffset":60}]}]}`. No flights: `{"page":1,"pages":0,"results":[]}`.
- `POST /charlie/price-check` `{"id":"..."}` answers `{"id":"...","available":true,"price":"EUR 1,259.80"}` or `{"id":"...","available":false}`.
- When down: 503 `{"error":"try again later"}`.

**Control** (used by the demo buttons and tests)

- `GET /health` answers 200.
- `GET /control/suppliers` answers `{"alpha":{"mode":"normal"},"bravo":{"mode":"normal"},"charlie":{"mode":"normal"}}`
- `PUT /control/suppliers/{name}` `{"mode":"normal"}` with `normal`, `down` (fast errors) or `hang` (never answers).

**Behaviour**

- The same request gives the same flights. Prices drift every minute for some offers, so a cached price can really be wrong. The offer id holds everything needed to calculate its price again. A few offers are sold out at price check.
- Two of Bravo's and four of Charlie's offers are flights of another supplier's airline at their own price, so 40 offers are 34 flights.
- No supplier flies to or from `FAE`: use it to see the empty state.
- Environment: `PORT` (8080), `SIM_ALPHA_DELAY_MS` (2000), `SIM_BRAVO_DELAY_MS` (8000), `SIM_CHARLIE_PAGE_DELAY_MS` (6000), `SIM_QUOTE_DELAY_MS` (400).
