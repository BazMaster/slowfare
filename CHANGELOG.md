# Changelog

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [0.2.0] - 2026-12-24

### Added

- The same flight from several suppliers is one card with the lowest price. Its other offers can be opened, compared and selected.
- Filter by number of stops, and sorting by price, duration or departure. Both are kept in the page address.
- After a price check, the page names another supplier that sells the same flight.
- `flight_key` for each offer in the API: equal for offers of the same flight.
- The simulated suppliers now sell some flights of each other. Before, no flight was ever sold twice.

### Changed

- An offer that turns out to be sold out is removed from the search. Before, it stayed in the list. A page that is already open may show it until it loads the search again.
- Flight numbers have no zeros in front: `NW0118` is now `NW118`.

## [0.1.1] - 2026-12-24

### Fixed

- A page that stays open now shows the age of prices older than 2 minutes. Before, only a reload did.
- A slow call from before a pause can no longer end the trial call of the circuit breaker, or close the breaker.
- The job that closes a search with a silent supplier could run up to one second too early and do nothing. Now it always runs after the deadline, within a few seconds.
- A supplier is no longer called when less than 50 ms are left before the deadline.

### Security

- `POST` and `PUT` requests must be `application/json`, anything else gets 415. Other websites could start searches with a plain form.

## [0.1.0] - 2026-12-24

First working prototype.

### Added

- One-way flight search over three simulated suppliers: JSON, XML, and slow pages with errors.
- Offers appear as soon as a supplier sends them, and survive a reload or a lost connection.
- Supplier timeline: who answered, who failed, what came from the cache.
- Cache with a freshness rule. Cached prices are marked with their age and refreshed.
- Price check before an offer is selected.
- Circuit breaker, and buttons to break and repair suppliers.
- Benchmark with separate results for cold and warm cache.

[0.2.0]: https://github.com/BazMaster/slowfare/releases/tag/v0.2.0
[0.1.1]: https://github.com/BazMaster/slowfare/releases/tag/v0.1.1
[0.1.0]: https://github.com/BazMaster/slowfare/releases/tag/v0.1.0
