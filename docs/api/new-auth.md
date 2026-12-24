# Authentication API contract

**Base URL:** `https://site--new-budgetapp-backend--vl2lrdxwsxyp.code.run`

This document contains only results recorded from probes of the deployed service. Each entry states the request used and the response observed. Full dated entries are in `auth-baseline.md` under the IDs cited here. No behavior inferred from backend source code is included as an established contract.

Labels used below:
- **CONFIRMED** (date, entry ID): observed by a probe on the stated date. Most probes ran on 2026-12-08; the re-runs of P04 and P10 ran on 2026-12-09.
- ~~Struck text~~ **SUPERSEDED** (date, entry ID): a previous claim that a 2026-12-08 probe contradicts. Kept so a reader can tell what changed.
- **UNVERIFIED**: recorded by an earlier revision, not re-probed on 2026-12-08. Do not build against it.

## Observed behaviour as of 2026-12-08

- **Signup** accepts `email`, `username` and `password`. The name is carried by **`username`** (P02-username). Sending `name` instead, or no name field, is rejected with `400` and `{"message":"Username is required","field":"username"}` (P01, P03).
- **Signup returns** `message`, `user` (`userId`, `username`, `email`) and a top-level `token`. It does not return a creation time (P02-username).
- **Duplicate email** on signup returns `{"message":"User already exists"}` (P04).
- **Signin** returns `message`, `user` (`userId`, `username`, `email`, `created_at`) and a top-level `token` (P05).
- **Profile** returns `message` and `user` (`userId`, `username`, `email`, `created_at`) (P10).
- **Account identifier:** `userId`, a number. It was the same value in the signup, signin and profile responses of one account (27 in P02-username, P05, P10). The token carries it as claim `id`, with `email`, `iat` and `exp` (P05b).
- **Client identity decision:** every screen uses `SessionUser.userId`, normalized once in `src/session/identity.ts`. The app prefers a positive integer `userId` (then legacy `UserID`, `id`, `ID`, or `Id` shapes), and falls back to the token's `id` claim. If neither is available, it returns no account id and never renders the ledger with a synthetic key such as `"undefined"`.
- **Creation time:** `created_at`, ISO 8601 UTC, returned by signin and profile, not by signup.
- **Token lifetime:** 1 day (`exp` minus `iat` is 86,400 seconds) for both the signup and the signin token (P05b).
- **Client mismatch** (details in `auth-baseline.md`, D01 and D02): the mobile app sends the name as `name` and so receives the `Username is required` error on signup. After signin it keeps the service's user object (`userId`, `username`, `email`, `created_at`) but reads `id`/`ID`/`Id`/`UserID` for the account id and `FullName`/`Email` for the greeting, so it finds no id and shows no name or entries.

## Probe method

Service probes: Postman against the deployed service, 2026-12-08. JSON probes used `Content-Type: application/json`. The profile probe passed the token of the signed-in account through Postman's Authorization tab. Every signup probe used a fresh, never-registered email of the shape `probe-<run-id>-<n>@example.com` and a never-used `username`, so a reused value could not be mistaken for a field-validation failure. Passwords and tokens are not recorded; they appear as `<PASSWORD>` and `<TOKEN>`.

Device probes: physical phone (Xiaomi 23106RN0DA), Expo dev client, React Native DevTools (Expo Network and Components tabs). Where DevTools could not display a compressed response body, the entry says so.

The previous revision used Postman and `scripts/probe-password-boundary.sh`. ~~Method as described in the previous revision.~~ **SUPERSEDED** (2026-12-08) by this section.

### Superseded results

- ~~Signup name field is `name`; success is `201 Created` with `user.UserID`, `user.FullName`, `user.Email`.~~ **SUPERSEDED** (2026-12-08) by P01, P02-username, P03: the name field is `username`, and the user object uses `userId`, `username`, `email`. Status of the success response: `200`, as reported by the tester in P02-username.
- ~~Missing `name` on signup returns a generic `500`.~~ **SUPERSEDED** (2026-12-08) by P03: it returns `400` with `{"message":"Username is required","field":"username"}`.
- ~~Login and profile user objects use `UserID`, `FullName`, `Email`.~~ **SUPERSEDED** (2026-12-08) by P05, P10: they use `userId`, `username`, `email`, with `created_at`.
- ~~Token expiry is 7 days.~~ **SUPERSEDED** (2026-12-08) by P05b: 1 day (86,400 s).
- Earlier password-length boundary claims (15 characters accepted; 9 accepted and 10 rejected) were already withdrawn by the previous revision. They remain withdrawn; **no password-length rule is established** (see UNVERIFIED below).

## Token

| Question | Observed | Entry |
|---|---|---|
| Where is the token returned? | Top-level `token` field of the signup and signin responses | CONFIRMED 2026-12-08, P02-username, P05 |
| How does the API expect the token? | **UNVERIFIED.** The header name and scheme (`Authorization: Bearer <token>`) are carried over from the previous revision. Observed on 2026-12-09 (P10): `GET /auth/profile` returned `200` when the account's token was supplied through Postman's Authorization tab. The header line Postman sent was not captured, so this does not establish what arrived at the service | UNVERIFIED; related observation P10 |
| Claims | `id` (the `userId`), `email`, `iat`, `exp` | CONFIRMED 2026-12-08, P05b |
| Lifetime | 1 day: `exp` minus `iat` is 86,400 s (signup token and signin token) | CONFIRMED 2026-12-08, P05b; ~~7 days~~ SUPERSEDED |
| Accepted anywhere else (cookie, query)? | Not probed | UNVERIFIED |
| Server-side revocation on logout | Not probed | UNVERIFIED |
| Behavior of an expired token | Not probed | UNVERIFIED |

---

## POST `/auth/signup`

**Headers:** `Content-Type: application/json`. No authentication.

### CONFIRMED 2026-12-08: successful signup (P02-username)

**Request:** `{"email":"probe-<run-id>-<n>@example.com","username":"<never-used username>","password":"<PASSWORD>"}`

**Response:** `200` (reported by the tester; the Postman capture was not saved)

```json
{
  "message": "User added successfully",
  "user": { "userId": 27, "username": "<username>", "email": "<email>" },
  "token": "<TOKEN>"
}
```

The values shown for `userId` are from the probe account; the id and token vary per request.

### CONFIRMED 2026-12-08: `name` instead of `username` (P01)

**Request:** `{"email":"<fresh email>","name":"<never-used name>","password":"<PASSWORD>"}`
**Response:** `400 Bad Request`, `{"message":"Username is required","field":"username"}`

The mobile app sent this request shape on 2026-12-08 and received the same body (D01; body identified by response ETag).

### CONFIRMED 2026-12-08: no name field (P03)

**Request:** `{"email":"<fresh email>","password":"<PASSWORD>"}`
**Response:** `400 Bad Request`, `{"message":"Username is required","field":"username"}`

### CONFIRMED 2026-12-09: duplicate email (P04, re-run; first run 2026-12-08)

**Request:** the email of the account created in P02-username, with a new never-used `username`.
**Response:** `400 Bad Request`, `{"message":"User already exists"}` (response `Date` 2026-12-09 04:34:35 GMT)

### UNVERIFIED (carried over, not re-probed on 2026-12-08)

- Duplicate `username`. The previous revision recorded `500` with `{"message":"Internal server error"}` for a reused `name`. That probe used the old field name `name`, so it does not describe today's `username`. Not probed.
- Missing `email`, missing `password`, empty `email`, invalid email format. The previous revision recorded generic `500`s but already marked them as needing re-probe (those probes reused `"Probe User"`). Not probed.
- Password length rule. Not established by any probe.
- Other aliases for the name field. Only `name` (rejected, P01) and `username` (accepted, P02-username) were sent today. `fullName`, `full_name`, `FullName` and `displayName` were not sent.
- Format rules for `email`, `username` and `password`.

---

## POST `/auth/login`

**Headers:** `Content-Type: application/json`. No authentication.

### CONFIRMED 2026-12-08: successful signin (P05)

**Request:** `{"email":"<email of an existing account>","password":"<PASSWORD>"}`
**Response:** `200 OK`

```json
{
  "message": "Login successful",
  "user": { "userId": 27, "username": "<username>", "email": "<email>", "created_at": "2026-12-08T11:29:39.000Z" },
  "token": "<TOKEN>"
}
```

The same account's `userId` (27) matched signup and profile. The device's stored session for another existing account held `userId` 24, `username`, `email` and `created_at` (D02).

### CONFIRMED 2026-12-08: token claims (P05b)

Decoded locally from the signin token: claims `id` (27), `email`, `iat`, `exp`; `exp` minus `iat` is 86,400 s. The token is not recorded.

### UNVERIFIED (carried over, not re-probed on 2026-12-08)

- Wrong password: previously `401` with `{"message":"Invalid credentials"}`.
- Unknown email: not probed in any revision.
- Missing `password` or missing `email`: previously `500` with `{"message":"Internal server error"}`.

---

## GET `/auth/profile`

**Headers:** how the token is sent is **UNVERIFIED** (see the Token table; the carried-over form is `Authorization: Bearer <token>`). No body and no `Content-Type`.

### CONFIRMED 2026-12-09: valid token (P10, re-run; first run 2026-12-08)

**Response:** `200 OK` (response `Date` 2026-12-09 04:37:08 GMT)

```json
{
  "message": "Profile retrieved successfully",
  "user": { "userId": 27, "username": "<username>", "email": "<email>", "created_at": "2026-12-08T11:29:39.000Z" }
}
```

### UNVERIFIED (carried over, not re-probed on 2026-12-08)

- No token: previously `401`, `{"message":"Access denied. No token provided."}`.
- Malformed token (`Bearer not-a-jwt`): previously `403`, `{"message":"Access denied. Invalid token."}`.
- Profile when the token refers to a deleted user.

---

## POST `/auth/logout`

**UNVERIFIED. Not probed on 2026-12-08.** The previous revision recorded: valid token `200` with `{"status":"success","message":"Logout successful. Please delete the token from your client storage."}`; no token `401`; malformed token `403`. Whether logout revokes the token server-side was never probed. The mobile app's request list showed a `logout` call on 2026-12-08 but its response was not captured, so it is not evidence here.

---

## Unverified routes

`POST /auth/forgot-password` and `POST /auth/reset-password` have not been probed against the deployed service. Their current backend source-level shape is recorded below for implementation reference only; runtime behavior remains unverified.

### Source-level contract (not runtime verified)

- `POST /auth/forgot-password` accepts `{"email":"<email>"}` and responds with a generic success message. The controller currently does not call the password-reset email service; when a user exists it includes the reset token and a development reset URL in a `debug` response property. The mobile app must not display or otherwise use that debug token.
- `POST /auth/reset-password` accepts `{"token":"<reset token>","newPassword":"<password>"}`. The backend checks that the token is a password-reset token and has not expired (15-minute expiry), and requires at least 6 characters.
- These details were read from `new-budgetApp-backend/routes/auth.route.js`, `controllers/auth.controller.js`, and `services/auth.service.js`; they are not established deployed API behavior.

---

## Not established by these probes

- any password length rule, and any email or username format rule
- the reason behind any generic `500` recorded by the previous revision
- whether `username` must be unique (the old duplicate-name `500` used the old field `name`)
- signup name-field aliases other than `name` and `username`
- the full device response bodies: DevTools could not display them (Content-Encoding `br`); D01's body is identified by its ETag matching the Postman body
- the header name and scheme the service requires for the token (P10 shows only that a request built by Postman's Authorization tab was accepted)
- token claims beyond `id`, `email`, `iat`, `exp`; token behavior after expiry; server-side revocation
- the login response for an unregistered email; profile behavior for a deleted user