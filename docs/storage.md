# Replay storage

The API accepts files for the authenticated player's own completed, synced
matches. Compose starts a loopback-only MinIO service and creates a private
bucket before starting the API. The two Compose files are alternatives; use
`MINIO_PORT` to change the host port if needed. Local credentials are for
development only. Use URL-safe overrides in the root `.env` for bucket setup.

For a host-run API, configure the S3 variables in `apps/api/.env.example`. For
deployment use a private S3-compatible bucket, an HTTPS endpoint if overriding
AWS, and a dedicated least-privilege identity. Set `S3_BUCKET` to enable
storage; leaving it unset returns 503 for replay endpoints. Set both explicit
credential variables or use the SDK's provider chain.

## HTTP contract

Use the existing API authentication header. `gameId` is the full Match-V5
identifier (e.g. `EUW1_42`), not a path.

- `PUT /replays/:gameId/rofl`, `PUT /replays/:gameId/json` and
  `PUT /replays/:gameId/parsed` accept raw `application/octet-stream` with
  `Content-Length`. Limits are 100 MB, 8 MB and 20 MB respectively. The ROFL
  signature is checked before storage. JSON must be a Live Client Data capture
  with the matching numeric `gameId`; parsed JSON must satisfy the canonical
  parsed replay contract and have the exact string `matchId`.
- A successful PUT returns 204. Retrying a valid upload to the same match
  and kind returns 204 without replacing the first upload. The backend uses
  conditional creation (`If-None-Match: *`), including across API instances.
- `GET /replays/:gameId` returns `{ gameId, files: { rofl, json, parsed } }`
  with a boolean for each file. An unowned or unsynced match returns 404.

Objects are keyed by authenticated user, match and file kind. No public
storage URLs or stored bytes are returned. This slice does not decode `.rofl` gameplay packets or run automatic deletion;
see [retention policy](rofl-retention.md) and [replay fragments](replay-clips.md).
