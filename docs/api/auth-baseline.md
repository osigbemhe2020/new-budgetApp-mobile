# Auth baseline record

**Purpose:** record how the app fails today and what the deployed service accepts and returns. Docs only. No app or service code is changed by this ticket.

**Service base URL:** `https://site--new-budgetapp-backend--vl2lrdxwsxyp.code.run`
**Record started (UTC):** 2026-12-08
**Build / device:** app version or commit `____`, device model `____`, OS `____`

**Secrets rule:** no password and no token appears in this file. Write `<PASSWORD>` and `<TOKEN>`. Before saving, run `grep -iE "password|token|bearer|eyJ" auth-baseline.md` and read every hit.

**Entry template**

```
### [ID] Title
Date/time (UTC):
Method: device | curl
Request: METHOD URL, headers (redacted), body (redacted)
Response: status, body (redacted)
Observation:
Status: confirmed | unverified
```

---

## Part 1: Device reproductions (manual, real device, deployed service)

Route the phone through a proxy (Charles, mitmproxy or Proxyman) or turn on the app's network debug logging. The request and response must come from the capture, not from memory.

### D01 Signup with a fresh email fails (AC 1)

Date/time (UTC): `____`
Method: device
Steps: fresh install or cleared app data; sign up with a never-used email (for example `qa+1208a@yourdomain.com`), a never-used name, and a password.
Request sent by the app: `POST ____`
Headers: `____` (token redacted)
Body: `{ "email": "____", "<field that carries the name>": "____", "password": "<PASSWORD>" }`
Response received: status `____`, body `____`
What the user sees on screen: `____`
Observation: `____` (note only; do not diagnose yet)
Status: confirmed | unverified

### D02 Returning user loses the entries section (AC 2)

Date/time (UTC): `____`
Method: device
Steps: sign in as an existing account, open the screen where entries should appear.
Signin request / response (status, token redacted): `____`
**Identity value the app held at that moment:** kind `____` (email / username / numeric id / UUID / token subject), form `____`, example `____`.
Where it was read from: debug log | storage inspection | breakpoint
Entries screen request: `GET ____` (does the identity value appear in the path or query? `____`)
Entries screen response: status `____`, body `____`
What the user sees on screen: `____`
Observation: `____`
Status: confirmed | unverified

---

## Part 2: Service probes (Postman)



| ID | Probe | Answers |
|---|---|---|
| P01 | Signup with field `name` (old contract shape) | AC 3 successful signup; AC 4 does `name` still work |
| P02-* | Signup with `fullName`, `full_name`, `FullName`, `username`, `displayName` | AC 4 which field carries the name (the log says whether the name was echoed back and at which key) |
| P03 | Signup with no name field | AC 4 is a name required |
| P04 | Duplicate signup: same email, new name | AC 3 duplicate signup |
| P05 / P05b | Signin; token claims decoded locally | AC 4 signin return; which value identifies the account; expiry |
| P06 / P07 | Signin with wrong password / unknown fresh email | AC 4 signin errors |
| P08 / P09 | Signin with password or email omitted | AC 4 signin errors |
| P10 | Profile, valid token | AC 3 profile with account id and creation time |
| P11 / P12 | Profile, no token / malformed token | AC 4 profile errors |
| P13-P16 | Signup with email omitted, password omitted, empty email, invalid email format | AC 5 negative probes (fresh email, fresh name each) |
| P17a / P17b | Two fresh emails, same new name | AC 4 is the name unique |

**Which value identifies the account?** After the run, compare these and write the answer in one line:

| Source | Id key and value | Matches the value the app held in D02? |
|---|---|---|
| Signup (P01 or the accepted P02 variant) | `____` | `____` |
| Signin (P05) | `____` | `____` |
| Token claims (P05b) | `____` | `____` |
| Profile (P10) | `____` | `____` |

Probe entries go here:

`<paste P01 ... P17b>`

---

## Part 3: Contract triage for `auth.md`

Apply these marks to the former `auth.md`. Keep the old text and strike it; do not delete. Format: `~~old claim~~ SUPERSEDED (2026-12-08) by [entry ID]`. Fill the last column from the probe results.

| Old contract claim | Tested by | Mark after the run |
|---|---|---|
| Signup body is `email`, `name`, `password`; success is `201` with `user.UserID`, `user.FullName`, `user.Email`, `token` | P01, P02-* | `____` |
| Duplicate email: `400`, `{"message":"User already exists"}` | P04 | `____` |
| Duplicate name causes `500` on signup | P17a/b | `____` |
| Missing / empty / invalid email, missing password on signup: `500` (old probes reused `"Probe User"`, already marked needs re-probe) | P13-P16 | `____` |
| Missing name on signup: `500` | P03 | `____` |
| Login success: `200` with `user` (`UserID`, `FullName`, `Email`, `created_at`) and `token` | P05 | `____` |
| Login wrong password: `401`, `Invalid credentials` | P06 | `____` |
| Login unknown email: not probed | P07 | `____` |
| Login missing password / email: `500` | P08, P09 | `____` |
| Profile valid token: `200`, user with `created_at` | P10 | `____` |
| Profile no token `401`; malformed token `403` | P11, P12 | `____` |
| Token returned top-level as `token`; sent as `Authorization: Bearer <jwt>` | P05, P10 | `____` |
| Token expiry 7 days | P05b | `____` |
| Password length: not established | not probed | **UNVERIFIED** |
| Logout (`200`, `401`, `403`, revocation) | not probed | **UNVERIFIED** |
| `forgot-password`, `reset-password` | not probed | **UNVERIFIED** |
| Expired token behaviour; deleted-user profile; JWT claims other than `iat`/`exp` | not probed | **UNVERIFIED** |
| "Probe method: Postman" paragraph | replaced by this record | **SUPERSEDED** by Part 2 method |

Then add this section at the top of `auth.md`:

```
## Observed behaviour as of 2026-12-08
- Signup accepts: ____ (name carried by field `____`)
- Signup returns: ____
- Signin returns: ____
- Profile returns: ____ (account id `____`, creation time `____`)
- Account identifier: `____` (same value across signup, signin, profile: yes/no)
- Source entries: P__ ... P__ in auth-baseline.md
```

---

## Part 4: Summary (write last)

- How the app fails today: `____`
- What the service accepts and returns: `____`
- The mismatch between the two: `____`

## Final check

- [ ] D01 names the request sent and the response received
- [ ] D02 states the identity value the app held
- [ ] Successful signup, duplicate signup, profile response each have date, method, request, status
- [ ] Name field, signin output, profile output and account identifier established
- [ ] Every negative probe used a fresh email and a never-used name
- [ ] Secrets grep is clean
- [ ] Stale contract entries marked SUPERSEDED; unprobed entries marked UNVERIFIED
- [ ] No code changed