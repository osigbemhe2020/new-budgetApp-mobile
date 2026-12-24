# Implementation plan: integrating income and expense endpoints

Written against: `signup.tsx`, `login.tsx`, `SessionProvider.tsx`, the SQLite layer (`entries` table), `dashboard.tsx`, `money.tsx`, the expense controller and model, and contract 0002.

Not yet seen: `identity.ts`, `entries/types.ts`, `EntryDashboard.tsx`, the capture/edit form.

## 0. Findings in the current code that shape the plan

| # | Finding | Consequence |
|---|---|---|
| 1 | `getBalanceKobo` and `getEntryTotals` compute balance from local rows. | The server balance subtracts the savings percentage and debt, and carries forward the last cycle. Local arithmetic will disagree. For server-backed data, show `month_summary` / `current_cycle` from the server. |
| 2 | Local rows have a user-chosen `entry_date`. `POST /expenses` accepts only `expense_name`, `amount`, `category`; the server stamps the date. | A past-dated expense cannot be sent. Decide: hide the date picker for server-backed expenses, or show the server date after saving. Confirm the income route's behaviour in the probe. |
| 3 | `category` is `NOT NULL` locally. Income rows on the server have no category. | Keep the column. Store an empty string for income and don't send it. |
| 4 | `SessionProvider.checkSessionWithServer` treats any non-2xx from `/auth/profile` as `invalid` and clears the session. | A `500` or `502` signs the user out. Only `401` and `403` should mean invalid. Other statuses should mean unreachable. |
| 5 | `API_BASE_URL` is defined separately in `signup.tsx`, `login.tsx` and `SessionProvider.tsx`. | Move it to one module used by all, plus the new client. |
| 6 | The migration code only runs for `user_version < 1`. | Add a `< 2` step. Don't recreate the table: its `CHECK` constraints are kept, and new columns are added with `ALTER TABLE`. |
| 7 | `entries.id` is a client-generated stable id, and `addEntry` uses `INSERT OR IGNORE`. | The id is the local operation id from the contract. It prevents local duplicates only, not server ones. |
| 8 | Contract 0002 says `401` **and** `403` mean "auth required". The backend returns `403` for business refusals too (cycle locked, debt feature locked) and for an invalid token. | The classifier has to read the response body. See 1.2. This corrects the table I gave earlier, which skipped the token case. Update 0002 to match. |
| 9 | Money unit. Probe S1 (request body captured) shows the server stores exactly the number it is sent: `amount: 100000` came back as `100000` and as `total_income: 100000`. The expense create body was not captured (E3), but the controller passes `amount` straight through with no conversion. | The server has no unit of its own, so **the app chooses it**. Decision 4 in section 4. Re-run one expense create with the body captured to close this for expenses. |
| 10 | The deployed service already returns a flat `expenses` array with no `release_date`, `is_released` or `release_info` (probes E4, E14). | Contract v0.1 is out of date. Don't build the `unreleased` / `released` split or the "default release date" handling. |
| 11 | `month_summary.balance` fell from 100000 to 75000 after a 5000 expense (E3). That is 20000 more than the expense. | Consistent with a savings deduction (inferred, not probed). The balance depends on which route ran last, so show the latest server value and never compute it. |
| 12 | Probe E9 shows `403 Access denied. Invalid token.`; E2 and E2a show `401` for a missing or expired token. | Matches finding 8. The classifier treats `401`, and a `403` whose message mentions the token, as auth required. |

## 1. Before any code

1. **Probes: done on 2026-12-09** (userId 26). Established: login, income create, expense create, list, repeat creates a duplicate, `400` on amount 0 and missing name, `401` with no token or an expired token, `403` on an invalid token. Still needed before the matching step:
   - `POST /expenses` re-run with the **request body captured** from the Postman Console, using a fractional amount (for example `500.5`). Needed before step 6.
   - `GET /income`. Never probed, so the income row shape is unobserved. Needed before step 4.
   - Overspend and the `403` business refusals, update and delete, and a locked cycle. Needed before steps 6 and 7.
   - `POST /income/add` with a date field, if the form keeps a date picker.
2. **Backend ownership fix** on `PUT` and `DELETE /expenses/:id` (compare `expense.userId` to `req.user.id`). Confirm who owns that repo.
3. **1.2 Status classification**, written into 0002:
   - refused: `400` with a payload message, or `403` whose body is a known business refusal (`cycle is locked`, or carries `cycles_remaining`)
   - auth required: `401`, or `403` with an invalid-token message
   - unknown: `500`, `502`, `504`, timeout, lost connection
   - anything else unrecognised: unknown, never refused

## 2. Build order

### Step 1: API client (`src/lib/api/`; check what's already in `src/lib`)
- One `API_BASE_URL`, used by signup, login, `SessionProvider` and the client.
- `request(path, { method, body, token, timeoutMs })` with an `AbortController`.
- Returns a tagged result: `ok`, `refused`, `auth_required`, `unknown`, using the classifier from 1.2.
- Typed mappers: `mapIncomeRow`, `mapExpenseRow`, `mapMonthSummary`. These parse amounts with `Number()`, convert to kobo using the unit from the probe, and map `name` / `source_name` / `expense_name` to `label`.
- Done when: unit tests cover each status class and each mapper.

### Step 2: session fixes
- `checkSessionWithServer`: only `401`/`403` return `invalid`. Everything else returns `unreachable`.
- Expose the token to the client without every screen reading `SecureStore`.
- A create that returns `auth_required` pauses its row and does not sign the user out immediately. Revalidate the session first.

### Step 3: SQLite migration to version 2
- `ALTER TABLE entries ADD COLUMN server_id INTEGER` (nullable).
- `ALTER TABLE entries ADD COLUMN origin TEXT NOT NULL DEFAULT 'legacy'`.
- `ALTER TABLE entries ADD COLUMN sync_state TEXT NOT NULL DEFAULT 'legacy'`.
- New table `cycle_summary` (user id, total income, total expense, balance, debt, cycle start and end, fetched at). Store what the server returned, not recomputed values.
- New table `queued_writes` (op id = `entries.id`, operation, user id, payload, attempt count, `attempt_started_at`, baseline ids, state, server id).
- Unique index on `(user_id, direction, server_id)` where `server_id` is not null, so the same server row is never cached twice.
- Done when: an upgrade from version 1 keeps all existing rows readable, marked `legacy`.

### Step 4: reads (no writes yet)
- On dashboard focus, `GET /expenses` and `GET /income`. Upsert rows by server id, fill `cycle_summary` from `current_cycle` and `month_summary`.
- The dashboard and Money screen read balance and totals from `cycle_summary` for server-backed accounts, labelled with the time fetched.
- Offline: show the cache only, with a note that it is not refreshed.
- Legacy rows stay visible and are labelled phone-only. They are excluded from server totals.

### Step 5: income create (online-only)
- Remove the category field from the income form.
- Disable the submit button while a request is in flight. No automatic retry.
- Read `/income` to capture a baseline immediately before the POST. If that read fails, don't send.
- `201`: store the server row, refresh the summary. Refused: show the exact refused message. Unknown: show the unknown message and offer `Retry reconciliation` (matching name and amount, new ids only).
- A first income sets the cycle start day, so show that to the user the first time.

### Step 6: expense create
- **6a. Online-only version, same as step 5**, plus handling the overspend outcomes (a debt response, or a `403` with `cycles_remaining`). A create that may exceed the known balance is never queued.
- **6b. Durable queue, once 0002 is accepted:** one SQLite transaction writes the cache row and the queue row; baseline stored with the queue row; `attempt_started` committed before the POST; the state machine and exact messages from 0002, including the settle window and `not found`; `Retry reconciliation`, `Send again` and `Discard` actions; the sender runs only in the foreground with a session.

### Step 7: edit and delete
- Server-saved expenses: `PUT` / `DELETE` are online-only, require the ownership fix, and must be shown as saved only on a `200`.
- Legacy rows: local only, never labelled `Saved`, `Updated` or `Deleted from server`.

### Step 8: display grouping
- Group rows by label and category when drawing the list ("Bus fare ₦1,800, 2 entries", expandable). Never merge rows in SQLite or on the server.

## 3. Tests

Run each with a fresh account: first-income cycle day; expense before any income (`403`); lost response after a commit; crash between the marker and the POST; `400` with a lost response; `500` after a commit; two matching rows; app restart while `attempt started`; offline capture then reconnect; `401` mid-queue; profile check with a `500`; upgrade from schema version 1.

## 4. Decisions needed from you

1. Drop the date picker for server-backed entries, or keep it for legacy rows only? (finding 2)
2. Do legacy local rows ever get uploaded? Recommendation: no. Leave them phone-only (see 0002 section 5).
3. Which route owns the first income: a dedicated onboarding step, or the normal income form?
4. Money unit at the API boundary. Recommendation: send **naira as a decimal number** (`amountKobo / 100`) and convert lists back with `Math.round(Number(x) * 100)`. Lists return values formatted to two decimals (`"5000.00"`), so sending kobo would display ₦5,000 as `500000.00`. Keep `amount_kobo` as the local column, and put the conversion in one `money.ts` module.

