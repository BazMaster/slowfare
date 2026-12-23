# 3. Identical searches share one run

**Problem.** When many people search the same popular flight at once, every search would call every supplier.

**Options**

1. A lock in Redis around each supplier call. Others wait for the lock and keep a worker busy.
2. Later visitors join the search that is already running.

**Choice.** Option 2. A partial unique index in PostgreSQL allows one running search per route, date, number of adults and cache choice. The loser of a race gets a unique violation and joins the winner. There is no lock that can expire too early or be left behind.

**Cost.** Visitors share a search id. That is fine here, because a search holds no personal data. With accounts, a search per visitor pointing to a shared run would be needed.
