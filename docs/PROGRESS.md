# Progress

## Done and verified (2026-12-23)

- Simulator: 27 tests, both sides of the contract use the same saved responses.
- Backend: 113 tests, PHPStan level 8 and Pint pass. 13 deliberate breaks of the code were all caught by tests.
- Frontend: 35 tests, types and build passed in a container.
- Running project: cold and warm cache, broken and hanging supplier, 30 identical searches at once, no flights.
- Playwright scenario passes against the running project with full delays.
- Benchmark without failed checks, GIF, README, decisions, community files.

- Independent review: one serious and eight minor findings, all fixed. The serious one was repeated on the running project after the fix.
- All four CI checks are green on the pull request.

## Not done yet

1. Start from a clean clone using only the README.
2. Merge to `main`, repository settings, `good first issue` tasks.
3. Release v0.1.0 and check the installation from it.

## Good to know

- Run PHP checks with the `check` service: on a mounted Windows folder they take minutes.
- The computer restarted twice during parallel image builds. Build images one at a time.
