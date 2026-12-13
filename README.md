# Mousehole, a Seedbox IP Updater for MAM

A background service to update a seedbox IP for MAM and web app to manage it.

![Mousehole Demo](/docs/images/demo.webp)

This can be helpful if you are using a host/VPN/seedbox to seed and its IP
address is not stable.

Features:

- Background service that automatically keeps MAM up to date with your host's IP
- Frontend website to manage the service
- [API](/docs/API.md) for programmatic access

## Getting Started

To use Mousehole, you need to:

1. [Run the service](#step-1-run-the-service)
2. [Set your MAM cookie](#step-2-set-your-mam-cookie)

### Step 1: Run the service

#### Docker Compose (recommended)

Starter Docker Compose examples:

- ⭐ [Gluetun + qBittorrent](/docs/docker-compose-examples/gluetun-qb.md)
- [Wireguard + qBittorrent](/docs/docker-compose-examples/wireguard-qb.md)
- [hotio/qBittorrent](/docs/docker-compose-examples/hotio-qb.md)
- [Non-VPN Example](/docs/docker-compose-examples/non-vpn.md)

Any Docker Compose setup can be adapted to include
[Mousehole as a sidecar](/docs/compose-setups.md).

#### Unraid

See the [Unraid Installation Guide](/contrib/unraid/README.md) for instructions.

(Mousehole has **no** affiliated app in the Community Apps catalog of Unraid.)

#### From Source

Mousehole runs on [Bun](https://bun.sh/). After installing `bun` and cloning the
repository, run:

```bash
cd /path/to/mousehole
bun install
bun run build
bun run start  # See environment variables section below
```

### Step 2: Set Your MAM Cookie

Navigate to the Mousehole web UI at <http://localhost:5010> and paste in your
MAM cookie. See [Getting Your Cookie Value](/docs/getting-your-cookie.md) for a
full walkthrough of how to obtain the cookie from MAM.

## Troubleshooting

Despite following the above steps, things can still go wrong that cannot be
fixed automatically.

- For MAM-specific errors (`ASN mismatch` or `Last Change Too Recent`), see the
  [MAM error documentation](/docs/mam-errors.md).
- For network errors, see the
  [network troubleshooting guide](/docs/network-troubleshooting.md).
- For errors related to `Host` and `Origin` headers, see the
  [security guide](/docs/security-guide.md).

## Security

Mousehole has security features to protect the cookie credential. Most are
enabled by default. If you are running Mousehole on a custom domain or through a
proxy, the defaults will not be sufficient. See the
[security guide](/docs/security-guide.md) for common setups and detailed
information.

## Docker Images

Mousehole publishes Alpine-based images for amd64 and arm64 to
[Docker Hub](https://hub.docker.com/r/tmmrtn/mousehole).

### Tags

Several tags are published throughout the lifecycle of the project:

- Released [SemVer](https://semver.org/) versions (`0`, `0.1`, `0.1.11`, etc)
- `latest`, the latest release
- `edge`, the tip of `master` branch
- Pull requests targeting `master` for testing, tagged as `pr-<number>`

### Healthcheck

The Dockerfile includes a default healthcheck that hits the
`http://localhost:5010/health` endpoint (see
[API Documentation](/docs/API.md#get-health)). A `200` status code indicates the
service is live, and therefore, it is suitable for use in container
orchestration.

If you change the port on which Mousehole listens with the `MOUSEHOLE_PORT`
environment variable, make sure to override the
[healthcheck command](/Dockerfile) accordingly.

### MAM contact status

`GET /health` reports that the process is up. `GET /health/contact` reports the
last MAM contact in the HTTP status code, for a monitor that cannot read the
JSON body. Status `400` and above means the contact needs attention. See
[API Documentation](/docs/API.md#get-healthcontact).

Keep the Docker healthcheck on `/health`. Beszel's HTTP monitor is one of the
status-only checks: it counts `400` and above as down, and it cannot send a
custom header. If `MOUSEHOLE_PROXY_SECRET` is set, point that monitor at the
reverse proxy that adds `Mousehole-Proxy-Secret`.

### Prometheus metrics

Scrape the `/metrics` endpoint for the last MAM contact result and time. Use
these metrics for alerts and dashboards. See
[API Documentation](/docs/API.md#get-metrics).

## How It Works

On a schedule, Mousehole contacts MAM. If Mousehole has your cookie, it makes a
request to the
[dynamic-seedbox API](https://www.myanonamouse.net/api/endpoint.php/3/json/dynamicSeedbox.php)
to update your IP with MAM. If without your cookie, Mousehole gets your current
IP for reference while you [get your cookie](/docs/getting-your-cookie.md).

You can trigger an immediate update from the web UI with **Update Now**.

## Environment Variables

### Commonly set

- `MOUSEHOLE_AUTH_PASSWORD`: Enables browser login via the web UI login page.
  Set this to a strong password. Supports the
  [`_FILE` variant](#docker-secrets). See
  [Authentication](/docs/security-guide.md#authentication).
- `TZ`: _(Default `Etc/UTC`)_ The timezone identifier for displaying local
  times. Use the "TZ identifier" column from this
  [list of tz database time zones](https://en.wikipedia.org/wiki/List_of_tz_database_time_zones)
  for valid values. (Not every city is listed! Use one that follows the same
  rules as your location.) More details can be found at the
  [Bun Timezone Guide](https://bun.com/guides/runtime/timezone).

### When hosting beyond localhost

- `MOUSEHOLE_ALLOWED_HOSTS`: Comma-separated allowlist of `Host` header values.
  Defaults to `localhost,127.0.0.1,[::1]`. See
  [Host Allowlist](/docs/security-guide.md#host-allowlist).
- `MOUSEHOLE_ALLOWED_ORIGINS`: Comma-separated allowlist of `Origin` header
  values. Defaults to same-origin only. See
  [Origin Allowlist](/docs/security-guide.md#origin-allowlist).

### Other tuning

- `MOUSEHOLE_PORT`: _(Default `5010`)_ The port on which the HTTP server will
  listen.
- `MOUSEHOLE_LOG_LEVEL`: _(Default `info`)_ Log verbosity. Valid values:
  `error`, `warn`, `info`, `debug`.
- `MOUSEHOLE_HTTPS_ONLY_COOKIES`: _(Default `false`)_ Set to `true` to add the
  `Secure` flag to session cookies, preventing browsers from sending them over
  plain HTTP. See
  [HTTPS-Only Cookies](/docs/security-guide.md#https-only-cookies).
- `MOUSEHOLE_INSECURE_ALLOW_NO_AUTH`: Set to `true` to turn off all
  authentication. Do not use in mixed-trust environments. Mutually exclusive
  with `MOUSEHOLE_AUTH_PASSWORD` and `MOUSEHOLE_AUTH_TOKEN`; setting it
  alongside either makes Mousehole refuse to start.
- `MOUSEHOLE_UPDATE_INTERVAL_SECONDS`: _(Default `300` (5 minutes))_ The
  interval in seconds between automatic updates.
- `MOUSEHOLE_AUTH_TOKEN`: Enables Bearer token authentication for API clients.
  Only needed if you're writing/integrating code against the API. Clients can
  send HTTP headers in the format `Authorization: Bearer <token>` when accessing
  [API endpoints](/docs/API.md). Supports the
  [`_FILE` variant](#docker-secrets). See
  [Authentication](/docs/security-guide.md#authentication).
- `MOUSEHOLE_PROXY_SECRET`: _(Default unset)_ The value of the
  `Mousehole-Proxy-Secret` header required on every request. Incorrect or
  missing headers return a `403 Forbidden`. If this value is unset, the header
  is not required. Use this if you want to add or replace Mousehole
  authentication with reverse proxy authentication. Supports the
  [`_FILE` variant](#docker-secrets). See
  [Reverse Proxy Secret](/docs/security-guide.md#reverse-proxy-secret).
- `MOUSEHOLE_MAM_REQUEST_TIMEOUT_SECONDS`: _(Default `10`)_ How long to wait for
  a response from MAM before aborting the request. Can prevent Mousehole from
  waiting too long in certain situations (e.g. before the VPN is up).
- `MOUSEHOLE_SESSION_DURATION_SECONDS`: _(Default `604800` (1 week))_ How long a
  browser login session remains valid before expiring. See
  [Session Duration](/docs/security-guide.md#session-duration).
- `MOUSEHOLE_STATE_DIR_PATH`: _(Default `/var/lib/mousehole`)_ The directory
  where the service will store its internal data.
- `MOUSEHOLE_SEED_COOKIE`: The first cookie to use when no state file exists, so
  you do not have to interact with the web UI or API to get Mousehole working.
  If the state file already exists, this value is ignored. Supports the
  [`_FILE` variant](#docker-secrets).
- `HTTPS_PROXY`: _(Default unset)_ If set, Mousehole will use this proxy for all
  outgoing requests to MAM. The value should be a URL. More details can be found
  at the
  [Bun HTTP Proxy Guide](https://bun.com/guides/http/proxy#environment-variables).

### Docker Secrets

As an alternative to placing a credential in an environment variable, you can
specify a file that contains it with the `_FILE` variant. This enables use of
[Docker secrets](https://docs.docker.com/compose/how-tos/use-secrets/). The
contents are whitespace-trimmed, and the `_FILE` variant takes precedence when
both are set. If the file can't be read, Mousehole fails to start.

Supported for `MOUSEHOLE_AUTH_PASSWORD`, `MOUSEHOLE_AUTH_TOKEN`,
`MOUSEHOLE_PROXY_SECRET`, and `MOUSEHOLE_SEED_COOKIE`:

```yaml
services:
  mousehole:
    image: tmmrtn/mousehole:latest
    environment:
      MOUSEHOLE_AUTH_PASSWORD_FILE: /run/secrets/mousehole-auth-password
    secrets:
      - mousehole-auth-password

secrets:
  mousehole-auth-password:
    file: mousehole-auth-password.txt
```

## Contributing

Want to contribute, or run Mousehole locally for development? Check out the
[contribution guidelines](/CONTRIBUTING.md).

There is also a [`contrib`](/contrib/) directory with community-contributed
work, maintained on a best-effort basis.

## Links

- [Repository](https://github.com/t-mart/mousehole)
- [Docker Hub image](https://hub.docker.com/r/tmmrtn/mousehole)
- [Forum post](https://www.myanonamouse.net/f/t/84712/p/p1013257)

## License

Mousehole uses the [MIT license](/LICENSE). Third-party assets retain the
licenses in [Attribution](#attribution).

## Attribution

- [Commissioner](https://github.com/kosbarts/Commissioner), Copyright 2019 The
  Commissioner Project Authors, licensed under
  [OFL-1.1](https://openfontlicense.org/open-font-license-official-text/)
- [IBM Plex Mono](https://github.com/IBM/plex), Copyright 2017 IBM Corp.,
  licensed under
  [OFL-1.1](https://openfontlicense.org/open-font-license-official-text/)
- [Mouse Hole](https://thenounproject.com/icon/mouse-hole-125505/), Sergey
  Demushkin on the [Noun Project](https://thenounproject.com/), licensed under
  [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)

## Support the Project

If my project has helped you out, you can ensure it stays maintained.

- Sponsor me on [GitHub](https://github.com/sponsors/t-mart)
- Send BTC to `3NbDsq9mhLAf7mRQ5UqnC5z1UXS8YGJBok`
- Sign up for
  [AirVPN with my referral link](https://airvpn.org/?referred_by=763806)

### AirVPN

Are you looking for a VPN? I use and recommend
[AirVPN](https://airvpn.org/?referred_by=763806), which is compatible with
[Gluetun](https://github.com/qdm12/gluetun-wiki/blob/latest/setup/providers/airvpn.md).
(AirVPN did **not** contact to me to say this, I just like them!)

- Fast servers in many locations
- Diverse payment options
- Port forwards (for other providers, this isn't guaranteed!)
- No rotating exit-IP nonsense, less chance of hitting "Last Change Too Recent"
  error

If you use my [referral link](https://airvpn.org/?referred_by=763806), I get a
commission which supports the project.
