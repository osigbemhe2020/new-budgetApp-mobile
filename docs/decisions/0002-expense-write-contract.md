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

Capture and acknowledgement ordering:

1. The app writes the cache row and queue entry in one SQLite transaction.
   It must never commit them independently.
2. When network and authentication are available, the app sends the queued write
   once per attempt.
3. Only a server success response (`201` for create) changes the expense to
   saved and stores the server id in the cache.
4. A confirmed payload-refusal changes the expense and queue state to refused.
5. A timeout, connection loss, `502`, `504`, or interrupted response changes
   the outcome to unknown.
6. A `401` or `403` changes the outcome to auth required and never proves that
   the payload was refused or committed.
7. An unknown or auth-required create is reconciled by read-back before any
   resend. Automatic retry is prohibited.

The user-facing cached list can show pending, refused, or unknown rows while
offline, but cached balance is explicitly a local balance. The server collection
is authoritative for anything labeled saved by the app.

## 2. Money units

The app stores entries and balances in whole kobo as integers. The expense API
uses major currency units: create probes sent `5000`, while list probes returned
`"5000.00"`.

Before create, the app converts kobo to a major-unit JSON number exactly. For
example, `500000` kobo becomes JSON `5000`; `50000` kobo becomes JSON `500`.
The app must not send kobo as the API amount.

For read-back matching, the app parses every server list amount into integer
kobo. `"5000.00"` becomes `500000` kobo; `"500.00"` becomes `50000` kobo.
The comparison must not use JavaScript floating-point equality or raw string
and number equality.

## 3. Outcome states and exact messages

The queue states are pending unsent, refused, unknown, auth required, and saved.

### Pending unsent

Exact message: `Expense waiting to send.`

A pending write is sent when the app is in the foreground, network is available,
and a valid account session exists. App start and network recovery may trigger a
single send attempt. Signing out or losing network pauses the queue.

### Exact refused message

`Expense not saved. The server refused the write.`

A row is refused only for a confirmed expense-payload refusal, such as `400`
with `Amount must be greater than 0` or
`expense_name and amount are required`. It is not valid to classify every HTTP
error as refused. A raw server message is never the entire UI message.

### Exact unknown-outcome message

`Save status unknown. The server outcome could not be confirmed.`

Timeout, connection loss, `502`, `504`, proxy failure, and interrupted responses
are unknown. No automatic retry follows unknown; the user chooses `Retry save`.

### Auth required message

`Sign in to save this expense.`

A `401` or `403` does not prove that the expense payload was refused or that the
database committed it. It pauses the queue until sign-in or session revalidation.

## 4. Retry and duplicate rule

The client owns retries. Restart or network recovery must not automatically
resend an unknown create.

Before every create send, the app stores a baseline snapshot of server expense
ids and rows. The baseline is captured immediately before the send; it is not
computed from the device capture time or from `created_at`.

Before any retry or auth-required resend:

1. Read `/expenses` through an authenticated request.
2. Normalize each server amount to integer kobo and compare exact name, category,
   and amount kobo against the captured payload.
3. Consider only server rows whose ids are absent from the baseline snapshot.
4. If exactly one new matching row exists, store its server id, mark saved, and
   remove the queue entry. Do not resend.
5. If zero new matching rows exist, send the original payload once, with no
   further automatic send.
6. If more than one new row matches or the match is ambiguous, do not guess.
   Show `Possible duplicate found. Choose whether to keep only the server copy or remove the duplicate.`

The stable local operation id is recorded for queueing only. The service does
not accept or echo it, so it does not prove server deduplication. The baseline
snapshot prevents an earlier legitimate expense with the same fields from being
mistaken for the current capture.

A refused payload is never sent automatically. The user must edit it and choose
`Try again`.

The default retry affordance for an unknown create is `Retry save`. It must
remain unavailable while an attempt is in progress. A refusal row is not
retried automatically and is not sent again unless the user edits it and chooses
`Try again`.

This rule makes duplicate submission detectable: matching server rows are
reconciled before sending and presented to the user if a response remains
ambiguous. It also prevents repeated automatic sends after a lost response.

## 5. Existing phone-only entries and offline behavior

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

## 6. Worked example: captured expense, lost response

A user captures an expense named `Bus fare`, amount `500.00` naira (`50000`
kobo), category `Transport`, while connected.

1. The app writes the pending cache row and queue entry in one SQLite
   transaction.
2. The app shows `Expense waiting to send.` in the local list and does not show
   `Saved`.
3. The app records baseline server ids and sends `POST /expenses` once with
   JSON `{"expense_name":"Bus fare","amount":500,"category":"Transport"}`.
4. The response is lost after the server commits the expense. The app does not
   receive `201` and must classify the outcome as unknown.
5. The app updates the row and queue entry to unknown and shows:
   `Save status unknown. The server outcome could not be confirmed.`
6. The user is told to choose `Retry save` only after connectivity is available.
7. The user chooses `Retry save`. The app first reads `/expenses` and normalizes
   list amounts such as `"500.00"` into `50000` kobo.
8. If exactly one row added since the baseline snapshot matches `Bus fare`,
   50000 kobo, and `Transport`, the app stores its server id,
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
- Create echo amounts are JSON numbers, while list amounts are decimal strings.
- Create probes return `201` and a server expense id.
- Repeating a create request returned `201` and a second record with a new id;
  the service provides no duplicate refusal.
- No update or delete server behavior was established by the expense probes.
- Local SQLite is the existing cache and survives relaunch and offline reading.
