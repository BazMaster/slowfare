# 2. One queue and worker pool per supplier

**Problem.** A supplier call blocks a worker for up to 30 seconds. In a shared pool, one slow supplier soon occupies every worker, and the fast one waits too.

**Options**

1. One shared queue with many workers.
2. One queue and a fixed pool per supplier.
3. Asynchronous HTTP: one process waits for many suppliers.

**Choice.** Option 2, with Laravel Horizon. The pools are built from `config/suppliers.php`, so a new supplier gets its own workers without a change in code.

**Cost.** Each waiting call holds a PHP process with its memory. Charlie has 8 workers and needs about 30 seconds, so it completes about 16 different uncached searches per minute. In a larger burst, searches that waited in the queue reach their deadline with only a part of Charlie's offers, or none. The breaker does not count that as a failure of the supplier. Option 3 scales better for pure waiting, but is harder to read and to debug.
