# Expenses probe record

**Purpose:** record what the deployed service does with an expense, as observed. Docs only; no application or service code was changed.

**Deployed service:** `https://site--new-budgetapp-backend--vl2lrdxwsxyp.code.run` (written `{{baseUrl}}` below)
**Date of all probes (UTC):** 2026-12-09, 11:13:53 to 11:59:27. Each entry's time is the response `Date` header.
**Method:** Postman, collection `new-budget-app`, folder `income > expense`. Status and `Date` were read from Postman's response pane for each request.
**Account used:** `probe-1796479617045-619596@example.com` (`userId` 26, created 2026-12-05T14:06:59Z). The tester's password and the tokens are not recorded here; they are written `<PASSWORD>` and `<TOKEN>`.
**Reference:** `income-expenses-contract.md` (v0.1, 2026-12-02) was used as a reference for what to probe. This record does not edit it. Where a result differs from it, the entry says "differs from the reference contract" and gives no reason.

**Capture notes (what this record does and does not show)**
- Response bodies for every probe were pasted by the tester and are reproduced below. E12 and E13 bodies are taken from screenshots and are cut off after `balance`.
- **Request bodies for S1 and E3 to E9 were not captured.** Those entries state what the response was. They do not establish which fields or values the request carried: the server does not echo the request, so `201` shows only that some payload was accepted. E12 and E13 show a body in a screenshot, but with the variable `{{release_date}}` unresolved.
- The `Authorization` request-header line sent was **not captured** for any probe. That a credential is required is established (E2 `401`, E3 `201`); the header name and scheme that carry it are not.
- Status pills and `Date` headers were supplied by the tester for all 16 requests.

## Open evidence gaps (built from the entries below, one row per request)

Every request needs its request line, its headers (above all `Authorization`) and its body as sent, taken from the Postman Console. Nothing below has the `Authorization` line captured; the second column lists what else is missing.

| Entry | Also missing |
|---|---|
| S0 login | request body as sent |
| S1 add income | request body as sent |
| E1, E4, E6, E14 (GET) | nothing beyond the `Authorization` line (no body) |
| E2a | header actually sent, and which token it carried (the response says the token had expired) |
| E2 | confirmation that no `Authorization` header was sent, and the body as sent |
| E3 | request body as sent |
| **E5 (the repeat)** | request body as sent. The repeat answer needs the E3 body and the E5 body side by side and identical; neither is captured |
| E7a, E7b | request body as sent |
| E8 | request body as sent, including the `release_date` value |
| E9 | header and body as sent |
| E12, E13 | resolved value of `{{release_date}}` in the body as sent |

Open date questions remain: the stored date field is not established, and past
`release_date` handling is not established; both require requests with literal
dates in the body, captured exactly as sent.

## Results at a glance

| ID | Request | Time (UTC) | Status |
|---|---|---|---|
| S0 | `POST /auth/login` (setup) | 11:13:53 | 200 |
| S1 | `POST /income/add` (setup) | 11:21:05 | 201 |
| E1 | `GET /expenses` (empty account) | 11:23:54 | 200 |
| E2a | `POST /expenses`, first attempt without a valid token | 11:26:16 | 401 |
| E3 | `POST /expenses`, valid | 11:27:21 | 201 |
| E4 | `GET /expenses` | 11:28:56 | 200 |
| E5 | `POST /expenses`, identical repeat of E3 | 11:29:40 | 201 |
| E6 | `GET /expenses` | 11:30:28 | 200 |
| E7a | `POST /expenses`, `amount` 0 | 11:31:31 | 400 |
| E7b | `POST /expenses`, no `expense_name` | 11:32:26 | 400 |
| E8 | `POST /expenses`, past `release_date` | 11:33:56 | 201 |
| E9 | `POST /expenses`, token `not-a-jwt` | 11:35:37 | 403 |
| E2 | `POST /expenses`, no Authorization (clean re-run) | 11:47:22 | 401 |
| E12 | `POST /expenses` with an extra `date` field | 11:50:20 | 201 |
| E13 | `POST /expenses` with an extra `entry_date` field | 11:51:30 | 201 |
| E14 | `GET /expenses` after all creates | 11:59:27 | 200 |

---

## Entries

### S0 Signin (setup)
Date/time (UTC): 2026-12-09 11:13:53
Request: `POST {{baseUrl}}/auth/login`, body `{"email":"probe-1796479617045-619596@example.com","password":"<PASSWORD>"}`
Response: `200`
Body: `{"message":"Login successful","user":{"userId":26,"username":"Probe 1796479617045-619596","email":"probe-1796479617045-619596@example.com","created_at":"2026-12-05T14:06:59.000Z"},"token":"<TOKEN>"}`
Observed: signin works for this account and returns a token.

### S1 Add income (setup, needed so the balance is above zero)
Date/time (UTC): 2026-12-09 11:21:05
Request: `POST {{baseUrl}}/income/add`, body `{"name":"Probe funding","amount":100000}`
Response: `201`
Body: `{"message":"Income added successfully","income":{"id":33,"UserID":26,"name":"Probe funding","amount":100000,"date":"2026-12-09 11:21:05","monthId":27},"cycle_info":{"cycle_start_date":"2026-12-09","cycle_end_date":"2027-01-08","is_next_cycle":false,"notice":null},"month_summary":{"total_income":100000,"total_expense":0,"balance":100000}}`
Observed: income `id` 33 created in month `monthId` 27; cycle 2026-12-09 to 2027-01-08.

### E1 Read the collection before any expense exists
Date/time (UTC): 2026-12-09 11:23:54
Request: `GET {{baseUrl}}/expenses`, no body
Response: `200`
Body: `{"message":"Expenses fetched successfully","count":0,"current_cycle":{"cycle_start_date":"2026-12-09","cycle_end_date":"2027-01-08","total_expense":"0.00","balance":"100000.00"},"expenses":[]}`
Observed: the `/expenses` collection exists and answers `200` for an authenticated request. An empty list is `"expenses": []`. `total_expense` and `balance` in `current_cycle` are strings.

### E2a First unauthenticated attempt (not a clean probe)
Date/time (UTC): 2026-12-09 11:26:16
Request: `POST {{baseUrl}}/expenses` with a valid expense body. The tester intended no token; the header actually sent was not captured.
Response: `401`
Body: `{"message":"Access denied. Token expired."}`
Observed: the service refused with `401` and a message that says the token expired.
Inferred: a token reached the service on this request, and it was not the S0 token (S0's token was issued 13 minutes earlier with a 1-day lifetime). Which token was sent was not captured. Treat this as an observed refusal for an expired token, not as the unauthenticated probe. The clean unauthenticated probe is E2.

### E2 Create without any Authorization header (clean re-run)
Date/time (UTC): 2026-12-09 11:47:22
Request: `POST {{baseUrl}}/expenses`, Authorization tab set to No Auth, valid expense body
Response: `401`
Body: `{"message":"Access denied. No token provided."}`
Observed: creating an expense without a token is refused with `401`. Authentication is required for this route, established by the request.
A user could be told: you are not signed in; sign in and try again.

### E3 Create an expense
Date/time (UTC): 2026-12-09 11:27:21
Request: `POST {{baseUrl}}/expenses`, authenticated. Request body and `Authorization` line: **not captured**. (The probe plan was `{"expense_name":"Probe rent","amount":5000,"category":"Housing","release_date":"{{release_date}}"}`; that is a plan, not evidence of what was sent.)
Response: `201`
Body: `{"message":"Expense created successfully","expense":{"id":13,"userId":26,"monthId":27,"expense_name":"Probe rent","amount":5000,"category":"Housing"},"month_summary":{"total_income":100000,"total_expense":5000,"balance":75000,"debt_cost":0}}`
Observed: the service returned `201` and an expense with `id` 13, `expense_name` "Probe rent", `amount` 5000, `category` "Housing". Which fields the request carried is not established. The create response contains no date field and no `release_date`, `is_released` or `release_info`. `amount` is a number here.

### E4 Read it back
Date/time (UTC): 2026-12-09 11:28:56
Request: `GET {{baseUrl}}/expenses`
Response: `200`
Body: `{"message":"Expenses fetched successfully","count":1,"current_cycle":{"cycle_start_date":"2026-12-09","cycle_end_date":"2027-01-08","total_expense":"5000.00","balance":"75000.00"},"expenses":[{"id":13,"userId":26,"monthId":27,"expense_name":"Probe rent","amount":"5000.00","category":"Housing","created_at":"2026-12-09T11:27:21.000Z"}]}`
Observed: the expense comes back with the same `expense_name`, `category` and `amount` (5000 as `"5000.00"`, a string). `expenses` is a flat array. The row has no date field other than `created_at`, which equals E3's response `Date` (11:27:21).

### E5 Repeat the same submission
Date/time (UTC): 2026-12-09 11:29:40
Request: `POST {{baseUrl}}/expenses`, the same saved Postman request as E3 sent again; body not captured
Response: `201`
Body: `{"message":"Expense created successfully","expense":{"id":14,"userId":26,"monthId":27,"expense_name":"Probe rent","amount":5000,"category":"Housing"},"month_summary":{"total_income":100000,"total_expense":10000,"balance":70000,"debt_cost":0}}`
Observed: re-sending the same saved request returned `201` and a second record (`id` 14) with the same name, amount and category. There is no duplicate refusal. That the two request bodies were identical is not captured.

### E6 Read after the repeat
Date/time (UTC): 2026-12-09 11:30:28
Request: `GET {{baseUrl}}/expenses`
Response: `200`
Body: `count` 2; `current_cycle.total_expense` `"10000.00"`, `balance` `"70000.00"`; `expenses`: `[{"id":14,...,"created_at":"2026-12-09T11:29:40.000Z"},{"id":13,...,"created_at":"2026-12-09T11:27:21.000Z"}]` (both rows `Probe rent`, `"5000.00"`, `Housing`)
Observed: both entries are listed. The newer one (`id` 14) comes first. `id` and `created_at` both increase together, so this does not show whether the order is by `id` or by `created_at`.

### E7a Refusal: amount 0
Date/time (UTC): 2026-12-09 11:31:31
Request: `POST {{baseUrl}}/expenses`, authenticated. Body **not captured** (planned: `{"expense_name":"Probe zero","amount":0,"category":"Housing","release_date":"{{release_date}}"}`)
Response: `400`
Body: `{"message":"Amount must be greater than 0"}`
A user could be told: the amount must be greater than zero.

### E7b Refusal: no expense_name
Date/time (UTC): 2026-12-09 11:32:26
Request: `POST {{baseUrl}}/expenses`, authenticated. Body **not captured** (planned: `{"amount":5000,"category":"Housing","release_date":"{{release_date}}"}`)
Response: `400`
Body: `{"message":"expense_name and amount are required"}`
A user could be told: a name and an amount are required.

### E8 Past release_date
Date/time (UTC): 2026-12-09 11:33:56
Request: `POST {{baseUrl}}/expenses`, authenticated. Body **not captured** (planned: `{"expense_name":"Probe past","amount":5000,"category":"Housing","release_date":"{{past_date}}"}`, `past_date` 8 days before the probe date)
Response: `201`
Body: `{"message":"Expense created successfully","expense":{"id":15,"userId":26,"monthId":27,"expense_name":"Probe past","amount":5000,"category":"Housing"},"month_summary":{"total_income":100000,"total_expense":15000,"balance":65000,"debt_cost":0}}`
Observed: the service returned `201` and created `id` 15. No date is returned. Whether the request carried a past `release_date` is **not established**, because the body was not captured, so this entry does not show how a past date is handled.

### E9 Refusal: malformed token
Date/time (UTC): 2026-12-09 11:35:37
Request: `POST {{baseUrl}}/expenses`. Header line and body **not captured** (planned: `Authorization: Bearer not-a-jwt`, valid body)
Response: `403`
Body: `{"message":"Access denied. Invalid token."}`
A user could be told: your session is not valid; sign in again. Note the status is `403` here, not `401`.

### E12 Extra field `date`
Date/time (UTC): 2026-12-09 11:50:20
Request: `POST {{baseUrl}}/expenses`, authenticated, body `{"expense_name":"Probe rent","amount":5000,"category":"Housing","date":"{{release_date}}"}` (from screenshot). The tester states the variable resolved to today's date; the resolved value was not captured.
Response: `201 Created`
Body: `{"message":"Expense created successfully","expense":{"id":16,"userId":26,"monthId":27,"expense_name":"Probe rent","amount":5000,"category":"Housing"},"month_summary":{"total_income":100000,"total_expense":20000,"balance":60000,...}}` (cut off in the screenshot)
Observed: the screenshot's body has `date` set to the unresolved variable `{{release_date}}`. The service returned `201` (`id` 16) and no date. The resolved value sent was not captured, so whether a usable date was sent is not established. The row in E14 has no date field.

### E13 Extra field `entry_date`
Date/time (UTC): 2026-12-09 11:51:30
Request: `POST {{baseUrl}}/expenses`, authenticated, body `{"expense_name":"Probe rent","amount":5000,"category":"Housing","entry_date":"{{release_date}}"}` (from screenshot; same variable note as E12)
Response: `201 Created`
Body: `{"message":"Expense created successfully","expense":{"id":17,"userId":26,"monthId":27,"expense_name":"Probe rent","amount":5000,"category":"Housing"},"month_summary":{"total_income":100000,"total_expense":25000,"balance":55000,...}}` (cut off in the screenshot)
Observed: the screenshot's body has `entry_date` set to the unresolved variable `{{release_date}}`. The service returned `201` (`id` 17) and no date. The resolved value sent was not captured, so whether a usable date was sent is not established. The row in E14 has no date field.

### E14 Read after all creates
Date/time (UTC): 2026-12-09 11:59:27
Request: `GET {{baseUrl}}/expenses`
Response: `200`
Body: `count` 5; `current_cycle`: `total_expense` `"25000.00"`, `balance` `"55000.00"`; `expenses`: ids 17, 16, 15, 14, 13 in that order, each with `id`, `userId` 26, `monthId` 27, `expense_name`, `amount` `"5000.00"`, `category` `"Housing"`, `created_at`. `created_at` values: 17 `11:51:30Z`, 16 `11:50:20Z`, 15 `11:33:56Z`, 14 `11:29:40Z`, 13 `11:27:21Z`.
Observed: every row has the keys above and nothing else. Neither `date` (id 16) nor `entry_date` (id 17) appears on its row. For each of the five created rows, `created_at` equals the `Date` of its create response to the second. Whether the service stored the extra `date`/`entry_date` values anywhere cannot be told from these responses.

---

## Answers by acceptance criterion

**1. Create, and whether authentication is required.**
- Observed: an authenticated `POST /expenses` with `expense_name`, `amount` and `category` returns `201` and the expense with an `id` (E3). The same request with no Authorization header returns `401` `Access denied. No token provided.` (E2).
- Observed: create requests (E3, E8, E12, E13) returned `201`, and no date is returned or listed for any of them.
- Not established: whether any of those requests carried a usable date. E3 and E8 bodies were not captured, and E12/E13 show an unresolved variable in the screenshot. A date was therefore not shown to be accepted or ignored.
- Not established: which date field, if any, is stored; the `Authorization` header name and scheme (E2 and E3 show a credential is required, not how it is sent).

**2. Reading back, identification, ordering.**
- Observed: the collection returns the expense with the same `expense_name`, `category` and `amount` (E4, E14). An expense is identified by integer `id` (with `userId` and `monthId`). The list is newest first. `id` and `created_at` agree on the order, so the sort key is not separated.
- Observed: `amount` is a number in the create response and a string (`"5000.00"`) in the list.

**3. Repeating the same submission.**
- Observed: re-sending the same saved request returned `201` and created a second record with a new `id` (E5, E6). There is no duplicate refusal.
- Not established: that the two submissions were identical. The E3 and E5 request bodies were not captured, so the repeat answer is provisional until both are shown side by side.

**4. Refusals.**
- Observed: `401` no token (E2); `401` token expired (E2a); `403` invalid token (E9); `400` amount 0 (E7a); `400` missing name (E7b). Each has its body and the user-facing line above.

**5. Dates, service, observed versus inferred, test data.**
- All results are dated 2026-12-09 and name the deployed service above. Inferences are marked "Inferred".
- Inferred, not probed: `month_summary.balance` is 20000 lower than income minus expenses at every step (E3: 100000 − 5000 = 95000, balance 75000; the same gap at E5, E8, E12, E13). That is consistent with a savings deduction (20% of the income), but savings were not probed.
- Stop rule: not triggered. An expense was accepted and returned.

## Differences from the reference contract

These results differ from `income-expenses-contract.md` v0.1:
- The create response has no `release_date` or `is_released` (reference: `CreatedExpense` includes both) and no `release_info`.
- `GET /expenses` returns `expenses` as a flat array (reference: an object with `unreleased` and `released` arrays). List rows have no `release_date` or `is_released`.
- Not comparable: past `release_date` handling. E8 returned `201`, but its request body was not captured, so it does not show how a past date is treated.

These matched the reference: `400` `Amount must be greater than 0`; `400` `expense_name and amount are required`; no duplicate protection on a repeated create; `amount` a string in list rows and a number in the create echo; `current_cycle` money values returned as strings; newest-first list; `month_summary` on create with `debt_cost`.

Not probed (still as in the reference, not observed here): update, delete, overspending and debt, locked cycles, other-account ownership, strings and over-length values.

## Test data left on the service (as of 2026-12-09 11:59 UTC; nothing has been deleted)

- Account `probe-1796479617045-619596@example.com`, `userId` 26.
- Month `monthId` 27, cycle 2026-12-09 to 2027-01-08.
- Income `id` 33 ("Probe funding", 100000).
- Expenses `id` 13, 14, 16, 17 ("Probe rent", 5000 each) and `id` 15 ("Probe past", 5000).