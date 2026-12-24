# Operations

Running Mariam in production, once [installed](INSTALL.md). Commands run from the `deploy/` folder,
and `flask …` stands for `docker compose exec backend flask …`. `.env.example` documents every
variable named here.

- [Administration](#administration): clients, accounts, sites, subscriptions
- [Releases](#releases): updating, rolling back, continuous delivery
- [Settings](#settings): secrets, email, Redis, limits, TLS, hosts, TV display
- [Backups](#backups)
- [Monitoring](#monitoring)
- [Incidents](#incidents): troubleshooting, personal data breach

```bash
docker compose up -d                # start, or apply a change of .env
docker compose ps                   # state and health of each service
docker compose logs -f --tail=100   # follow the logs
```

## Administration

These commands cover what the dashboard does not. Each write leaves an audit entry marked `via: cli`,
and a failure returns a non-zero exit code. A site or an organization is named by its id or its slug;
a site's slug is unique within its organization only, so one that several share needs `--org`. In
development, `make user ARGS="show demo@mariam.app"`, `make site` and `make subscription` wrap them.

### Provisioning a new client

An organization is a client; its slug opens the addresses of its pages, `/<slug>`.

```bash
flask org create --name "Example Organization" --slug example-org
flask site create --org example-org --name "Restaurant Nord" --slug nord
flask user invite supervisor@example.com --role org_admin --org example-org
```

A supervisor (`org_admin`) reads every site of the organization from `/org` and manages its
supervisors. An `admin` or an `editor` belongs to a site: `--restaurant nord` instead of the
organization's `--org`. The command prints an activation link, valid 72 hours, single use.

### Accounts

| Command | What it does |
| --- | --- |
| `user list [--role] [--site] [--org] [--all]` | Accounts with their places and second factor |
| `user show EMAIL` | Full state: places, TOTP, passkeys, last active day, open sessions |
| `user invite EMAIL --role R [--restaurant S] [--org O]` | Activation link for a new account |
| `user grant EMAIL ROLE [--restaurant S] [--org O]` | Gives an existing account a site with its role, or an organization to supervise; on a site it holds, changes its role |
| `user revoke EMAIL [--restaurant S] [--org O]` | Takes a site or a supervision from an account, never its last one |
| `user reset-password EMAIL` | Password reset link, 72 hours, single use |
| `user reset-2fa EMAIL [--totp] [--passkeys]` | Removes the second factor and ends the account's sessions |
| `user end-sessions EMAIL` / `user end-sessions --everyone [--yes]` | Signs one account, or every account, out of every device |
| `user set-email EMAIL NEW_EMAIL` | Changes the address, ends the sessions and alerts the old address |
| `user enable EMAIL` / `user disable EMAIL` | Turns an account off without deleting it; disabling ends its sessions |
| `user delete EMAIL [--yes]` | Deletes the account and its passkeys; audit entries are kept |

- **Lost phone and laptop:** `user reset-2fa`. The next sign-in leads to the enrolment page, which
  the account cannot leave without a passkey or an authenticator app.
- **Lost password:** the reset link still asks for the second factor, so holding it is not enough. An
  account that has none is refused: delete it, then invite it again.

### Sites

| Command | What it does |
| --- | --- |
| `site list [--org] [--all]` | Sites with their path, accounts and state |
| `site show SITE [--org]` | Full state: organization, path, accounts by role, last published menu |
| `site create --org O --name N --slug S` | Opens a site with the default categories |
| `site disable SITE [--org]` / `site enable SITE [--org]` | Turns a site off without deleting it, or back on |
| `site export SITE [--org] --out FILE.zip` | Writes the site's data to a ZIP archive |
| `site delete SITE [--org] [--yes]` | Deletes a disabled site for good; asks for its path back unless `--yes` |

A disabled site keeps its data. Its public pages answer 404, it sends nothing, and only its accounts
and invitations can still be changed.

At the end of a contract:

1. `site disable`, so nothing changes any more.
2. `site export --out /tmp/site.zip`, then `docker compose cp backend:/tmp/site.zip .`, to hand the
   client its data: profile, menus, catalogue, news, images, votes, accounts and audit log.
3. `site delete`. It deletes every row and file of the site, and the accounts it was the only place
   of, then prints a summary to keep as the record. Backups hold these data until they expire.

### Subscriptions

`flask subscription` records the periods a site's admins read on its subscription page. A period only
describes the subscription: it never turns a site off.

| Command | What it does |
| --- | --- |
| `subscription list [--org] [--ending-within DAYS]` | Each site's standing, sites with no period included |
| `subscription show SITE [--org]` | The site's standing and every period recorded for it, with its id |
| `subscription add SITE [--org] --kind K --start D --end D [terms] [--from-previous]` | Records a period, both days included |
| `subscription update ID [terms] [--clear FIELD]` | Changes a period; `--clear` empties a field |
| `subscription delete ID [--yes]` | Deletes a period recorded by mistake |
| `subscription send-reminder SITE [--org] [--dry-run]` | Emails the site's admins the reminder its standing calls for, now |

```bash
flask subscription add nord --org example-org --kind paid --start 2027-01-01 --end 2027-12-31 \
  --renewal tacit --tacit-until 2029-12-31 --notice-by 2027-09-30 --order 2100045871
```

- `--kind` is `trial`, `paid` or `complimentary`; `--renewal` is `undecided` (default), `tacit` or
  `ending`. `--tacit-until` is the last day tacit renewals may reach, `--notice-by` the last day to
  decline the next one. `--from-previous` takes the renewal terms and the payer of the latest period.
- A tacit renewal carries on by itself up to `--tacit-until`, with no reference until the next period
  is recorded.
- Site admins get an email 90, 30 and 7 days before the end of a period still to decide, 14 and 3
  days for a trial, 30 and 7 for an announced end.

## Releases

### Updating

```bash
docker compose run --rm backup once
git fetch --tags && git checkout vX.Y.Z   # then MARIAM_TAG=X.Y.Z in .env
docker compose pull && docker compose up -d
```

The backend applies the migrations when it starts.

### Rollback

Deploy the previous release: with the "Deploy a version" workflow
([`deploy-version.yml`](../.github/workflows/deploy-version.yml)) where delivery is continuous,
with the commands above elsewhere.

The database keeps its newer schema, which the release just before can read: it starts, says so in
its logs and migrates nothing. Going back further needs the dump taken before the update.

0.24.0 and earlier refuse to start on a newer database. Set the revision they know first,
`c4f2a8e1d9b6` for 0.24.0, and put the current one back before updating again:

```sql
UPDATE alembic_version SET version_num = 'c4f2a8e1d9b6';
```

### Continuous delivery

[`delivery.yml`](../.github/workflows/delivery.yml) publishes the images, then deploys them. Each
instance runs a channel tag (`MARIAM_TAG=staging` or `production`, with
`MARIAM_PULL_POLICY=always`) that the workflow points at the images, then calls the instance's deploy
hook and runs the smoke test and a scan of the security headers.

| Push | Images | Deployed to |
|---|---|---|
| A merge to `main` | `main-<sha>`, the ten latest kept | staging |
| `vX.Y.Z-rc.N` | `X.Y.Z-rc.N` | staging |
| `vX.Y.Z` | `X.Y.Z`, `X.Y`, `latest` | staging, then production once approved |

- **Production runs the very images staging was checked on**, by digest, and its compose file comes
  from the `production` branch, which the workflow moves. The release is then published on GitHub.
- **Each image is signed with its provenance:**
  `gh attestation verify oci://ghcr.io/tezay/mariam-backend:X.Y.Z --repo Tezay/mariam`, or `--bundle`
  with the `.intoto.jsonl` files of the release to check offline.
- **A weekly scan of the production images** ([`security.yml`](../.github/workflows/security.yml))
  fails when a system package has a fix the release lacks: publish a maintenance release.
- **Staging's database receives each migration of `main`**, and none can be rolled back.

Each GitHub environment holds the variable `BASE_URL`, the secrets `DEPLOY_HOOK_URL` and
`DEPLOY_HOOK_HEADERS` (one `Name: value` per line), and `SMOKE_HEADERS` when an access control stands
in front. `production` requires a reviewer, and holds `RELEASE_APP_CLIENT_ID` and
`RELEASE_APP_PRIVATE_KEY`: a GitHub App with Contents and Workflows on this repository alone. Each
package gives the repository the Admin role in its Actions access, to delete old images.

## Settings

### Secrets

Keep a copy of `.env` in a secret manager. Changing a secret takes `docker compose up -d`, and:

| Secret | What a new value does |
|---|---|
| `SECRET_KEY` | Every write is refused until the next sign-in: run `flask user end-sessions --everyone`. Unsubscribe links already sent stop working |
| `JWT_SECRET_KEY` | Cancels the sign-ins in progress |
| `DEVICE_ID_SECRET` | Students may vote once more that day |
| `MFA_ENCRYPTION_KEY` | Every authenticator app stops working: `flask user reset-2fa EMAIL --totp` for each account. Passkeys are unaffected |
| `VAPID_*` | Every browser has to turn its notifications on again |
| `POSTGRES_PASSWORD` | Nothing by itself: run `ALTER USER mariam PASSWORD '…'` in the database first |

### Email

Any relay that accepts STARTTLS on port 587. Send from a subdomain of its own, with SPF, DKIM and
DMARC published, and give the relay credentials that can only send. Without `SMTP_HOST`, every send is
a logged no-op.

Mariam sends the weekly digest to those who chose it, security alerts and new sign-ins, which cannot
be turned off, password reset links, invitations and subscription reminders. An address receives ten
messages of a kind per day at most.

```bash
flask send-digest --to=user@example.com --dry-run   # without --dry-run, sends it
```

The wording lives in `server/app/templates/emails/`, one folder per language (`EMAIL_LOCALE`).

### Redis

Redis holds single-use tokens, rate limits, caches, traffic counters and job locks, all with an
expiry. Losing its data costs a few minutes of counters and signs nobody out. While it is unreachable
or full, sign-ins and limited routes are refused rather than let through; the 256 MB ceiling is far
above real usage. A managed instance works too: set `REDIS_URL` (`rediss://…`).

### Limits on shared networks

A whole campus reaches the service from one address, so each limit counted per address is the budget
of a site, not of a visitor. One set too low shows up as 429s on `/v1/orgs/…` at lunchtime
(`PUBLIC_RATE_LIMIT`) or as a traffic curve that flattens at a fixed time (`TELEMETRY_*_CAP`). Raising
them is safe.

### TLS and client address

TLS ends in front of the server; the `proxy` service listens on port 80.

- Encrypt the leg from the TLS terminator to the server too: an origin certificate, or a tunnel.
- Accept connections to the proxy from the terminator only, and to the API and the frontend from the
  proxy only: rate limits, the audit log and vote ceilings all rely on the visitor's address.
- The proxy reads that address from `REAL_IP_HEADER`, on connections from `TRUSTED_PROXIES`. Set the
  second when the terminator connects from public addresses, the first when a CDN has a header of its
  own.

### Changing hosts

Route the new hosts to the proxy, set `DASHBOARD_URL`, `PUBLIC_URL` and `FRONTEND_URL`, and list the
former hosts in `LEGACY_HOSTS`: they redirect to the new ones, links of past emails included. Keep
them routed for a year at least. Two things do not follow:

- **Visitors' push subscriptions** belong to the address that made them. Delete them, or a visitor who
  subscribes again is notified twice: `DELETE FROM push_subscriptions;`
- **Passkeys** are sealed to `WEBAUTHN_RP_ID`. Keep its value while it covers the dashboard's host.
  Changing it invalidates them all: first have the accounts `flask user list` shows with a passkey
  alone add an authenticator app.

### Running without the compose file

- The scheduler runs the backend's image and environment, plus `ENABLE_SCHEDULER=1`: one instance
  only, redeployed with the backend.
- The backend and frontend images carry neither `curl` nor `wget`. Copy the healthchecks of `deploy/compose.yaml`, with a
  start period that covers the migrations.
- `API_INTERNAL_URL` is where the frontend server reaches the API. Without it, its calls go through
  `API_URL` and share a single `PUBLIC_RATE_LIMIT` budget.

### TV display

A screen shows `https://<public host>/<org>/<site>/tv` in a browser or a signage player's web page
widget, from 720p to 4K. Add `?rotation=90` (or `270`) when a screen mounted upright receives a
landscape picture. The page refreshes itself, reloads around 3:30 and keeps the last menu when the API
is unreachable: give the widget a long duration, since reloading it every minute makes the screen blink.

## Backups

### Automated off-site backups

Daily at `BACKUP_TIME`, the `backup` service dumps the database, restores the dump into a scratch
server to check it, encrypts it with [age](https://age-encryption.org) and uploads it as
`daily/mariam-<UTC>.dump.age`. It deletes nothing: retention is the bucket's. Without
`BACKUP_S3_BUCKET`, nothing is backed up.

1. **Key pair**: `docker run --rm --entrypoint age-keygen ghcr.io/tezay/mariam-backup`. The public
   key goes in `BACKUP_AGE_RECIPIENT`; the identity stays offline, with `MFA_ENCRYPTION_KEY` and the
   VAPID pair, which a restored database needs.
2. **Bucket**, dedicated, preferably in an account of its own and replicated across zones:
   - versioning and Object Lock, default retention 30 days, compliance mode;
   - lifecycle rule on `daily/`: expire current versions after 30 days, noncurrent versions after
     1 day, incomplete multipart uploads after 1 day.
3. **Keys**: the server's may only `s3:PutObject`. The restore key, `s3:GetObject` and
   `s3:ListBucket`, stays off the server.
4. **Heartbeat**: `BACKUP_HEARTBEAT_URL`, a check that alerts when a day passes without a request.
5. First run: `docker compose run --rm backup once`.

Verify, from any machine; it restores into a scratch server and counts each table's rows:

```bash
docker run --rm -i \
  -e BACKUP_S3_ENDPOINT=<endpoint> -e BACKUP_S3_REGION=<region> -e BACKUP_S3_BUCKET=<bucket> \
  -e BACKUP_S3_ACCESS_KEY=<restore key> -e BACKUP_S3_SECRET_KEY=<restore secret> \
  ghcr.io/tezay/mariam-backup verify latest < ~/mariam-backup-identity.txt
```

Restore; the script stops the backend and the scheduler meanwhile:

```bash
RESTORE_S3_ACCESS_KEY=<restore key> RESTORE_S3_SECRET_KEY=<restore secret> \
  ./scripts/restore.sh ~/mariam-backup-identity.txt [NAME|latest]
```

Images are not in the dump: enable versioning on the media bucket (`S3_BUCKET_NAME`).

### By hand

```bash
docker compose exec -T db pg_dump -U mariam -Fc mariam_db > mariam.dump
docker compose exec -T db pg_restore -U mariam -d mariam_db --clean --if-exists --no-owner < mariam.dump
docker compose exec db psql -U mariam -d mariam_db   # console
```

To move a database into this stack, from the same major version of PostgreSQL, start `db` alone,
restore, then start the rest.

## Monitoring

`GET /health/ready` answers 200 when the database, Redis and the scheduler work, 503 otherwise, with
the culprit under `checks`. Point an external check at it, every one to five minutes. It may be
degraded for five minutes after a first install. Keep container healthchecks on `/health`: on
`/health/ready`, a stopped scheduler would take a working backend out of rotation.

Errors go to Sentry when `SENTRY_DSN` and `FRONTEND_SENTRY_DSN` name two projects, one for Flask and one
for React, in the European region. An event names the error and its place in the code, never the
values: those are in the server's logs. In the projects' settings:

- leave "Enable JavaScript source fetching" on: Sentry reads the source maps from the site;
- in "Security & Privacy", remove `$user.geo.**`, a city it derives from each visitor's connection.

## Incidents

### Troubleshooting

**The application does not start.** Compose names a required variable left empty. Otherwise read
`docker compose logs backend`: a refused setting shows after `Applying database migrations...`, and
`Database connection failed` points at the `db` service or its credentials.

**A Content-Security-Policy violation in the browser.** The policy allows the origins the deployment
configures, and the address search of the settings (`data.geopf.fr`). One that names an extension's script (`content.js`, `installHook.js`) comes from the
browser, not from the application.

**Starting over**, which destroys all data: `docker compose down`, then
`docker volume rm deploy_postgres_data_prod`.

### Personal data breach

1. **Keep the evidence first**, since a redeployed container loses its logs:
   `docker compose logs --no-color > incident.log`, then `docker compose run --rm backup once`.
2. **Contain**: `flask user end-sessions --everyone --yes`, disable the accounts involved, change the
   exposed [secrets](#secrets).
3. **Tell each organization concerned without undue delay** (GDPR, article 33.2): what happened, which
   data and how many people, the likely consequences, the measures taken. It is the controller of its
   accounts and menus, and has 72 hours to notify its authority.
4. **Notify the authority yourself within 72 hours** (in France, the CNIL) for the visitors' data,
   votes, notifications and traffic, of which the operator is the controller, unless a risk to people
   is unlikely. A high risk means telling them too.
5. **Record every breach**, notified or not: facts, effects, measures (article 33.5).
