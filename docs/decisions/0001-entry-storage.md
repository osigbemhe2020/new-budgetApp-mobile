# 0001: Where entries are stored

Date: 2026-11-03
Status: Superseded by 0002

## Historical decision

This decision originally specified that a signed-in user's entries live only in
the device SQLite cache. It established offline reads, account ownership, and
atomic local writes.

That historical statement is no longer the complete authority for an expense
that is presented as saved.

## Current rule

SQLite remains the cache for reading and offline use. It does not determine
whether a write is server-saved. The server is authoritative for anything
presented as saved, and server-returned expense ids must be retained in the
cache when confirmed.

The complete write, queue, refusal, unknown-outcome, retry, duplicate, and
offline behavior is specified in
[0002: Expense writes, cached data, and the pending queue](./0002-expense-write-contract.md).

## Cache meaning

- Entries may survive relaunch and offline reading through SQLite.
- Every cache row remains owned by the local account id.
- A legacy phone-only entry has no server id and is not presented as server-saved.
- Clearing app data may remove the local cache, but it must not remove or
  rewrite server-confirmed expense truth.

## Retired assumptions

- The device is the source of truth for an entry presented as saved.
- SQLite persistence alone proves server acceptance.
- A local edit or delete is server-accepted.
- A new device can reconstruct entries from cleared local data.