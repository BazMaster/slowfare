# 1. WebSocket messages are hints, the snapshot is the truth

**Problem.** Results arrive over 30 seconds. Visitors reload pages and lose connections, and a WebSocket message sent in that moment is gone.

**Options**

1. Send the offers inside WebSocket messages.
2. Send only `{id, version}` and let the browser load the full snapshot over HTTP.
3. No WebSocket, only polling.

**Choice.** Option 2. PostgreSQL holds the state. A signal, a reconnect, a reload and slow polling all do the same thing: load the snapshot. `version` only grows, so an older answer never replaces a newer one.

**Cost.** One more HTTP request per change, and the whole list each time. With about 40 offers this is small. With thousands, the API would need a "changes since version N" answer.
