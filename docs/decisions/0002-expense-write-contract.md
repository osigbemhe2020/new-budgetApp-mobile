# 0002: Expense writes, cached data, and the pending queue

Date: 2026-12-12
Status: Proposed

## Scope

This document defines the user and engineer contract for expense create, edit,
and delete writes. It is a behavior contract, not an implementation ticket.

The deployed expense service is currently the probe-confirmed source for the
expense collection. It does not implement duplicate protection: repeating the
same create request produces another expense record.

## 1. Cache, queue, and server truth

The device keeps local data so expense reading works after a relaunch or while
offline. That cache is not evidence that a write has been accepted by the
server.

The terms below are separate:

- **Cached expense**: a row available in the device SQLite cache for reading,
  list rendering, or balance calculation.
- **Queued write**: a create, edit, or delete operation waiting for a server
  acknowledgement or a server refusal. A queue entry contains the stable local
  operation id, the operation type, the user id, the captured payload, the
  attempt count, and the current outcome state.
- **Saved expense**: an expense that the app has a successful server response
  for, or a server read-back result that positively identifies it. It is only
  then presented as saved.

Cache writes and server writes must be ordered as follows:

1. Capture the user's action in one local SQLite transaction.
2. Add the queue entry and leave the cache row in an unresolved or
   pending state.
3. Send the queue entry to the server exactly once per attempt.
4. Only a server success response (`201` for create) changes the expense to
   saved and stores the server id in the cache.
5. A refusal changes the queue entry and cache row to refused. It does not
   become saved.
6. A timeout or connection loss changes the queue entry and cache row to
   unknown. The local cache may remain for reading, but the app must not claim
   server acceptance until an acknowledgement or successful read-back matches
   the operation.

The user-facing cached list can show pending, refused, or unknown rows while
offline, but cached balance is explicitly a local balance. The server collection
is authoritative for anything labeled saved by the app.

## 2. Outcome states and exact messages

There are only two write outcomes for the UI:

- **Refused**: the server returned an HTTP error before acknowledging the
  expense. Known examples include `400` validation errors, `401` missing or
  expired credentials, and `403` invalid credentials.
- **Unknown**: no server refusal or success was received. This includes a
  timeout, a lost connection, or an interrupted response after the server may
  have committed the write.

These states must not collapse into one generic failure state.

### Exact refused message

`Expense not saved. The server refused the write.`

The UI may show a specific reason below this line only when the reason is
confirmed by the service. Raw server messages are not displayed as the whole
error. Examples: `The amount must be greater than zero.` or
`A name and an amount are required.`

### Exact unknown-outcome message

`Save status unknown. The server outcome could not be confirmed.`

No retry is started by this message alone. The row remains available in the
local cache and queue, and the exact retry action is described below.

## 3. Retry without duplicate protection

- The client owns retries; the server never receives an automatic retry simply
  because the app process restarted or lost connectivity.
- Automatic retry is forbidden for an unknown outcome. A request is not retried
  merely because a timeout elapsed or the connection dropped.
- The user explicitly chooses `Retry save` from the unknown row or pending queue.
- Before retrying a create, the app performs an authenticated read of the server
  expense collection. It compares the captured name, amount, category, user id,
  and an operation-time window against server rows.
- If exactly one matching server row is found, the app records that server id,
  marks the local row saved, and removes the queue entry. It does not resend.
- If one or more matching rows are found but they cannot be distinguished, the
  app presents `Possible duplicate found. Choose whether to keep only the server
  copy or remove the duplicate.` and stops automatic action.
- If no matching row is found, the app sends the original create payload once,
  using the same stable local operation id for its record. The stable id is
  recorded locally only; it is not evidence that the server deduplicates it,
  because no server duplicate contract exists.
- A second server match check is performed after the single retry response. If
  the response is unknown again, no further automatic send is made.

The default retry affordance for an unknown create is `Retry save`. It must
remain unavailable while an attempt is in progress. A refusal row is not
retried automatically and is not sent again unless the user edits it and chooses
`Try again`.

This rule makes duplicate submission detectable: matching server rows are
reconciled before sending and presented to the user if a response remains
ambiguous. It also prevents repeated automatic sends after a lost response.

## 4. Existing phone-only entries and offline behavior

Existing entries already in SQLite before server writes are added are legacy
phone-only entries. They have no server id and must not be described or shown as
server-saved.

- Legacy entries remain readable, editable, and deletable on the device.
- A legacy edit or delete is local only until server update or delete support is
  implemented and acknowledged. The UI must not say `Saved`, `Updated`, or
  `Deleted from server` for those operations.
- Legacy entries must remain visible for reading while the account is signed out
  or offline. User ownership remains the SQLite `user_id` key.
- New creates are offline-capable as cached rows and queue entries, but they are
  not saved until a server success or unambiguous read-back is confirmed.
- Reading offline means reading the local SQLite cache only. It does not refresh
  server truth or prove cross-device synchronization.
- Writing offline means capturing the data locally and queueing it. It does not
  mean server acceptance.

## 5. Worked example: captured expense, lost response

A user captures an expense named `Bus fare`, amount `5000` kobo, category
`Transport`, while connected.

1. The app atomically writes a pending cache row and a queue entry.
2. The app shows `Bus fare` as pending in the local list and does not show
   `Saved`.
3. The app sends `POST /expenses` once.
4. The response is lost after the server commits the expense. The app does not
   receive `201` and must classify the outcome as unknown.
5. The app updates the row and queue entry to unknown and shows:
   `Save status unknown. The server outcome could not be confirmed.`
6. The user is told to choose `Retry save` only after connectivity is available.
7. The user chooses `Retry save`. The app first reads `/expenses`.
8. If exactly one matching `Bus fare` row exists, the app stores its server id,
   marks the row saved, removes the queue entry, and shows no duplicate.
9. If no match is found, the app sends the original create payload once.
10. If the server accepts the retry and returns `201`, the app stores the returned
    server id and marks it saved.
11. If the server's response is lost again, the app leaves the row unknown and
    does not send it again automatically.
12. If the read-back finds two matching rows, the app shows:
    `Possible duplicate found. Choose whether to keep only the server copy or
    remove the duplicate.`

In all cases, the local row remains readable, but a newly created expense is
presented as saved only after the acknowledgement or unambiguous read-back rule
is satisfied.

## Evidence this contract relies on

- The expense collection is authenticated and reads from the server.
- Create probes return `201` and a server expense id.
- Repeating a create request returned `201` and a second record with a new id;
  the service provides no duplicate refusal.
- No update or delete server behavior was established by the expense probes.
- Local SQLite is the existing cache and survives relaunch and offline reading.
