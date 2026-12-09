# Auth baseline record

**Purpose:** evidence for `new-auth.md`. Each entry below states what was sent, what came back, when, and how it was captured. Docs only; no application or service code was changed.

**Service base URL:** `https://site--new-budgetapp-backend--vl2lrdxwsxyp.code.run`
**Dates (UTC):** 2026-12-08 for all entries except the re-runs of P04 and P10, which are 2026-12-09
**Device:** Xiaomi 23106RN0DA (Android, physical phone), Expo dev client served by `npx expo start --dev-client`. App commit: not recorded.
**Secrets:** no password and no token appears in this file. They are written `<PASSWORD>` and `<TOKEN>`. Probe emails use `example.com`; the tester's own email is written `<EMAIL>`.

**Methods**
- *Postman*: requests sent from Postman against the deployed service. The Postman Console line (timestamp, resolved request) was not saved for every probe; each entry says what its time is based on.
- *Device*: React Native DevTools, Expo Network tab (URL, status, headers, payload) and Components tab (stored session), plus read-only inspection of the app source with `grep` and `sed`. DevTools could not display response bodies for this service: they are Brotli-compressed (`Content-Encoding: br`) and the Response tab showed unreadable bytes.

## Probes run

| ID | Probe |
|---|---|
| P01 | Signup, name sent as `name` (the old contract shape) |
| P02-username | Signup, name sent as `username` (successful signup) |
| P03 | Signup, no name field |
| P04 | Duplicate signup (same email, new username) |
| P05, P05b | Signin; token claims decoded locally |
| P10 | Profile with the signin token |
| D01 | Device: signup with a fresh email |
| D02 | Device: signin as a returning user |

**Not run on 2026-12-08** (their contract entries stay UNVERIFIED): signup with other name keys (`fullName`, `full_name`, `FullName`, `displayName`); signin with wrong password, unknown email, missing password, missing email; profile with no token and with a malformed token; signup with email omitted, password omitted, empty email, invalid email; two signups sharing one username; logout; password length; forgot/reset password; expired token.

---

## Service probes (Postman)

### P01 Signup, field `name`
Date/time (UTC): 2026-12-08, time not captured (run before P02-username)
Method: Postman
Request: `POST /auth/signup`, header `Content-Type: application/json`
Body: `{"email":"<fresh probe email>","name":"<never-used name>","password":"<PASSWORD>"}`
Response: `400 Bad Request`
Body: `{"message":"Username is required","field":"username"}`
Observation: with the name sent as `name`, signup is rejected and the service names `username` as the missing field.
Status: confirmed

### P02-username Signup, field `username` (successful signup)
Date/time (UTC): 2026-12-08 11:29:39. Taken from the token's `iat` (1796729379) and from `user.created_at` of the same account in P05.
Method: Postman
Request: `POST /auth/signup`, header `Content-Type: application/json`
Body: `{"email":"probe-1796729372654-471796@example.com","username":"Probe 1796729372654-471796","password":"<PASSWORD>"}`
Response: `200` (reported by the tester; the Console line was not saved)
Body:
```json
{
  "message": "User added successfully",
  "user": {
    "userId": 27,
    "username": "Probe 1796729372654-471796",
    "email": "probe-1796729372654-471796@example.com"
  },
  "token": "<TOKEN>"
}
```
Observation: signup accepts `username`. The username is echoed at `user.username`. The account id is `user.userId` (27). No creation time is returned. The token is top-level `token`.
Status: confirmed

### P03 Signup, no name field
Date/time (UTC): 2026-12-08, time not captured
Method: Postman
Request: `POST /auth/signup`, header `Content-Type: application/json`
Body: email and password only, no `username` and no `name` (as specified by the probe; the Console line was not saved): `{"email":"<fresh probe email>","password":"<PASSWORD>"}`
Response: `400 Bad Request`
Body: `{"message":"Username is required","field":"username"}`
Observation: a name is required, and the missing field is reported as `username`.
Status: confirmed

### P04 Duplicate signup (same email, new username)
Date/time (UTC): 2026-12-09 04:34:35 (response `Date` header, Postman Headers tab). This is a re-run: the first run on 2026-12-08 captured the body but not the status.
Method: Postman (status, body and headers read from the response pane)
Request: `POST {{baseUrl}}/auth/signup`, header `Content-Type: application/json` (`baseUrl` is the service base URL above)
Body: `{"email":"probe-1796729372654-471796@example.com","username":"{{username}}","password":"<PASSWORD>"}`. The email is the account created in P02-username; `{{username}}` is a Postman variable set to a new value on each send by the collection pre-request script (resolved value not captured).
Response: `400 Bad Request`
Body: `{"message":"User already exists"}`
Observation: re-using the email of an existing account is rejected with `400` and this body. The username was new, so the rejection is not caused by username reuse.
Status: confirmed

### P05 Signin, correct credentials
Date/time (UTC): 2026-12-08 11:56:15. Taken from the token's `iat` (1796730975).
Method: Postman
Request: `POST /auth/login`, header `Content-Type: application/json`
Body: `{"email":"probe-1796729372654-471796@example.com","password":"<PASSWORD>"}`
Response: `200 OK`
Body:
```json
{
  "message": "Login successful",
  "user": {
    "userId": 27,
    "username": "Probe 1796729372654-471796",
    "email": "probe-1796729372654-471796@example.com",
    "created_at": "2026-12-08T11:29:39.000Z"
  },
  "token": "<TOKEN>"
}
```
Observation: signin returns `user.userId` (27, the same as signup), `username`, `email`, `created_at`, and a top-level `token`.
Status: confirmed

### P05b Token claims (decoded locally; token not recorded)
Date/time (UTC): 2026-12-08, decoded from the P02-username token (iat 11:29:39) and the P05 token (iat 11:56:15)
Method: base64 decode of the token payload by the assistant from the pasted tokens
Claims in both tokens: `id` (27), `email`, `iat`, `exp`. No `username` claim.
Lifetime: `exp` minus `iat` is 86,400 seconds (1 day) for both the signup token and the signin token. The signup token expires 2026-12-09 11:29:39 UTC and the signin token 2026-12-09 11:56:15 UTC.
Status: confirmed (the decoded claims; the signature was not checked)

### P10 Profile, valid token
Date/time (UTC): 2026-12-09 04:37:08 (response `Date` header, Postman Headers tab). This is a re-run: the first run on 2026-12-08 captured the body but not the status.
Method: Postman
Request: `GET {{baseUrl}}/auth/profile`, no body. The token of the account from P02-username was supplied through Postman's Authorization tab (the header line Postman sent was not captured, so this entry does not establish the header name or scheme that arrived at the service).
Response: `200 OK`
Body:
```json
{
  "message": "Profile retrieved successfully",
  "user": {
    "userId": 27,
    "username": "Probe 1796729372654-471796",
    "email": "probe-1796729372654-471796@example.com",
    "created_at": "2026-12-08T11:29:39.000Z"
  }
}
```
Observation: profile returns `user.userId`, `username`, `email` and `created_at`. `userId` (27) and `created_at` match the signin response in P05.
Status: confirmed

**Which value identifies the account (service side):** `userId`, a number.

| Source | Key and value |
|---|---|
| Signup (P02-username) | `user.userId` = 27 |
| Signin (P05) | `user.userId` = 27 |
| Profile (P10) | `user.userId` = 27 |
| Token claims (P05b) | `id` = 27 |

---

## Device reproductions

### D01 Signup with a fresh email fails
Date/time (UTC): 2026-12-08 12:31:14 and 12:54:03 (response `Date` headers of two attempts; both responses carry the same ETag)
Method: device (physical phone, Expo dev client via Metro), React Native DevTools, Expo Network tab. Payload tab for the request; Headers tab for status, `Date` and ETag.
Request: `POST https://site--new-budgetapp-backend--vl2lrdxwsxyp.code.run/auth/signup`
Body (Payload tab): `{"email":"<EMAIL>","name":"<NAME>","password":"<PASSWORD>"}`. The app sends the name as `name`; there is no `username` key.
Response: `400 Bad Request` (Headers tab, General section, attempt at 12:54:03)
Body: not displayed by DevTools (`Content-Encoding: br`). Identified by the response ETag `W/"35-I39MFKzffjs/G31RuJDsxJwHRqk"`: Express builds it from the byte length (0x35 = 53) and a SHA-1 prefix of the body, and the value computed for `{"message":"Username is required","field":"username"}` (the P01 body) is the same. The app also displayed that message (below).
Email never used before: yes (reported by the tester)
What the screen showed: the "Create account" form stayed on screen with the red text "Username is required". The form has a field labelled "Full Name" and no field labelled "Username".
Observation: the app sends the name as `name`; the service rejects it as missing `username`; the app shows a message about a field the user cannot see.
Status: confirmed for the request, the status and the on-screen message; the response body is identified by ETag, not read on the device.

### D02 Signin as a returning user, entries section missing
Date/time (UTC): 2026-12-08 12:46:59 and 19:11:06 (response `Date` headers of two signins)
Method: device (physical phone, Expo dev client via Metro), React Native DevTools: Expo Network tab (request, status, headers) and Components tab (stored session); source files read with `grep`/`sed`, not changed.
Request: `POST https://site--new-budgetapp-backend--vl2lrdxwsxyp.code.run/auth/login`
Body (Payload tab): `{"email":"reactnative@test.com","password":"<PASSWORD>"}`
Response: `200 OK`. Body not displayed by DevTools (`Content-Encoding: br`).
Entries screen request: none. The Network list after signin held one request (`login`) in both sessions. Entries are read from local SQLite (`src/entries/db.ts`: database `budget.db`, table `entries`, column `user_id`), not over HTTP.
What the screen showed: "Welcome back" with no name and no email line under it, a Log Out button, and no entries section (phone screenshot, 14:27 local time, a separate session).
**Identity value the app held** (Components tab, `SessionProvider` state of the 19:11:06 session, `expiresAt` 1796843466000 = 2026-12-09 19:11:06 UTC): `user.userId` = 24 (number), `user.username` = "Phone Test", `user.email` = "reactnative@test.com", `user.created_at` = "2026-11-12T08:46:42.000Z". No `id`, `ID`, `Id`, `UserID`, `FullName` or `Email` key is present.
What the app reads (source, read-only):
- `src/app/(app)/dashboard.tsx:16-17`: the account id is `user?.id ?? user?.ID ?? user?.Id ?? user?.UserID`, converted with `String(...)` or `null` if none exists.
- `src/app/(app)/dashboard.tsx:51`: `{userId ? <EntriesDashboard userId={userId} /> : null}`.
- `src/app/(app)/dashboard.tsx`, header: the greeting shows `user?.FullName` and `user?.Email`.
- `src/app/(auth)/login.tsx`: `signIn(token, payload?.user ?? null)`; `src/session/SessionProvider.tsx:249` saves `{token, user, expiresAt}` to SecureStore.
Observation: the app stores the service's current user object but reads the old key names. The id lookup finds none of its four keys, so `userId` is `null` and the entries section is not rendered; the greeting reads two absent keys and shows nothing.
Status: confirmed

---

## Summary

- **How the app fails today:** signup sends `name` and receives `400 "Username is required"` (D01). After signin the app stores `userId`, `username`, `email` and `created_at` but reads `id`/`ID`/`Id`/`UserID` and `FullName`/`Email`, so it finds no account id, shows no name, and does not render the entries section (D02).
- **What the service accepts and returns:** signup takes `username` (P01, P02-username, P03); signup, signin and profile return the account id as `userId` (P02-username, P05, P10); signin and profile return `created_at` (P05, P10); tokens last 1 day (P05b).
- **The mismatch:** the app still uses the pre-change key names. No code was changed.