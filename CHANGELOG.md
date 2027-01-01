# Changelog

This document lists the changes made to Mousehole in each version. See more
about this document in [CONTRIBUTING.md](/CONTRIBUTING.md#changelog).

## Unreleased

### Added

- `api`: Add `GET /health/last-contact` for status-only clients. It returns
  `200` when the last MAM contact result is `ok` and `503` otherwise. See the
  [API Documentation](https://github.com/t-mart/mousehole/blob/master/docs/API.md#get-health-last-contact).
  Closes [#206](https://github.com/t-mart/mousehole/issues/206).

### Fixed

- `api`: Add `Cache-Control: no-store` to `GET /health` responses. Previously,
  clients could store the last MAM contact result. Closes
  [#216](https://github.com/t-mart/mousehole/issues/216).
- `ui`: Hide the Host IP copy button when clipboard access is unavailable.
  Previously, the button failed on HTTP origins. Closes
  [#209](https://github.com/t-mart/mousehole/issues/209).

## [v0.6.0](https://github.com/t-mart/mousehole/releases/tag/v0.6.0) - 2026-12-01

### Added

- `security`: Add an optional reverse proxy secret header gate on requests.
  Closes [#196](https://github.com/t-mart/mousehole/issues/196).
- `license`: Add the MIT license. Closes
  [#179](https://github.com/t-mart/mousehole/issues/179).
- `ui`: Show recent host IP and AS changes in the web UI. Closes
  [#159](https://github.com/t-mart/mousehole/issues/159).
- `api`: Add `GET /metrics` with the last MAM contact result and time as
  Prometheus gauges. Closes
  [#197](https://github.com/t-mart/mousehole/issues/197).
- `config`: `MOUSEHOLE_SEED_COOKIE` and its `_FILE` variant set the first MAM
  cookie only when no state file exists. Previously, users set the first cookie
  through the web UI or API. Now, that step is optional. Closes
  [#181](https://github.com/t-mart/mousehole/issues/181).

### Fixed

- `time`: Preserve recorded instants when server and browser timezone rules
  differ. This fixes a blank web UI and failures reading saved state after
  timezone-data updates. Closes
  [#192](https://github.com/t-mart/mousehole/issues/192).
- `config`: `MOUSEHOLE_INSECURE_ALLOW_NO_AUTH` is now exclusive with
  (`MOUSEHOLE_AUTH_PASSWORD` or `MOUSEHOLE_AUTH_TOKEN`, including their `_FILE`
  forms). Mousehole now refuses to start if both are set. Previously, the
  credential flags would win silently and ambiguously. Fixes
  [#170](https://github.com/t-mart/mousehole/issues/170).

### Changed

- **Breaking**: State responses no longer return `hasAuth`. Read `authEnabled`
  from the new `GET /config` endpoint. Closes
  [#169](https://github.com/t-mart/mousehole/issues/169).
- `docs`: Use Gluetun's HTTP proxy for Mousehole in the Compose example.
  Previously, Mousehole shared Gluetun's network namespace.
- `ui`: Link to MAM Security Settings for rejected sessions. Previously, error
  help only linked to Mousehole documentation. Closes
  [#167](https://github.com/t-mart/mousehole/issues/167).
- `ui`: Put MAM error help inside the status card. Previously, it occupied a
  separate card. Closes [#168](https://github.com/t-mart/mousehole/issues/168).
- `style`: Increase word spacing for Commissioner font in
  [2e7f1b0](https://github.com/t-mart/mousehole/commit/2e7f1b0)
- `ui`: Use `required` attribute and `user-invalid` selector for form validation
  instead of forcing `aria-invalid` in
  [9a3e4be](https://github.com/t-mart/mousehole/commit/9a3e4be)
- `ui`: Autofocus the password input on the login form and the cookie input on
  the cookie form. Fixes [#157](https://github.com/t-mart/mousehole/issues/157)
- `ui`: Show a more descriptive error in the frontend when the backend server is
  down in [2b115a5](https://github.com/t-mart/mousehole/commit/2b115a5)
- `ui`: Respect the browser's `prefers-reduced-motion` setting. Motion-based
  animations. Fixes [#161](https://github.com/t-mart/mousehole/issues/161)
- `ui`: Link the version in the footer to the changelog. Fixes
  [#162](https://github.com/t-mart/mousehole/issues/162)
- `ui`: Copying the Host IP now confirms with a tooltip. Closes
  [#155](https://github.com/t-mart/mousehole/issues/155) and
  [#160](https://github.com/t-mart/mousehole/issues/160)

## [v0.5.0](https://github.com/t-mart/mousehole/releases/tag/v0.5.0) - 2026-06-20

- **Breaking**: Live updates use Server-Sent Events instead of WebSockets:
  `GET /web/ws` is replaced by `GET /events`, a contentless "re-pull
  `GET /state`" signal, in
  [57c71fc](https://github.com/t-mart/mousehole/commit/57c71fc) and
  [7677644](https://github.com/t-mart/mousehole/commit/7677644).
- **Breaking**: Setting the cookie moved from `PUT /state`
  (`{ "currentCookie": ... }`) to `PUT /cookie` (`{ "value": ... }`, non-empty),
  which contacts MAM immediately so the response shows whether the cookie works,
  in [b244901](https://github.com/t-mart/mousehole/commit/b244901).
- **Breaking**: Triggering an update moved from `POST /update` (optional `force`
  body) to `POST /updates` (no body) in
  [b244901](https://github.com/t-mart/mousehole/commit/b244901) and
  [51b228c](https://github.com/t-mart/mousehole/commit/51b228c).
- **Breaking**: `MOUSEHOLE_CHECK_INTERVAL_SECONDS` is renamed to
  `MOUSEHOLE_UPDATE_INTERVAL_SECONDS` in
  [51b228c](https://github.com/t-mart/mousehole/commit/51b228c). The old name is
  ignored (the 300-second default applies until you rename it).
- **Breaking**: The `GET /state` response is reshaped: `host`, `lastMam`,
  `lastUpdate`, `hasCurrentCookie`, and `isOnline` are gone, and `nextCheckAt`
  is renamed to `nextContactAt`. It now returns `hasCookie`, `hasAuth`,
  `nextContactAt`, and a `lastMamContact` tagged union (see
  [the API docs](/docs/API.md)), in
  [4c10402](https://github.com/t-mart/mousehole/commit/4c10402) and
  [51b228c](https://github.com/t-mart/mousehole/commit/51b228c).
- **Breaking**: `GET /health` return `{ sync: { ok, reason } }`, where `reason`
  is `ok`, `throttled`, `rejected`, `unreachable`, `no-cookie`, or `pending`;
  `isOnline` / `neededUpdateReason` are removed, in
  [b244901](https://github.com/t-mart/mousehole/commit/b244901).
- **Breaking**: The `/ok` endpoint (deprecated in v0.4.0) is removed in favor of
  `/health` in [b7d67d2](https://github.com/t-mart/mousehole/commit/b7d67d2).
- **Breaking**: `GET /health` now always returns HTTP `200` while the server is
  up. The `ok`/`reason` body still reports the MAM sync state, but no longer
  drives the status code (it was `503` when not `ok`). This keeps the container
  healthy when your IP simply needs re-syncing, so reverse proxies and
  orchestrators don't restart it or pull it from rotation over something only
  you can fix.
- **Breaking**: Removed `MOUSEHOLE_STALE_RESPONSE_SECONDS`. Every update
  contacts MAM (which replies "No change" when nothing changed), in
  [4c10402](https://github.com/t-mart/mousehole/commit/4c10402).
- **Breaking**: Removed the `/srv/mousehole` legacy state-directory fallback
  (deprecated in v0.3.0). Mousehole always defaults to `/var/lib/mousehole` now.
  If your state still lives at `/srv/mousehole`, move it or set
  `MOUSEHOLE_STATE_DIR_PATH=/srv/mousehole` in
  [ce9bad5](https://github.com/t-mart/mousehole/commit/ce9bad5). See
  [#51](https://github.com/t-mart/mousehole/issues/51) for migration steps.
- **Added**: Docker secrets support with `MOUSEHOLE_AUTH_PASSWORD_FILE` and
  `MOUSEHOLE_AUTH_TOKEN_FILE`, which read the credential from a file and take
  precedence over the plain variable in
  [#130](https://github.com/t-mart/mousehole/discussions/130).
- **Changed**: The VPN Docker Compose examples no longer publish qBittorrent's
  torrent port on the host. The Gluetun example also waits for Gluetun to be
  healthy (`depends_on` with `condition: service_healthy`) before starting
  qBittorrent and Mousehole. Closes
  [#127](https://github.com/t-mart/mousehole/issues/127).
- **Breaking**: Removed the `MOUSEHOLE_USER_AGENT` environment variable. The
  user agent Mousehole sends to MAM is now fixed; if you set this variable, it
  is ignored. Closes [#128](https://github.com/t-mart/mousehole/issues/128).
- **Changed**: Mousehole now warns at startup when `MOUSEHOLE_ALLOWED_HOSTS` or
  `MOUSEHOLE_ALLOWED_ORIGINS` is set to `*`, since allowing all hosts/origins is
  less safe and almost always avoidable. Closes
  [#132](https://github.com/t-mart/mousehole/issues/132).
- **Changed**: All logs are written to `stdout`, following the
  [Twelve-Factor App](https://12factor.net/logs). Previously error-level logs
  went to `stderr`. Closes
  [#135](https://github.com/t-mart/mousehole/issues/135).
- **Fixed**: Dashboard sections now enter and exit smoothly — the header and
  footer no longer jump abruptly when a section appears or disappears. Closes
  [#129](https://github.com/t-mart/mousehole/issues/129).
- **Changed**: `GET /state`, `/ok`, and `/health` are pure reads. They never
  call MAM, so a network blip can't fail or hang them, in
  [b244901](https://github.com/t-mart/mousehole/commit/b244901).
- **Changed**: Bearer-token requests are exempt from the cross-origin (CSRF)
  check because a cross-site page can't attach your token, so there's nothing to
  block, in [9755fd9](https://github.com/t-mart/mousehole/commit/9755fd9).
- **Changed**: `POST /logout` enforces the origin check (no more cross-site
  logout) in [9755fd9](https://github.com/t-mart/mousehole/commit/9755fd9).
- **Changed**: The frontend has been now has less layout shift, fewer
  components, and other little design touches. Fixes
  [#129](https://github.com/t-mart/mousehole/issues/129).
- **Changed**: Requests with bodies over 8 KB get a JSON
  `{ "type": "payload-too-large", … }` body with the `413` status, in
  [7677644](https://github.com/t-mart/mousehole/commit/7677644).
- **Changed**: Server logs honor the [`NO_COLOR`](https://no-color.org)
  convention in [6e3db04](https://github.com/t-mart/mousehole/commit/6e3db04).
- **Changed**: The Unraid guide has been overhauled for clarity and the
  associated template updated to match the latest version of Mousehole, in
  [fd81847](https://github.com/t-mart/mousehole/commit/fd81847).
- **Fixed**: A failure _reading_ `state.json` (permissions, IO) no longer passes
  for a fresh install (which could overwrite the stored cookie) in
  [0374bcd](https://github.com/t-mart/mousehole/commit/0374bcd).
- **Fixed**: The web UI no longer spins forever when the server rejects its
  requests (e.g. browsing from a host missing from `MOUSEHOLE_ALLOWED_HOSTS`);
  it shows the error with a Retry button, in
  [05750e5](https://github.com/t-mart/mousehole/commit/05750e5).
- **Changed**: HTTP error messages now have more actionable messages in
  [05750e5](https://github.com/t-mart/mousehole/commit/05750e5).
- **Changed**: `POST /login` explains when browser login is unavailable
  (`MOUSEHOLE_AUTH_PASSWORD` not set) instead of presenting like a wrong
  password, in [05750e5](https://github.com/t-mart/mousehole/commit/05750e5).
- **Changed**: Invalid request bodies (`400`) carry a structured
  `issues: [{ path, message }]` array and a one-line `message` instead of zod's
  multi-line text, in
  [05750e5](https://github.com/t-mart/mousehole/commit/05750e5).
- **Fixed**: Error banners now properly appear on plain-HTTP LAN deployments in
  [505e992](https://github.com/t-mart/mousehole/commit/505e992).
- **Changed**: Error banners clear when a later action succeeds, repeats
  coalesce into one banner with a count, and new banners are announced to screen
  readers, in [505e992](https://github.com/t-mart/mousehole/commit/505e992).
- **Added**: When the reported IP or ASN changes from the last successful MAM
  contact, a message is logged in the server logs. Fixes
  [#142](https://github.com/t-mart/mousehole/issues/142)

## [v0.4.0](https://github.com/t-mart/mousehole/releases/tag/v0.4.0) - 2026-06-04

- **Breaking**: Introduce many security features: Add authentication, make the
  cookie write only to web UI and API endpoints, add Host/Origin checks, enforce
  JSON content-type enforcement, and limit request body size in
  [2ac082b](https://github.com/t-mart/mousehole/commit/2ac082b). To migrate,
  users should at least set `MOUSEHOLE_AUTH_PASSWORD`. See the
  [security guide](/docs/security-guide.md) for more details and
  recommendations.
- **Breaking**: Move to an alpine base (was Debian) in
  [#103](https://github.com/t-mart/mousehole/pull/103). This greatly reduces the
  size of the image.
- **Breaking**: Rename the `nextUpdateAt` field on `GET /state` to
  `nextCheckAt`, to make terminology more consistent around the app. API clients
  reading `nextUpdateAt` should switch to `nextCheckAt`.
- **Deprecation**: Deprecate the `/ok` endpoint in favor of `/health`.
- Add a configurable timeout for requests to MAM via the new
  `MOUSEHOLE_MAM_REQUEST_TIMEOUT_SECONDS` environment variable (default `10`).
  Previously, a stalled connection (for example, before a VPN is up) could make
  Mousehole hang.
- Add new healthcheck endpoint `GET /health` that is used in as the Docker
  image's default healthcheck in
  [#104](https://github.com/t-mart/mousehole/pull/104)
- Detect when Mousehole can't reach MAM (for example, when a VPN container
  stops) and surface it as a new `isOnline` field on `GET /state` and
  `GET /health`, a dashboard error, and a server log in
  [7d3a16d](https://github.com/t-mart/mousehole/commit/7d3a16d)
- Validate environment variables at startup. Invalid values (bad port, log
  level, intervals, or an empty Host/Origin allowlist) now fail fast with a
  clear message instead of being silently coerced in
  [9f48140](https://github.com/t-mart/mousehole/commit/9f48140)
- Make logging configurable by level with the new `MOUSEHOLE_LOG_LEVEL`
  environment variable.
- Surface server errors in the web UI and add a cancel button to the cookie form
  in [3ece893](https://github.com/t-mart/mousehole/commit/3ece893)

## [v0.3.1](https://github.com/t-mart/mousehole/releases/tag/v0.3.1) - 2026-05-23

- Use correct user in Dockerfile in
  [6e51d6a](https://github.com/t-mart/mousehole/commit/6e51d6a)
- Add TLS certificates to Docker image in
  [a4fbd43](https://github.com/t-mart/mousehole/commit/a4fbd43)

## [v0.3.0](https://github.com/t-mart/mousehole/releases/tag/v0.3.0) - 2026-05-22

- Show gentler log message on first startup when no cookie exists yet in
  [#85](https://github.com/t-mart/mousehole/pull/85)
- Refactor update reason logic in
  [#84](https://github.com/t-mart/mousehole/pull/84)
- Deprecate `/srv/mousehole` as the default directory for persistent application
  state in favor of `/var/lib/mousehole`. See rationale in the
  [FHS](https://refspecs.linuxfoundation.org/FHS_3.0/fhs/ch05s08.html).
  Mousehole will warn at startup and continue reading from the old path if state
  is found there. See [#51](https://github.com/t-mart/mousehole/pull/51) for
  migration instructions.
- Reduce calls to IP endpoint by passing state in WebSocket messages in
  [#79](https://github.com/t-mart/mousehole/pull/79)
- Maintain help documentation in Markdown on Github instead of in the app in
  [#74](https://github.com/t-mart/mousehole/pull/74)
- Click to copy IP address in [#71](https://github.com/t-mart/mousehole/pull/71)
- Refactor frontend files in [#67](https://github.com/t-mart/mousehole/pull/67)
- Fix some issues around synchronization, such as preventing race conditions and
  enabling graceful shutdown on signal in
  [#68](https://github.com/t-mart/mousehole/pull/68)
- Also log HTTP request errors in server logs in
  [#70](https://github.com/t-mart/mousehole/pull/70)
- Declare that CSS can be imported in
  [#66](https://github.com/t-mart/mousehole/pull/66)
- Improve Dockerfile caching in
  [#65](https://github.com/t-mart/mousehole/pull/65) and
  [#69](https://github.com/t-mart/mousehole/pull/69)
- Remove deprecated `baseUrl` tsconfig option in
  [#64](https://github.com/t-mart/mousehole/pull/64)
- Update JS dependencies to latest versions in
  [#63](https://github.com/t-mart/mousehole/pull/63)
- Use Bun Cookie API instead of `tough-cookie` for parsing MAM cookies in
  [#62](https://github.com/t-mart/mousehole/pull/62)
- Update GitHub actions to latest versions in
  [#59](https://github.com/t-mart/mousehole/pull/59)
- Auto detect text files and perform LF normalization in
  [#58](https://github.com/t-mart/mousehole/pull/58)
- State updates to `PUT /state` now save correctly (was writing Promise object
  instead of actual data) in [#42](https://github.com/t-mart/mousehole/pull/42)
- State directory is now created automatically on first write if it doesn't
  exist in [#44](https://github.com/t-mart/mousehole/pull/44)
- Non-Error exceptions are now properly wrapped in custom error types with
  context in [#45](https://github.com/t-mart/mousehole/pull/45)
- Refactor MAM cookie parsing to use `getSetCookie()` in
  [#46](https://github.com/t-mart/mousehole/pull/46)
- Start this changelog in [#43](https://github.com/t-mart/mousehole/pull/43)

## [0.2.0](https://github.com/t-mart/mousehole/releases/tag/v0.2.0) - 2025-09-09

- Add Homepage Integration Examples and Contribution Guidelines by @NSF12345 in
  [#13](https://github.com/t-mart/mousehole/pull/13)
- Return 503 when not /ok by @t-mart in
  [#14](https://github.com/t-mart/mousehole/pull/14)
