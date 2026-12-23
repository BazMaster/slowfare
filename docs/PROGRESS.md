# Progress

## Done and verified (2026-12-23)

- Simulator: 27 tests, both sides of the contract use the same saved responses.
- Backend: 102 tests, PHPStan level 8 and Pint pass. 13 deliberate breaks of the code were all caught by tests.
- Frontend: 35 tests, types and build passed in a container.
- Running project: cold and warm cache, broken and hanging supplier, 30 identical searches at once, no flights.
- Playwright scenario passes against the running project with full delays.
- Benchmark without failed checks, GIF, README, decisions, community files.

## Not done yet

0. Fix the offer list at about 1100 px width: "Cached price" covers the flight numbers and the Select button sticks out. Then record `docs/demo.gif` again, it shows this fault.
1. Open a pull request from `search` to `main` and get all CI checks green. CI has never run.
2. Independent review by an agent that did not write the code. Fix serious findings.
3. Start from a clean clone using only the README.
4. Merge to `main`, set description and topics, open 3-5 `good first issue` issues, enable private vulnerability reporting.
5. Check the history for secrets and private email, release v0.1.0, install from the release.
6. Owner's notes: `.local/interview-ru.md`, `.local/for-vasili.md`.

## Good to know

- All work is on the branch `search`. `main` has only the first commit.
- Run PHP checks with the `check` service: on a mounted Windows folder they take minutes.
- The computer restarted twice during parallel image builds. Build images one at a time.
