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

## 2. Money units: deliberately unestablished

The app stores entries and balances in whole kobo as integers. The expense list
probe returned amount strings such as `"5000.00"`, and the create echo showed
`5000` as a JSON number. Those responses do not establish what the create request
carried.

The E3 request body was not captured. The `5000` value in the plan is a plan,
not evidence. It is therefore not established whether the create API expects
major units, kobo, or another representation.

Until an authenticated create request is observed from the app or a clean
Postman request with a captured payload proves the boundary:

- Do not infer a kobo-to-major-unit conversion.
- Do not enable a create write that sends an assumed amount.
- Do not claim read-back amounts match the request by inventing a factor.
- Keep local SQLite kobo values separate from any server payload field.

When the create request unit is verified, add that exact boundary rule here.
Server list amounts may still be converted to integer kobo only after the
request-side representation is known and both values are proven to describe the
same currency unit. Raw string and number equality must never be used.

## 3. Outcome states and exact messages

The queue states are pending unsent, baseline unavailable, refused, unknown,
auth required, and saved.

### Pending unsent

Exact message: `Expense waiting to send.`

A pending write is sent when the app is in the foreground, network is available,
and a valid account session exists. Before the first send, the app attempts a
baseline read. App start and network recovery may trigger a single send attempt.
Signing out or losing network pauses the queue.

### Exact baseline-unavailable message

`Waiting to save. The server could not be checked.`

This state means no create request was sent. It is used only when a pre-send
baseline read fails or returns an invalid collection response. It is not unknown:
the app knows the POST did not leave the device. The row remains pending locally
and no retry is started automatically. The app may retry the baseline read when
connectivity and foreground state return.

The baseline is stored durably only after a successful parsed read. An empty
list is a valid zero-row baseline. A failed or invalid read is not zero rows.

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

Before every create send, the app performs an authenticated `GET /expenses`.
The baseline is the successful collection response: its server expense ids and
rows. The baseline must be stored durably with the queue entry in the same
SQLite transaction that stores or updates the queued write. It is not computed
from the device capture time or from `created_at`; the transaction commit and
queue record occur before the create request is sent.

If the baseline read fails or the process cannot parse a valid collection
response, the app does not send. It remains baseline unavailable and shows
`Waiting to save. The server could not be checked.` A successful empty list is
different from a failed read: only a parsed successful empty list is a baseline
with zero rows.

After the app restarts or the process dies, the baseline remains because it is
stored with the queue entry. It is never recreated from memory. A queued write
with no valid baseline is never retried or resent until a new successful
baseline read can be captured.

Before any retry or auth-required resend:

1. Read `/expenses` through an authenticated request.
2. Apply only the request-unit rule that was separately proved by a captured
   create request. Normalize the server amount and captured payload to the same
   verified representation, then compare exact name, category, and amount.
3. Consider only server rows whose ids are absent from the baseline snapshot.
4. If exactly one new matching row exists, store its server id, mark saved, and
   remove the queue entry. Do not resend.
5. If zero new matching rows exist, send the original payload once, with no
   further automatic send.
6. If more than one new row matches or the match is ambiguous, do not guess or
   claim repair. Show
   `Possible duplicate found. The server has no verified remove action.`
   The app offers only local review or dismissal. It does not promise that server
   duplicate rows were removed.

The stable local operation id is recorded for queueing only. The service does
not accept or echo it, so it does not prove server deduplication. The durable
baseline snapshot prevents an earlier legitimate expense with the same fields
from being mistaken for the current capture, even after relaunch.

A refused payload is never sent automatically. The user must edit it and choose
`Try again`. No HTTP status, including `502`, `504`, `401`, or `403`, is treated
as a confirmed expense payload refusal.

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

A unit contract has first been observed through a captured create request, and
an expense named `Bus fare`, amount `500.00` naira (`50000` kobo), category
`Transport` is therefore ready for the server write while connected.

1. The app writes the pending cache row and queue entry in one SQLite
   transaction.
2. The app shows `Expense waiting to send.` in the local list and does not show
   `Saved`.
3. The app durably stores a successful baseline snapshot and sends
   `POST /expenses` once using the captured create-unit rule. This worked example
   does not state whether `500.00` naira is represented by a major-unit or kobo
   JSON value; that value is filled only by the separate captured-request probe.
4. The response is lost after the server commits the expense. The app does not
   receive `201` and must classify the outcome as unknown.
5. The app updates the row and queue entry to unknown and shows:
   `Save status unknown. The server outcome could not be confirmed.`
6. The user is told to choose `Retry save` only after connectivity is available.
7. The user chooses `Retry save`. The app first reads `/expenses`. Because unit
   conversion is disabled until the request unit is observed, read-back matching
   uses only the exact, verified server/request representation established for
   the expense contract.
8. If exactly one row added since the baseline snapshot matches `Bus fare`,
   50000 kobo, and `Transport`, the app stores its server id,
   marks the row saved, removes the queue entry, and shows no duplicate.
9. If no match is found, the app sends the original create payload once.
10. If the server accepts the retry and returns `201`, the app stores the returned
    server id and marks it saved.
11. If the server's response is lost again, the app leaves the row unknown and
    does not send it again automatically.
12. If the read-back finds two matching rows, the app shows:
    `Possible duplicate found. The server has no verified remove action.`
    It offers local review only.

In all cases, the local row remains readable, but a newly created expense is
presented as saved only after the acknowledgement or unambiguous read-back rule
is satisfied.

## Evidence this contract relies on

- The expense collection is authenticated and reads from the server.
- Create echo and list amounts differ in observed JSON representation.
- The create request body is not established by E3 and no unit conversion is
  inferred from the echo or plan.
- Create probes return `201` and a server expense id.
- Repeating a create request returned `201` and a second record with a new id;
  the service provides no duplicate refusal.
- No update or delete server behavior was established by the expense probes;
  duplicate removal must not be offered as a server action.
- Local SQLite is the existing cache and survives relaunch and offline reading.
