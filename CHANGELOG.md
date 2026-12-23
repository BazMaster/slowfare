# Changelog

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [0.1.0] - 2026-12-23

First working prototype.

### Added

- One-way flight search over three simulated suppliers: JSON, XML, and slow pages with errors.
- Offers appear as soon as a supplier sends them, and survive a reload or a lost connection.
- Supplier timeline: who answered, who failed, what came from the cache.
- Cache with a freshness rule. Cached prices are marked with their age and refreshed.
- Price check before an offer is selected.
- Circuit breaker, and buttons to break and repair suppliers.
- Benchmark with separate results for cold and warm cache.

[0.1.0]: https://github.com/BazMaster/slowfare/releases/tag/v0.1.0
