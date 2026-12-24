# 4. Freshness: use, show and refresh, or forget

**Problem.** A cache makes the search fast, but prices change. Hiding that would mislead visitors.

**Choice.** One rule in `FreshnessPolicy`, counted from the moment the supplier was asked:

| Age | What happens |
|---|---|
| under 2 minutes | shown, supplier not called |
| 2 to 15 minutes | shown at once, supplier called, prices replaced |
| older | not shown |

A cached price is always marked with its age. A live price is marked too when it is about 2 minutes old, also on a page that stays open. Only complete answers are cached, so a half-loaded supplier cannot look complete later. Before an offer is selected, the supplier is asked for the price again, whatever the cache says.

`Cache::flexible()` in Laravel does something similar, but it refreshes after the response inside the web process. Here a refresh can take 30 seconds and belongs in a queue.

**Cost.** For up to 2 minutes a visitor may see an old price in the list. The check before selection catches it.
