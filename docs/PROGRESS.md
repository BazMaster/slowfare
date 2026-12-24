# Progress

## v0.2.0: done and verified (2026-12-24)

- The same flight from several suppliers is one card ([decision 7](decisions/0007-same-flight.md)). Filter by stops and sorting, kept in the page address (issues #2 and #3).
- The simulator sells some flights through several suppliers: 40 offers are 34 flights.
- Backend: 159 tests, PHPStan level 8 and Pint pass. Frontend: 70 tests and types. Simulator: 29 tests and types. 30 deliberate breaks of the new code were all caught.
- Playwright scenario passes against the running project with full delays.
- Update from v0.1.1 on the same database: the old search kept its 40 offers and prices. There is no migration.
- Benchmark repeated for v0.1.1 and v0.2.0 on the same computer, one after the other: medians within 0.02 s.
- Independent review: one serious finding (a covered supplier name on phones) and nine minor ones. All are fixed or described as limits.
- Not checked: a real screen reader, Safari and Firefox.

## v0.1.1: done and verified (2026-12-24)

- All five points of issue #6 are fixed. Each fix has a test that fails without it: every fix was undone once to prove that.
- Backend: 134 tests, PHPStan level 8 and Pint pass. Frontend: 37 tests and types. Simulator: 27 tests and types.
- Playwright scenario passes against the running project with full delays.
- Running project: prices get their age label on an open page; forms get 415; the queue closed six silent searches 0.8 to 5.8 seconds after their deadline, never before.
- Independent review: nothing serious, four minor findings about texts, all fixed.
- The benchmark was not repeated: its numbers in the README are from v0.1.0.

## v0.1.0: done and verified (2026-12-23)

- Simulator: 27 tests, both sides of the contract use the same saved responses.
- Backend: 113 tests, PHPStan level 8 and Pint pass. 13 deliberate breaks of the code were all caught by tests.
- Frontend: 36 tests, types and build passed in a container.
- Running project: cold and warm cache, broken and hanging supplier, 30 identical searches at once, no flights.
- Playwright scenario passes against the running project with full delays.
- Benchmark without failed checks, GIF, README, decisions, community files.

- Independent review: one serious and eight minor findings, all fixed. The serious one was repeated on the running project after the fix.
- All four CI checks are green on the pull request.

- A fresh reader started the project from a clean clone with only the README. Their suggestions are applied.
- Repository description, topics, private vulnerability reporting and four `good first issue` tasks.

## Next step

- Nothing is in progress. Issues #4 and #5 are left for contributors. Later work is in [ROADMAP.md](ROADMAP.md).

## Good to know

- Run PHP checks with the `check` service: on a mounted Windows folder they take minutes.
- Do not change source files while an image is being built: the image takes whatever is there at that moment.
- The computer restarted twice during parallel image builds. Build images one at a time.
