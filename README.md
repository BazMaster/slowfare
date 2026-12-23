# SlowFare

**Fast flight search on top of slow, inconsistent supplier APIs.** Three suppliers need 2, 8 and 30 seconds. Visitors see the first offers after about 2.

![A search fills up while three suppliers answer, then a price check, a cached search and a broken supplier](docs/demo.gif)

## Start

You need Docker.

```sh
git clone https://github.com/BazMaster/slowfare.git
cd slowfare
docker compose up -d --build --wait
```

Open <http://localhost:8110>. Is the port taken? Set `SLOWFARE_PORT`. Stop and delete everything with `docker compose down -v`.

Try this: search, reload the page in the middle, search again to see cached prices, then press "Break supplier" and search with "Skip cache".

## What is inside

- **Partial results.** Each supplier has its own queue and workers. Every batch of offers is saved and shown at once.
- **Nothing gets lost.** WebSocket messages only say "there is something new". The page loads a full snapshot, so a reload or a lost connection does no harm.
- **Honest cache.** Cached prices are marked with their age and refreshed. The price is checked again before an offer is selected.
- **Failures stay local.** Timeouts, retries, a common deadline and a circuit breaker for each supplier.
- **One format.** JSON, XML and unreliable pages become one `Offer`. Money is an integer with a currency.

Read [how it works](docs/architecture.md) and [why it is built this way](docs/decisions/). Good places to start in the code: [`StartSearch`](app/Search/StartSearch.php), [`OfferCollector`](app/Search/OfferCollector.php), [`QuerySupplier`](app/Search/Jobs/QuerySupplier.php).

**Stack:** Laravel 13, PostgreSQL, Redis, Horizon, Reverb, React, TypeScript.

## Benchmark

Date: 2026-12-23. 5 visitors at the same time, polling every 100 ms.

| | Searches | Median | p95 | Max |
|---|---|---|---|---|
| Cold cache, first offers | 20 | 2.32 s | 2.91 s | 2.92 s |
| Cold cache, full result | 20 | 30.71 s | 31.67 s | 31.76 s |
| Warm cache, first offers | 100 | 0.39 s | 0.69 s | 0.78 s |
| Warm cache, full result | 100 | 0.39 s | 0.69 s | 0.78 s |

Run it with `docker compose run --rm benchmark`. These numbers come from one Windows 11 computer with Docker Desktop (16 threads, 8 GB for Docker) that was busy with other programs. Cold searches skip the cache and are all different. Warm searches repeat a cached one.

## Limitations

- The suppliers are a simulator. No real flights, booking or payment.
- One-way trips and one currency (EUR) only.
- The same flight from two suppliers is shown twice.
- Charlie has 8 workers and needs 30 seconds, so with more than 8 different uncached searches at once, some get only a part of its offers.
- For local use only: no login, no rate limits. See [SECURITY.md](SECURITY.md).

What comes next is in the [roadmap](docs/ROADMAP.md). To change something, see [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
