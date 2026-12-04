# API reference

Base URL: `http://localhost:8000` by default. JSON uses camelCase, timestamps are ISO 8601 in UTC. Interactive
documentation is served at `/docs` while the server runs.

## Authentication

Every `/api/v1/*` request needs an `X-Device-Key` header: 32 to 128 characters from `A-Z a-z 0-9 _ -`. The web
app generates one random 43-character key per browser and stores it locally. The server stores only the SHA-256
hash, creates the device on first use, and never returns the key. Treat the key like a password.

## Endpoints

| Method | Path | Purpose | Success |
|---|---|---|---|
| GET | `/health` | Server and database status | 200, or 503 if the database is down |
| GET | `/api/v1/workspaces` | List summaries, newest change first | 200 |
| POST | `/api/v1/workspaces` | Create `{ name, payload }` | 201 |
| GET | `/api/v1/workspaces/{id}` | Full workspace including payload | 200 |
| PATCH | `/api/v1/workspaces/{id}` | `{ baseRevision, name?, payload? }`, at least one change | 200 |
| DELETE | `/api/v1/workspaces/{id}` | Delete | 204 |
| GET | `/api/v1/settings` | Read synced settings | 200, or 404 `no_settings` |
| PUT | `/api/v1/settings` | `{ baseRevision, data }` (0 means nothing saved yet) | 200 |
| DELETE | `/api/v1/account` | Erase everything stored for this device | 204 |

Another device's workspace looks exactly like one that does not exist (404).

## Workspace payload

```json
{
  "schemaVersion": 1,
  "objects": [
    {
      "modelId": "single-cylinder-engine",
      "position": [0, 0.8, 0],
      "quaternion": [0, 0, 0, 1],
      "scale": 1,
      "exploded": false,
      "explode": { "mode": "authored", "axis": "y", "spread": 1 }
    }
  ]
}
```

A workspace response contains `id`, `name`, `revision`, `objectCount`, `createdAt`, `updatedAt` and `payload`
(summaries omit `payload`). Unknown fields are dropped, not stored.

## Settings document

`data` must be an object with `"version": 1` and at most 16 KB. The web app sends `camera`, `gesture`,
`graphics`, `input` and `ui` sections, and clamps every field itself on load. The camera device id is never
uploaded.

## Limits

| Item | Limit |
|---|---|
| Workspace name | 1 to 80 characters, trimmed, no control characters, unique per device |
| Objects per workspace | 24 |
| Coordinates | -50 to 50 |
| Scale | 0.05 to 20 |
| Explode spread | 0.25 to 2.5 |
| Quaternion | Unit length (within 5%) |
| Workspaces per device | 50 (configurable) |
| Request body | 262,144 bytes (configurable) |
| Settings | 16,384 bytes |

## Errors

Every failure has the same shape:

```json
{ "error": { "code": "name_taken", "message": "You already have a workspace with that name.", "details": [] } }
```

| Status | Code | Meaning |
|---|---|---|
| 401 | `invalid_device_key` | Missing or malformed `X-Device-Key` |
| 404 | `not_found`, `no_settings` | No such workspace, or no settings saved |
| 409 | `revision_conflict` | `baseRevision` is stale: someone else saved first |
| 409 | `name_taken` | Another workspace on this device has that name |
| 409 | `limit_reached` | Too many workspaces |
| 413 | `payload_too_large` | Body exceeds the limit |
| 422 | `validation_error` | Invalid input. `details` lists `{ path, message }` for each problem |
| 500 | `internal_error` | Unexpected server error (logged, not detailed to the client) |

## Concurrency

Workspaces and settings carry a `revision`. An update must send the revision it was based on; if it no longer
matches, the server answers `revision_conflict` and changes nothing. The database also protects against two
saves racing each other. The client then asks the user to reload instead of overwriting.

## Example (PowerShell)

```powershell
$h = @{ "X-Device-Key" = ("a" * 43) }
Invoke-RestMethod http://localhost:8000/health
$body = '{"name":"Test","payload":{"schemaVersion":1,"objects":[]}}'
Invoke-RestMethod http://localhost:8000/api/v1/workspaces -Method Post -Headers $h -ContentType 'application/json' -Body $body
Invoke-RestMethod http://localhost:8000/api/v1/workspaces -Headers $h
```

## Configuration

| Variable | Default | Meaning |
|---|---|---|
| `AETHER_DATABASE_URL` | `sqlite:///./aether.db` | Database. PostgreSQL: `postgresql+psycopg://user:pass@host:5432/db` |
| `AETHER_CORS_ORIGINS` | localhost:5173, 127.0.0.1:5173, `app://aether` | JSON list of allowed browser origins |
| `AETHER_AUTO_CREATE_TABLES` | `true` | Create tables at startup. Set `false` in production and use migrations |
| `AETHER_MAX_WORKSPACES_PER_USER` | `50` | Per-device workspace limit |
| `AETHER_MAX_BODY_BYTES` | `262144` | Request size limit (checked from `Content-Length`) |

## Migrations

```powershell
cd backend
alembic upgrade head                                   # apply
alembic revision --autogenerate -m "describe change"   # after changing a model, then review the file
```

A test fails if the models and the migrations disagree. Delete a development `aether.db` made by
`create_all` before running migrations on it, or run `alembic stamp head` once.