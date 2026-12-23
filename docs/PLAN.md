# Plan for v0.1.0

## Goal

Show, in a project that starts with one command, how to build a fast flight search on slow and unreliable supplier APIs. First offers appear at once, the rest arrive as suppliers answer.

## Scope

In: one-way search, three simulated suppliers, partial results, cache with a freshness rule, price check before selection, circuit breaker, live page, benchmark.

Out: payments, accounts, real suppliers, Kubernetes, more microservices, return and multi-city trips, currency conversion.

The design is in [architecture.md](architecture.md), the choices in [decisions/](decisions/).

## Stages

| # | Stage | Done when |
|---|---|---|
| 1 | Frame and simulator | `docker compose up` starts all services; the simulator follows the contract and its tests pass; CI runs |
| 2 | Suppliers | Three clients return the same `Offer` type; contract tests use saved responses that the simulator also has to match |
| 3 | Search | Queued jobs save partial results; one dead or slow supplier does not block the search; a job can run twice; the deadline always closes a search |
| 4 | Freshness | Cached prices are marked and refreshed; price is checked before selection; identical searches at the same time share one run; the breaker opens after repeated failures |
| 5 | Interface | Live results, supplier timeline, empty and error states, mobile layout, reload keeps results; one Playwright scenario passes |
| 6 | Release | Benchmark cold and warm, README with GIF, review by a fresh reader, clean install, v0.1.0 |

Stage 3 needs 1 and 2. Stage 5 needs only the API contract, so it runs in parallel with 2-4.

## Risks

| Risk | Answer |
|---|---|
| Slow supplier jobs use up all workers | One queue and worker pool per supplier |
| Lost WebSocket messages | Messages are only hints; the snapshot in PostgreSQL is the truth |
| Simulator and clients drift apart | Both are tested against the same saved responses |
| Slow tests | Delays are configurable, close to zero in tests |
| Docker on Windows is slow with mounted folders | The normal start uses built images; `vendor` and `node_modules` live in volumes in development |
