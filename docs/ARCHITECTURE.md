# Architecture

Technical reference for the deployed system.

## Stack

| Component | Technology | Role |
|---|---|---|
| Frontend | React 19, React Router 8, Node 22 | User interface and the server that answers it, port 3000 internally |
| Proxy | Nginx | One origin for the frontend and the API, port 80 |
| Backend | Flask, Gunicorn | REST API and authentication, port 5000 internally |
| Scheduler | Flask, APScheduler | Scheduled jobs, its own container |
| Database | PostgreSQL 17 | Persistent storage, port 5432 internally |
| Cache and counters | Redis 8 | Single-use tokens, rate limits, telemetry counters, job locks |
| Object storage | Any S3-compatible service, MinIO in development | Dish images, event media, logos |
| Push | Web Push (VAPID) | Browser notifications |

## Request flow

```
                     Mobile · Admin · Display screens
                                  │
                                  ▼ HTTPS
                 TLS terminator: platform proxy, tunnel or CDN
                                  │
                                  ▼ HTTP :80
            ┌─────────────────────────────────────────────┐
            │                   NGINX                     │
            │    /v1/* to the API  ·  the rest to Node    │
            └───────┬─────────────────────────────┬───────┘
                    │                             ▼ HTTP :3000
                    │              ┌──────────────────────────────┐
                    │              │     NODE + REACT ROUTER      │
                    │              │ Pages · robots.txt · sitemap │
                    │              └──────────────┬───────────────┘
                    ▼ HTTP :5000                  ▼
            ┌─────────────────────────────────────────────┐
            │            GUNICORN + FLASK                 │
            │  Auth · Menus · Catalogue · Analytics · Org │
            └───────┬──────────────────┬──────────────────┘
                    │                  │
        TCP :5432   ▼                  ▼  :6379
            ┌───────────────┐   ┌─────────────────────────┐
            │  POSTGRESQL   │   │         REDIS           │
            │  users        │   │  single-use tokens      │
            │  sessions     │   │  rate limits            │
            │  menus        │   │                         │
            │  catalog      │   │  view counters, HLL     │
            │  votes        │   │  job locks              │
            │  telemetry    │   └─────────────────────────┘
            │  audit_log    │              ▲
            └───────────────┘              │
                    ▲               ┌──────────────┐
                    └───────────────│  SCHEDULER   │
                                    │  APScheduler │
                                    └──────────────┘
                                           │
                                           ▼ S3 API (HTTPS)
            ┌─────────────────────────────────────────────┐
            │  Object storage                             │
            │  Development: MinIO, :9000 API / :9001 UI   │
            │  Production: any S3-compatible service      │
            └─────────────────────────────────────────────┘
```

## Proxy

The `proxy` service, an image built from `deploy/nginx`, puts the frontend and the API behind one
origin, which avoids CORS entirely. It is the only service that receives outside traffic.

1. `/v1/*` and `/health` go to `backend:5000`.
2. Every other path goes to `frontend:3000`.
3. `server_name _` accepts any host and passes it on: the frontend server decides the
   redirections between hosts.
4. The visitor's address is established here, from the trusted proxies in front, and passed on
   as `X-Real-IP`. Rate limits live in the API alone.

## Frontend server

`client/server.js` serves the build on port 3000: static files, the pages, and a few paths of its
own.

| Path | Content |
|---|---|
| `/config.js` | The deployment's public settings, read from the environment at each request |
| `/robots.txt` | Crawl rules, pointing at the sitemap of the requested host |
| `/sitemap.xml` | The organization's active sites, asked from the API |
| `/app.webmanifest?site=` | The app manifest of a site's page, under the site's name |
| `/.well-known/security.txt` | Where to report a vulnerability, from `SUPPORT_EMAIL`; 404 without it |
| `/healthz` | Liveness, for the container healthcheck |

The public pages are rendered by the server, then hydrated in the browser:

| Path | Page |
|---|---|
| `/` | The only organization's page, or a search among every restaurant |
| `/<org>` | An organization's page: its sites at the moment, their news and a search among them |
| `/<org>/<site>` | A site's page; `?date=` picks a day of its menu window |
| `/<org>/<site>/tv` | The display screen, rendered by the server, refreshed in the browser, framable, not indexed |
| `/privacy` | The privacy notice for visitors |

The other paths (the dashboard, sign-in) answer a loading indicator, and the application renders
them in the browser.

Each context is an app of its own: a site's page installs the site's app, within `/<org>/`, `/admin` the
dashboard (`manifest-admin.webmanifest`) and `/org` the supervision (`manifest-org.webmanifest`);
the other pages link no manifest. An account installs the app of its own dashboard, from
`/admin/install` or `/org/install`.

To reach the API the server uses `API_INTERNAL_URL` when the deployment sets one and `API_URL`
otherwise. It passes on the visitor's address in `X-Real-IP`, and only when that header came from
the proxy: from any other peer it drops it.

## Configuration

`deploy/.env.example` is the authoritative list of environment variables, commented one by one.
[INSTALL.md](INSTALL.md) names the ones the boot guard refuses to start without.

## Multi-tenancy, URLs and SEO

### Addresses

The organization and the site are the path, `/<org>/<site>`, on every instance. The API names them
the same way, `/v1/orgs/{org}/sites/{site}/…`, and `GET /v1/orgs` lists the active organizations.

### Hosts

One host serves everything by default. With `DASHBOARD_URL` and `PUBLIC_URL`, the dashboard (`/admin`,
`/org`, sign-in, the links of the emails) has a host of its own, and each host answers the other's
pages with a 301 to the same path. `LEGACY_HOSTS` names an organization's former hosts
(`<org>.<domain>`): each of their addresses redirects, in one step, to its new one. The rules live
in `client/src/lib/hosts.server.ts`.

A public page registers its service worker for `/<org>/` alone, so that it never controls a page
of another site served on the same host; the dashboard's covers `/`.

### DNS

One record per host, pointing at the TLS terminator in front of the proxy.

### Indexing

Each public page carries its own title, description, canonical address and Open Graph preview. A
menu also carries a Schema.org `Restaurant` in JSON-LD, with the dishes of the day. All of it is in
the HTML the server sends, so a crawler or a link preview reads it without running JavaScript.

`robots.txt` allows public pages and blocks the dashboard and the API; on the dashboard's own host
it blocks everything. `sitemap.xml` lists every active organization and its sites.

### Onboarding a client

The operator creates the organization, its sites and its first accounts from the command line: see
[OPERATIONS.md](OPERATIONS.md#provisioning-a-new-client).

### Local development

Every page answers on `https://localhost:5173`: `/demo`, `/demo/<site>`, `/admin`.

## Security

- MFA required on every management account, TOTP or passkey
- Passwords of 12 characters or more, mixed case, digit and symbol
- The browser's session in an `HttpOnly` cookie no script reads, each write signed with a CSRF
  token bound to the session (see Sessions)
- Step-up authentication on destructive actions
- Audit log on every sensitive action, purged past `AUDIT_RETENTION_DAYS`
- HTTPS mandatory in production, and required by Web Push

### Sessions

A session is a row of `user_sessions`, named by a random 256-bit token the browser holds in
`__Host-Http-session` and the database only as its SHA-256. Each request looks it up: ending a
session, an account's sessions, or disabling the account takes effect at the next request,
and a loss of Redis ends none.

| Decision | Value | Why |
|---|---|---|
| Kept session | 30 days without activity, a year at most | Managers sign in on their own phone or computer; a sensitive action asks for a second factor within ten minutes whatever the session's age |
| Browser session | Until the browser closes, 12 hours at most | For a shared computer; the server's limit holds when a browser restores its cookies |
| Kept only after | A passkey, or the password and a TOTP code | A password alone never opens a long session |
| Sessions per account | 10, the least recently used ends | Bounds the table; no error for the user |
| Sliding | At most once an hour of activity, never past the year | One write per hour, not per request |
| Confirmation (step-up) | 10 minutes, on the session row | Ending the session ends its confirmation |
| Federation | None | No identity provider signs anyone in |

These are longer than NIST SP 800-63B-4 suggests at AAL2 (24 hours, an hour idle), on
purpose, for the reasons above. Two other deviations from OWASP ASVS 5.0 are accepted: a
confirmation does not issue a new token (7.2.4), since iOS copies the browser's cookie into the
installed app and a new token would sign that copy out; and an account reads its list of
sessions without presenting a factor (7.5.2), ending one needs a confirmed session. The app
installed on iOS shares its session with Safari: they show as one.

### Security headers

The frontend server (`client/server.js`) and the API (`server/app/security_headers.py`) each set the
security headers of what they answer, whatever proxy stands in front.

The frontend's Content-Security-Policy is written for each page
(`client/src/lib/runtime-config.server.ts`), with a nonce for the inline scripts and the origins the
deployment configures: the API when `API_URL` is absolute, Umami, Sentry. A third party added to the
frontend needs its origin there; the end-to-end tests fail on any violation the browser logs. The TV
display carries neither `X-Frame-Options` nor `frame-ancestors`, so that a signage player may frame it.

The API's policy loads nothing, except on its documentation page.

## Taxonomy

Dietary labels and certifications come from one registry, `server/app/data/taxonomy.py`, seeded
into six reference tables and four join tables. Certification logos live in
`client/public/certifications/`.

```
taxonomy.py (registry)
    │ seeded by an Alembic migration
    ▼
dietary_tag_categories      certification_categories
dietary_tags                certifications
dietary_tag_keywords        certification_keywords
    │ N:N                          │ N:N
    ├── restaurant_dietary_tags    ├── restaurant_certifications
    └── menu_item_dietary_tags     └── menu_item_certifications
```

To add one: edit `taxonomy.py`, write an Alembic migration inserting the row, run `flask db upgrade`.

## Illustrations

The drawings of empty and error pages are SVG files in `client/src/assets/illustrations/`, one
per drawing, edited in any vector tool and exported with presentation attributes (no `style`).
They paint with the twelve colours of `palette.ts`, and draw the light theme.

`vite.illustrations.ts` turns a file imported with `?react` into a component: SVGO cleans it
(view box kept, ids prefixed), then each palette colour becomes its `--illu-*` variable, with
the colour itself as fallback. `index.css` sets the variables for the dark theme only, so a
drawing has no dark copy.
`illustrations.test.tsx` refuses a colour outside the palette.

## Push notifications

Web Push (RFC 8030) with VAPID authentication (RFC 8292).

```
Browser ──(1) subscribe──→ Backend ──(2) signed message──→ Push service
   ▲                          ▲                            (FCM / APNs / WNS)
   │                          │                                   │
   └──(4) service worker ─────┴────── scheduler, every minute     │
          shows notification                                      │
                          (3) delivery ─────────────────────────-─┘
```

1. A visitor subscribes from the notifications panel of a site's page, a team member from
   « Mon compte »; the browser issues a push endpoint. The backend accepts one only on a browser push service
   (`server/app/utils/push_endpoint.py`) and posts to no other host.
2. The scheduler checks what should go out, every minute for the visitors and every quarter
   hour for the accounts, signs with the VAPID private key and posts to the push service.
3. The push service delivers to the device.
4. The service worker receives the `push` event and displays the notification.

### Service workers

| File | Used in | Module format |
|---|---|---|
| `client/public/sw-push.js` | Development, registered by `push.ts` | Classic, no imports |
| `client/src/sw-push.js` | Production, bundled by `client/scripts/build-sw.mjs` with Workbox | ES modules |

Development registers the minimal worker directly. A production build bundles the other one and
injects its precache list once the app is built; `client/src/entry.client.tsx` registers it, and
a page still running the previous build reloads when the new worker takes over.
Precached files carry an integrity hash; a module that fails to load reloads the page once, caches
emptied (`client/src/lib/stale-build.ts`).

### Headers

| Header | Value | Role |
|---|---|---|
| `TTL` | `86400` | Retention while the device is offline |
| `Urgency` | `high` | Immediate delivery, bypasses Android Doze |
| `Topic` | `menu-today-YYYY-MM-DD` | Replaces a queued message instead of duplicating it |

### Types

| Type | Trigger | Tag |
|---|---|---|
| Today's menu | Scheduler, at the user's chosen hour | `menu-today-{date}` |
| Tomorrow's menu | Scheduler, at the user's chosen hour | `menu-tomorrow-{date}` |
| Event, 7 days out and the day before | Scheduler, from 8:00 | `event-{id}-7d`, `event-{id}-1d` |
| Closure, 7 days out and the day before | Scheduler, from 8:00 | `closure-{id}-7d`, `closure-{id}-1d` |
| An account's alert | Scheduler, once per alert, 8:00 to 21:00 | `{rule}_{date}`, the alert's key |

A menu published on a day of exceptional closure is not served: no notification announces it.

The two audiences never share a subscription. A visitor's is anonymous, held by the worker of
`/<org>/` (`push_subscriptions`); an account's belongs to it, held by the dashboard's worker
of `/` (`account_push_subscriptions`). An account's notifications are the alerts of its bell
it switched on: the job computes them, and a Redis key per account and alert keeps each from
going out twice. Signing out removes the browser from the account.
