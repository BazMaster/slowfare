# 6. A small circuit breaker of our own

**Problem.** A dead supplier costs time and workers in every search.

**Options**

1. A package.
2. About 100 lines on top of Laravel's cache and locks.

**Choice.** Option 2. The rule is short: three failed searches in a row stop calls for 45 seconds, then one trial call decides. The packages we looked at release the job to try later. A live search must instead tell the visitor at once that this supplier is not being asked.

A call that our own search deadline cuts short is not counted: it says nothing about the supplier. The breaker counts failed searches, not HTTP attempts. `SupplierHttp` first retries errors itself, but never a timeout: a supplier that was too slow once would only waste the time twice.

**Cost.** We maintain it ourselves. The limit is a count, not an error rate, so a supplier that fails every second time never opens the breaker.
