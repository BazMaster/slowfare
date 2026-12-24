# SlowFare

**Fast flight search on top of slow, inconsistent supplier APIs.** Three suppliers need 2, 8 and 30 seconds. Visitors see the first offers in 2 to 3 seconds instead of 30.

![A search fills up while three suppliers answer, then the offers for one flight, a filter, a price check, a cached search and a broken supplier](docs/demo.gif)

## Start

You need Docker.

```sh
git clone https://github.com/BazMaster/slowfare.git
cd slowfare
docker compose up -d --build --wait
```

The first build takes 5 to 10 minutes. Then open <http://localhost:8110>. If the port is taken, put `SLOWFARE_PORT=8111` into a file named `.env`. Stop and delete everything with `docker compose down -v`.

Try this: search, reload the page in the middle, compare the offers of one flight, search again to see cached prices, then press "Break supplier" and search with "Skip cache". Three such searches in a row, for different dates, open the circuit breaker.

## What is inside

- **Partial results.** Each supplier has its own queue and workers. Every batch of offers is saved and shown at once.
- **Nothing gets lost.** WebSocket messages only say "there is something new". The page loads a full snapshot, so a reload or a lost connection does no harm.
- **Honest cache.** Cached prices are marked with their age, and older ones are refreshed. The price is checked again before an offer is selected.
- **One card for one flight.** The same flight from several suppliers is shown once, with the lowest price and every offer. Filter by stops and sort by price, duration or departure.
- **Failures stay local.** Timeouts, retries, a common deadline and a circuit breaker for each supplier.
- **One format.** JSON, XML and unreliable pages become one `Offer`. Money is an integer with a currency.

Read [how it works](docs/architecture.md) and [why it is built this way](docs/decisions/). Good places to start in the code: [`StartSearch`](app/Search/StartSearch.php), [`OfferCollector`](app/Search/OfferCollector.php), [`QuerySupplier`](app/Search/Jobs/QuerySupplier.php).

**Stack:** Laravel 13, PostgreSQL, Redis, Horizon, Reverb, React, TypeScript.

## Benchmark

Date: 2026-12-24. 5 visitors at the same time, polling every 100 ms.

| | Searches | Median | p95 | Max |
|---|---|---|---|---|
| Cold cache, first offers | 20 | 2.26 s | 2.50 s | 2.52 s |
| Cold cache, full result | 20 | 30.69 s | 30.89 s | 31.02 s |
| Warm cache, first offers | 100 | 0.21 s | 0.25 s | 0.27 s |
| Warm cache, full result | 100 | 0.21 s | 0.25 s | 0.27 s |

Run it with `docker compose run --rm benchmark`. These numbers are for v0.2.0 on one Windows 11 computer with Docker Desktop (16 threads, 8 GB for Docker), with no other busy containers. v0.1.1, measured the same way just before, gave the same medians within 0.02 s, so grouping costs nothing you would notice. On a busy computer, v0.1.0 had medians of 3.05 s and 0.93 s for the first offers, cold and warm. Cold searches skip the cache and are all different. Warm searches repeat a cached one.

## Limitations

- The suppliers are a simulator. No real flights, booking or payment.
- One-way trips and one currency (EUR) only.
- The suppliers send no baggage or fare rules, so offers for one flight may differ in ways the page cannot show.
- Charlie has 8 workers and needs 30 seconds, so with more than 8 different uncached searches at once, some get only a part of its offers.
- For local use only: no login, no rate limits. See [SECURITY.md](SECURITY.md).

What comes next is in the [roadmap](docs/ROADMAP.md). To change something, see [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
