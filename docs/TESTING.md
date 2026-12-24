# Testing

Two layers: pytest for the backend, through Docker, and Vitest for the frontend, through Bun.

## Backend

| Tool | Role |
|---|---|
| pytest | Test runner |
| pytest-flask | Flask test client |
| pytest-cov | Coverage report |
| pytest-xdist | Parallel runs |

Declared under `[dependency-groups.dev]` in `server/pyproject.toml`.

### Running

```bash
docker compose exec backend uv run pytest
docker compose exec backend uv run pytest tests/test_auth_login.py
docker compose exec backend uv run pytest tests/test_auth_login.py::TestPasswordLogin
docker compose exec backend uv run pytest -v
docker compose exec backend uv run pytest -n 4
```

`-n` spreads the tests over that many processes. CI runs `-n auto`, one process per core; a
plain `pytest` stays sequential.

Coverage is printed in the terminal, uncovered lines under the `Missing` column.

### Test database

Tests run against a dedicated `mariam_test_db`, created on first run by `server/conftest.py`.
A parallel run gives each process its own, `mariam_test_db_gw0` and so on. Every table is
truncated before each test by an `autouse` fixture, so tests are isolated and order independent.

### Suites

One file per domain in `server/tests/`, grouped roughly as:

| Area | Files |
|---|---|
| Authentication and hardening | `test_auth_<module>.py` (one per module of `routes/auth/`), `test_user_<module>.py` (one per module of `routes/user/`), `test_crypto.py`, `test_hardening.py` |
| Site content | `test_site_settings.py`, `test_site_media.py`, `test_menus.py`, `test_categories.py`, `test_catalog.py`, `test_csv_import.py`, `test_news.py`, `test_closures.py`, `test_holidays.py` |
| Public surface | `test_public_resources.py`, `test_closed_days.py`, `test_push_subscriptions.py`, `test_notification_links.py` |
| Analytics | `test_analytics_stats.py`, `test_telemetry.py`, `test_votes.py` |
| Organization | `test_members.py`, `test_audit_access.py`, `test_org_catalog.py`, `test_alerts.py`, `test_email_digest.py` |
| Cross-cutting | `test_tenant_isolation.py`, `test_retention.py`, `test_storage.py` |

`test_tenant_isolation.py` is the one to extend whenever an endpoint is added: every route that
resolves a scope belongs there.

Passkey flows run against `tests/webauthn_authenticator.py`, a software authenticator that
answers the routes' options with genuine attestations and signed assertions, so the real
WebAuthn verification runs. `tests/auth_support.py` puts an account in the states the routes
branch on (TOTP enabled, passkey enrolled, reset link, confirmed session); `issue_session`
opens a session directly. A test that relies on a single-use token takes the `single_use`
fixture, which keeps the spent tokens in memory. A test that expects an email takes `smtp`, which records the messages instead of
sending them. A test that uploads an image takes `bucket`, which keeps what would be stored.

A sign-in hands its session over in a cookie. `get_token` and `session_tokens` take it out of
the test client and leave it without it: the tests speak through the `Authorization` header,
and a client left holding the cookies would turn its anonymous requests into sessions.

### Writing one

```python
from conftest import make_restaurant, make_user, get_token, auth_headers

class TestMyFeature:
    def test_nominal_case(self, app, client):
        make_restaurant(app)
        make_user(app)
        token = get_token(client)

        res = client.get('/v1/my-route', headers=auth_headers(token))

        assert res.status_code == 200
        assert 'expected_field' in res.get_json()
```

One test covers one behaviour. Use `pytest.skip('reason')` when a precondition is missing, never
`assert False`. Never depend on execution order.

## Frontend

| Tool | Role |
|---|---|
| vitest | Test runner |
| @testing-library/react | Component rendering |
| @testing-library/user-event | Interaction simulation |
| jsdom | Virtual DOM |
| @vitest/coverage-v8 | Coverage |

Declared under `devDependencies` in `client/package.json`.

### Running

```bash
cd client
bun run test            # single run, used by CI
bun run test:watch      # development
bun run test:coverage   # terminal table plus coverage/lcov.info
```

### Suites

| File | Covers |
|---|---|
| `__tests__/lib/date-utils.test.ts` | `parisToday()`, `addDays()` |
| `__tests__/lib/category-colors.test.ts` | `getCategoryColor()`, cyclic palette, named keys |
| `__tests__/features/catalog-rules.test.ts` | Catalogue rules |
| `__tests__/features/fuzzy.test.ts` | Typo-tolerant matching, mirroring the backend thresholds |

### Writing one

```typescript
import { describe, it, expect } from 'vitest';
import { myFunction } from '@/lib/my-lib';

describe('myFunction', () => {
  it('returns X for input Y', () => {
    expect(myFunction('Y')).toBe('X');
  });
});
```

For a component:

```typescript
import { render, screen } from '@testing-library/react';
import { MyComponent } from '@/components/MyComponent';

describe('MyComponent', () => {
  it('renders the title it is given', () => {
    render(<MyComponent title="My title" />);
    expect(screen.getByText('My title')).toBeDefined();
  });
});
```

Pure functions first: dates, colours, validation, matching. Components get smoke tests and the
accessibility cases that matter. Mock API calls on the module the code imports, such as
`vi.mock('@/lib/api/user')`.

### The built server

`bun run test:server` starts the built server against a stub API and checks what it answers:
security headers and policy, the public pages rendered with their title, dishes and JSON-LD,
redirections, 404 and 503. Run it after `bun run build`.

## End-to-end

Playwright drives Chromium against the built server and a real API, seeded with the demo
organization. The scenarios, in `client/e2e/`, read the public pages with and without JavaScript,
check that they hydrate without an error, and open the display screen and the dashboard. One flow
signs in with a password, enrols the passkey the account must have on a virtual authenticator of
Chrome, then signs in with it from the address field. It adds a passkey to the demo account, so it
runs once per freshly seeded database.

```bash
cd server && uv run flask db upgrade
uv run flask seed-demo --password e2e-demo-password
WEBAUTHN_RP_ID=localhost WEBAUTHN_ORIGIN=http://localhost:3000 uv run flask run --port 5000

cd client && bun run build
API_INTERNAL_URL=http://localhost:5000/v1 node server.js
bunx playwright install chromium   # once
E2E_PASSWORD=e2e-demo-password bunx playwright test
```

`E2E_PORT`, `E2E_SCHEME` and `E2E_API` point the tests at another server or API. Without
`E2E_PASSWORD`, the sign-in flow is skipped.

## API contract

`server/openapi.json` is the API's specification, and `client/src/lib/api/schema.gen.ts` the
types generated from it. After changing a route or a schema, write both again and commit them:

```bash
cd server && uv run flask openapi write openapi.json
cd client && bun run api:types
```

`tests/test_api_contract.py` fails on an operation that does not document what it answers.
Under `/v1/auth` and `/v1/user`, every test also holds each answer to the route's declared
responses: a status the route answers without declaring it fails the test, as does a body
that strays from its schema (`documented_auth_responses`, `server/conftest.py`).

## CI

Two workflows guard `main`. Each ends with a job that sums up the others, and that job is the
check a pull request needs to merge.

| Workflow | Required check | What it runs |
|---|---|---|
| [`quality.yml`](../.github/workflows/quality.yml) | `CI result` | ruff, mypy and pytest for `server/`; ESLint, Prettier, Vitest, the build and Playwright for `client/`; the API contract; the production images, built without being published; ShellCheck, then the backup and proxy images against throwaway services |
| [`security.yml`](../.github/workflows/security.yml) | `Security result` | `uv audit` and `bun audit`; Trivy on the images' system packages; ZAP's active scan of the API |

What runs depends on the event and on the paths a change touches:

| Event | Quality | Security |
|---|---|---|
| Pull request | the jobs whose paths changed | an audit when its manifest or lockfile changed, the image scan when a `Dockerfile` did, the API scan when `deploy/zap/` did |
| Push to `main`, through [`delivery.yml`](../.github/workflows/delivery.yml) | the jobs whose paths changed since the previous commit | none |
| Version tag, the release gate | everything except the image builds, which the delivery workflow does | none |
| Manual run from the Actions tab | everything | everything |
| Weekly, Monday at 06:17 UTC | none | everything, on the images production runs |

- **Backend jobs** follow `server/`.
- **Frontend jobs** follow `client/` and `.editorconfig`, which Prettier reads.
- **The end-to-end and API contract jobs** follow `server/` and `client/`.
- **Image builds** follow the packaging files: `Dockerfile.prod`, the backend's entrypoint, the frontend's `server.js`, `.dockerignore`, the manifest and the lockfile.
- **Backup and proxy jobs** follow `deploy/backup/` with `deploy/scripts/`, and `deploy/nginx/`.

After each deploy, the delivery workflow runs `deploy/scripts/smoke-test.sh BASE_URL VERSION`: it waits
until `/health` reports the version and `/health/ready` answers `ready`, then checks the home page
and the API for that host. It runs by hand too, after any deploy.

Then `deploy/scripts/baseline-scan.sh BASE_URL` runs ZAP's passive scan, which fails on a missing
security header (`deploy/zap/baseline.conf`). Each week, `deploy/scripts/api-scan.sh` runs ZAP's
active scan of the API, from its OpenAPI description, against a throwaway stack seeded with
`flask seed-demo`; it fails on an injection (`deploy/zap/api.conf`). CI logs are public, so both
name rules, never URLs; set `REPORT_DIR` to a directory when running one by hand for the full report.
- A change to a workflow runs everything that workflow holds.
- `docs/`, the rest of `deploy/` and the other root files run nothing.

**A green check can mean skipped.** A skipped job was not needed; it did not pass. The summary of
each workflow's *Detect changes* job lists what ran, what was skipped, and which paths decide it.

The required checks are not strict: a pull request does not have to catch up with `main` before
merging, so its checks may have run against an older `main`. Two layers catch what two merges
break together:

- the run on `main` after each merge reports it;
- the release gate runs everything before an image is published.

[`scorecard.yml`](../.github/workflows/scorecard.yml) publishes the OpenSSF Scorecard of the
repository at each push to `main` and weekly; it guards no merge.
