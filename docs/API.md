# API

Mousehole provides an API for programmatic access to its functionality.

## Authentication

Protected endpoints accept a Bearer token. Set the `MOUSEHOLE_AUTH_TOKEN`
environment variable (or its [`_FILE` variant](/README.md#docker-secrets)) and
pass it in the `Authorization` header:

```
Authorization: Bearer <token>
```

Example with curl:

```sh
curl -H "Authorization: Bearer mytoken" http://localhost:5010/state
```

A protected route rejects a missing or invalid user credential with `401` and a
`WWW-Authenticate` header (see [Errors](#errors)).

If `MOUSEHOLE_PROXY_SECRET` is set, every request also needs the
`Mousehole-Proxy-Secret` header. The reverse proxy adds it after it authorizes
the user. See
[Reverse Proxy Secret](/docs/security-guide.md#reverse-proxy-secret).

## State shape

`GET /state`, `PUT /cookie`, and `POST /updates` all return the same public
state object. It never contains your cookie.

Mousehole records each exchange with MAM as a **contact**; when a cookie is set,
the contact performs an IP **update** (the `ipUpdate` field below).

```jsonc
{
  "hasCookie": true, // is a MAM cookie configured?
  // When the next automatic contact is scheduled (RFC 9557). Omitted until the
  // scheduler has armed the first interval, e.g. before the initial contact
  // completes (and after shutdown).
  "nextContactAt": "2025-06-21T14:27:28.113-05:00[America/Chicago]",
  // The most recent contact with MAM. Absent until the first check runs.
  "lastMamContact": {
    "at": "2025-06-21T14:22:28.111-05:00[America/Chicago]",
    "reached": true, // we got an HTTP response from MAM
    "ip": "123.123.123.123",
    "asn": 12345,
    "as": "MegaCorp",
    // Present only when a cookie drove an update (the dynamicSeedbox call).
    "ipUpdate": { "success": true, "msg": "No change", "httpStatus": 200 },
  },
  "history": [
    // contains up to five distinct IP/ASN observations, oldest first
    {
      "at": "2025-06-20T09:10:00-05:00[America/Chicago]",
      "ip": "120.120.120.120",
      "asn": 6789,
      "as": "OldAS",
    },
    {
      "at": "2025-06-21T14:22:28-05:00[America/Chicago]",
      "ip": "123.123.123.123",
      "asn": 12345,
      "as": "MegaCorp",
    },
  ],
}
```

`lastMamContact` is a tagged union on `reached`:

- **Reached, with a cookie** - has `ip`/`asn`/`as` and an `ipUpdate`
  (`httpStatus` is `200` ok, `429` throttled, `403` rejected; `msg` is MAM's
  text, for display only).
- **Reached, no cookie yet** (setup lookup) - has `ip`/`asn`/`as`, no
  `ipUpdate`.
- **Unreachable** (transport failure) - no host fields:
  ```json
  {
    "at": "…",
    "reached": false,
    "error": {
      "type": "timeout-error",
      "message": "Request to … timed out after 10s. Is the network up?"
    }
  }
  ```

## Errors

HTTP boundary rejections, invalid requests, and server-side disk faults return a
non-2xx status with this envelope:

```jsonc
{
  "type": "json-parse-error", // stable, machine-readable tag
  "message": "...", // human-readable, written to be actionable
  // Only on a schema-error: the field-level validation problems.
  "issues": [{ "path": "value", "message": "..." }],
  // Present when this error wraps a lower-level one.
  "cause": { "type": "...", "message": "..." },
}
```

| `type`                    | Status | When                                                            |
| ------------------------- | ------ | --------------------------------------------------------------- |
| `host-not-allowed`        | 403    | `Host` header missing or not in `MOUSEHOLE_ALLOWED_HOSTS`       |
| `proxy-secret-required`   | 403    | proxy secret header missing or invalid                          |
| `authentication-required` | 401    | missing or invalid token/session                                |
| `auth-not-configured`     | 500    | no user auth, proxy secret, or explicit opt-out is set          |
| `origin-not-allowed`      | 403    | disallowed cross-origin browser request (waived for token auth) |
| `unsupported-media-type`  | 415    | request body without `Content-Type: application/json`           |
| `payload-too-large`       | 413    | request body over 8 KiB                                         |
| `schema-error`            | 400    | request body fails schema validation (carries `issues`)         |
| `json-parse-error`        | 400    | request body given by client is invalid JSON                    |
| `json-parse-error`        | 500    | MAM response or state file is invalid JSON (see message)        |
| `file-read-error`         | 500    | the state file exists but cannot be read (e.g. permissions)     |
| `file-write-error`        | 500    | the state file cannot be written                                |
| `directory-create-error`  | 500    | the state directory cannot be created                           |
| `not-found`               | 404    | no matching route                                               |
| `unhandled-error`         | 500    | any otherwise-unclassified server error                         |

The proxy secret gate applies to every endpoint when configured. User
authentication applies to endpoints marked _Requires Auth_. The state-file
`500`s can occur on any endpoint that reads or writes state (`GET /state`,
`PUT /cookie`, `POST /updates`, `GET /health`, `GET /health/contact`).

## `GET /state`

Requires Auth?: Yes

A pure read of the current state. Returns the [state shape](#state-shape).

**Failure modes:**

- `401`/`403` if the request isn't authorized
- `500` (`file-read-error` or `json-parse-error`) if the persisted state cannot
  be read

## `GET /config`

Requires Auth?: No

Returns `{ "authEnabled": true }` when built-in user authentication is
configured. Returns `{ "authEnabled": false }` when only the proxy secret is
configured or user authentication is disabled.

The Host allowlist still applies. A disallowed Host receives `403`.

## `PUT /cookie`

Requires Auth?: Yes

Set the MAM session cookie. This stores the credential **and** immediately
contacts MAM with it, so the response body reflects whether the cookie works
(e.g. a `403` rejection shows up right away). Returns the
[state shape](#state-shape).

Example request body:

```json
{ "value": "<your-mam_id-cookie-value>" }
```

`value` must be a non-empty string. The cookie is persisted regardless of the
MAM outcome: a rejection (`403`), a throttle (`429`), or an unreachable MAM is
recorded in the returned `lastMamContact`, and the response is still `200`. The
HTTP status reflects request handling and persistence only, never what MAM said.

**Failure modes:**

- `415` if the body isn't `application/json`
- `413` if it exceeds 8 KiB
- `400` for malformed JSON (`json-parse-error`) or a missing/empty `value`
  (`schema-error`, with `issues`)
- `401`/`403` if unauthorized
- `500` if state cannot be read or written

## `POST /updates`

Requires Auth?: Yes

Run an update now: contact MAM and persist the result. Takes no body. Returns
the [state shape](#state-shape).

Like `PUT /cookie`, a failed MAM contact is recorded, not raised: the response
is `200` with the outcome in `lastMamContact`.

**Failure modes:**

- `401`/`403` if unauthorized
- `500` if state cannot be read or written

## `GET /health`

Requires Auth?: No

Answers with `200` if the server is up and able to read its persisted state. If
the proxy secret is active, the caller must send the secret. Therefore, you can
infer _liveness_ from `200`. Container orchestrators can use this status to
decide when to restart the container. The contact result is only in the body.
A monitor that can only see the status code should use
[`GET /health/contact`](#get-healthcontact).

The body reports a reduced state response because this endpoint does not require
built-in user authentication.

```jsonc
{ "lastMamContactResult": "ok" }       // synced
{ "lastMamContactResult": "rejected" } // needs attention
{ "lastMamContactResult": "unreachable" } // MAM is down or network is down
```

Those are a few illustrative values; the table below lists the complete set.

| `lastMamContactResult` | Contact Attempted? | Contact Success? | IP Update Attempted? | IP Update Success? | Notes                                      |
| ---------------------- | ------------------ | ---------------- | -------------------- | ------------------ | ------------------------------------------ |
| `pending`              | ❌ No              | N/A              | N/A                  | N/A                | No contact attempt has run yet.            |
| `unreachable`          | ✅ Yes             | ❌ No            | N/A                  | N/A                | Unable to contact MAM                      |
| `no-cookie`            | ✅ Yes             | ✅ Yes           | ❌ No                | N/A                | User has not yet set a cookie.             |
| `rejected`             | ✅ Yes             | ✅ Yes           | ✅ Yes               | ❌ No              | Cookie refused by MAM; update not applied. |
| `throttled`            | ✅ Yes             | ✅ Yes           | ✅ Yes               | ❌ No              | Update refused: last change too recent.    |
| `ok`                   | ✅ Yes             | ✅ Yes           | ✅ Yes               | ✅ Yes             | IP update succeeded.                       |

**Failure modes:**

- `500` if state cannot be read

## `GET /health/contact`

Requires Auth?: No

The same pure read as [`GET /health`](#get-health): the last persisted MAM
contact, with no new contact attempt. The HTTP status _is_ the result, so a
monitor that cannot read the JSON body can still tell a working contact from
one that needs attention. Treat status `400` and above as down.

Keep container healthchecks on `GET /health`. That endpoint stays `200` while
the process can read its state, including when this one reports a contact that
needs attention. Restarting the process does not fix a rejected cookie or a
MAM outage.

The body is the same reduced object as `GET /health`.

| `lastMamContactResult` | Status | Monitor |
| ---------------------- | ------ | ------- |
| `ok`                   | 200    | up      |
| `throttled`            | 202    | up      |
| `pending`              | 503    | down    |
| `unreachable`          | 502    | down    |
| `no-cookie`            | 424    | down    |
| `rejected`             | 422    | down    |

`throttled` is `202`. MAM accepted the cookie and deferred the IP update for at
most one hour, and Mousehole retries on its own. A status of `400` or above
would mark that wait as a failure.

`rejected` is `422`. A missing or wrong proxy secret already answers `403`
before this handler runs.

**Failure modes:**

- `500` if state cannot be read
- `403` if the proxy secret is active and the secret is missing or wrong

## `GET /metrics`

Requires Auth?: No

Returns Prometheus text gauges for the last MAM contact result and time.

- `mousehole_last_mam_contact`: The six result labels match the
  [health result](#get-health). Exactly one result has value `1`; all other
  results have value `0`.
- `mousehole_last_mam_contact_timestamp_seconds`: The timestamp in Unix seconds.
  Before the first contact, the timestamp has no sample.

```text
# HELP mousehole_last_mam_contact Result of the most recent MAM contact (1 if selected, else 0).
# TYPE mousehole_last_mam_contact gauge
mousehole_last_mam_contact{result="ok"} 0
mousehole_last_mam_contact{result="throttled"} 0
mousehole_last_mam_contact{result="rejected"} 1
mousehole_last_mam_contact{result="unreachable"} 0
mousehole_last_mam_contact{result="no-cookie"} 0
mousehole_last_mam_contact{result="pending"} 0
# HELP mousehole_last_mam_contact_timestamp_seconds Unix time of the most recent MAM contact.
# TYPE mousehole_last_mam_contact_timestamp_seconds gauge
mousehole_last_mam_contact_timestamp_seconds 1750512410.536
```

This endpoint can be used in dashboards and alerts. Alerts may wish to trigger
on `mousehole_last_mam_contact{result="ok"} == 0` or if
`mousehole_last_mam_contact_timestamp_seconds` is too old.

Remember that a previous `ok` result does not guarantee the cookie is still
valid.

A state read failure returns `500`.

## `GET /events`

Requires Auth?: Yes

A
[Server-Sent Events](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events)
stream the web UI subscribes to. The events have no content; they just signal
"something has changed, re-pull `GET /state`". Used by the dashboard to update
live without polling. Not generally useful to API clients.

**Failure modes:**

- `401`/`403` if the request isn't authorized
