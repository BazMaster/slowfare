# 5. The supplier simulator is a small Node.js service

**Problem.** The simulator mostly waits: up to 30 seconds for each request, for many requests at once.

**Options**

1. PHP, like the rest. Every waiting request holds a thread or process.
2. Node.js without any packages. Waiting requests cost almost nothing.
3. A ready mock server such as WireMock. Paging, price changes and "fails the first time" are hard to express there.

**Choice.** Option 2. It also proves that the PHP side works with a service it shares no code with.

The simulator's tests produce the same files that the PHP contract tests read. If either side changes a format, a test fails.

**Cost.** A second language in the repository.
