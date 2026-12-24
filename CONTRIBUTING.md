# Contributing

## Requirements

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) 4.x or later
- [Bun](https://bun.sh/) 1.x or later
- [Node.js](https://nodejs.org/) 22 or later, to build or serve the client outside Docker
- Git 2.x or later

## Development setup

```bash
git clone https://github.com/Tezay/mariam
cd mariam
mkdir -p certs && mkcert -install && mkcert -key-file certs/dev-key.pem -cert-file certs/dev.pem localhost
docker compose up -d --build
make db-upgrade   # the development server does not migrate on start
make db-demo      # optional: a demo site, its admin and a week of menus
curl http://localhost:5000/health
```

| Service | Address | Credentials |
|---|---|---|
| Frontend | https://localhost:5173 | |
| Backend API | http://localhost:5000 · docs at `/v1/docs` | |
| MinIO console | http://localhost:9001 | `mariam_minio` / `mariam_minio_secret` |
| PostgreSQL | localhost:5432 | `mariam` / `mariam_secret` / `mariam_db` |

## Repository layout

```
server/   Flask 3 backend (uv, pyproject.toml, Alembic)
client/   React 19 + Vite + Tailwind + shadcn/ui (Bun)
deploy/   Production Docker Compose and Nginx
docs/     Technical documentation
```

## Branches

```
feature/short-name     new functionality
fix/short-name         bug fix
chore/short-name       maintenance (dependencies, CI, configuration)
```

Never commit to `main` directly.

## Commits

Conventional Commits, `type(scope): short description`.

| Type | Use |
|---|---|
| `feat` | New functionality |
| `fix` | Bug fix |
| `chore` | Maintenance, dependencies, CI |
| `docs` | Documentation only |
| `refactor` | Behaviour-preserving restructuring |
| `test` | Tests added or changed |

```
feat(menu): add weekly menu PDF export
fix(auth): correct the session timeout
chore(deps): update Flask to 3.1.3
```

## Tests

```bash
docker compose exec backend uv run pytest
cd client && bun run test
```

See [docs/TESTING.md](docs/TESTING.md) for the full picture.

## Lint

```bash
docker compose exec backend uv run ruff check app/
cd client && bun run lint && bun run format:check
```

## Migrations

Any SQLAlchemy model change requires an Alembic migration. Review the generated file before
applying it, and make sure `downgrade()` is the exact inverse of `upgrade()`.

```bash
docker compose exec backend flask db migrate -m "short description"
docker compose exec backend flask db upgrade
```

## Pull requests

1. Branch from `main`
2. Implement the change
3. Make sure tests and lint pass
4. Update `CHANGELOG.md` under `[Unreleased]` (Keep a Changelog format)
5. Open a pull request against `main`
6. Address review comments before merging

The pull request template asks for a summary, the changes under the headings of
`CHANGELOG.md`, and how they were tested.

`main` takes no direct push. A pull request merges by squash once the `CI result` and
`Security result` checks pass: its title becomes the commit on `main`, so it follows the commit
convention above. [docs/TESTING.md](docs/TESTING.md#ci) says what runs for which change.

A workflow names an action by its full commit SHA, with the version in a comment
(`actions/checkout@<sha> # v7.0.1`), and a Dockerfile names its base image by digest; Dependabot
moves both.
