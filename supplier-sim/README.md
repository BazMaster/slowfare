# Supplier simulator

Three invented flight suppliers for SlowFare. They are slow, use different formats and fail in different ways. All names, flights and prices are made up.

| Supplier | Format | Time | Trouble |
|---|---|---|---|
| Alpha | JSON | about 2 s | none, unless you break it |
| Bravo | XML | about 8 s | errors come with HTTP 200, one journey has no fare |
| Charlie | JSON, 5 pages | about 30 s | the first request for page 3 fails |

The exact API is in [docs/architecture.md](../docs/architecture.md#simulator-api).

## Run

You need Node 24. There is no build step and there are no runtime dependencies.

```sh
npm ci
npm start          # http://localhost:8080
npm test
npm run typecheck
npm run fixtures   # save the responses again for the PHP contract tests
```

Set the port and the delays with `PORT`, `SIM_ALPHA_DELAY_MS`, `SIM_BRAVO_DELAY_MS`, `SIM_CHARLIE_PAGE_DELAY_MS` and `SIM_QUOTE_DELAY_MS`.

Break a supplier (`normal`, `down` or `hang`):

```sh
curl -X PUT localhost:8080/control/suppliers/bravo -d '{"mode":"down"}'
```

## How it works

- Flights are not stored. They are calculated from a hash of supplier, route, date and index, so the same search always gives the same flights.
- Bravo and Charlie also sell a few flights of the other suppliers, for up to 6% more or less. See `RESOLD` in `src/flights.ts`.
- About 40% of the offers get a new price every minute, at most 5% away from the normal fare. About 5% are sold out at a price check.
- An offer id such as `AL-LIS-BER-2027-03-14-2-0` contains the search and the index, which is enough to calculate the price again.
- Flights exist between LIS, BER, WAW, MAD, CDG, AMS, VIE, CPH, ATH and FCO. Any other code, for example `FAE`, gives an empty answer.
- An invalid request gets HTTP 400 in the format of the supplier. One request can have 1 to 9 passengers.
- Only the modes and the failed page 3 requests are kept in memory. A restart clears them.

If you change an answer, run `npm run fixtures` and commit the new files. A test compares them with the simulator, so the PHP clients are always tested against real answers.
