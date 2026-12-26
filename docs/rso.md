# Riot Sign-On and browser sessions

Rifter web users authenticate with Riot Sign-On (RSO). The API owns the OAuth
client secret and exchanges the authorization code; the browser receives only
an opaque Rifter session cookie.

## Flow

1. The web shell links to `GET /auth/rso/login` on the API.
2. The API creates a random single-use state row in PostgreSQL and redirects to
   `https://auth.riotgames.com/authorize` with `response_type=code` and
   `scope=openid`.
3. Riot redirects back to `GET /auth/rso/callback` with `code` and `state`.
4. The API consumes the state atomically. Expired, unknown, or replayed state
   is rejected before any Riot token call.
5. The API exchanges the code at `https://auth.riotgames.com/token` with HTTP
   Basic client authentication, then reads the player's identity from
   `GET /riot/account/v1/accounts/me` on the configured regional route.
6. The API stores only `sha256(sessionToken)` plus the player's puuid in
   PostgreSQL and redirects to the configured web URL with a session cookie.

The flow intentionally does not request `offline_access`: Rifter identifies
the user at sign-in and does not need Riot access after the browser session
expires.

## Endpoints

| Endpoint                          | Auth                 | Purpose                                             |
| --------------------------------- | -------------------- | --------------------------------------------------- |
| `GET /auth/rso/login`             | public               | Start the Riot redirect                             |
| `GET /auth/rso/callback`          | public               | Complete OAuth and set the session cookie           |
| `GET /auth/me`                    | bearer/session       | Return the resolved player identity                 |
| `POST /auth/logout`               | bearer/session       | Delete the server-side session and expire cookie    |
| `GET/POST /auth/staging/reviewer` | public, staging-only | Exchange a private reviewer code for a demo session |

## Cookie and session properties

- Cookie name: `rifter_session`.
- `HttpOnly`; JavaScript cannot read it.
- `Secure` in production.
- `SameSite=Strict`; deploy web and API under the same site (for example
  `app.example.com` and `api.example.com`) so credentialed API requests remain
  same-site.
- Random 256-bit opaque token; only its SHA-256 hash is stored. A database
  read cannot be replayed as a cookie.
- Server-side expiry defaults to 30 days (`RSO_SESSION_TTL_HOURS`, maximum 90
  days). `last_seen_at` is diagnostic only; it does not extend the session.
- OAuth state expires after 10 minutes and is single-use.

The existing `X-Rifter-Token` shared bearer remains the machine/development
credential. It must not be shipped in a public web bundle. Production web
traffic uses the session cookie instead; CORS is origin-allowlisted and
credentialed.

## Private staging reviewer access

`STAGING_REVIEWER_CODE` plus `STAGING_REVIEWER_REDIRECT_URL` enables a narrow
staging-only sign-in form at `/auth/staging/reviewer`. It exists so a Riot
reviewer can inspect a private deterministic demo before RSO approval; it is
not account registration, not e-mail/password auth, and not a production
substitute for RSO. The code must be independent, high-entropy, and rotated
after review. Rotation prevents new sign-ins; revoke already minted reviewer
sessions as documented in `docs/staging.md`. Successful sign-in creates an opaque
read-only server-side session bound to the sanitized fixture owner used by the
staging seed. The endpoint is throttled. When either configuration value is
missing, GET returns 404 and POST fails generically with 401. When RSO is not
configured but reviewer access is, `/auth/rso/login` redirects to the reviewer
form so the existing sign-in link remains usable in the private demo.
See `docs/staging.md` before using it.

## Configuration

Set all four OAuth values or none:

```bash
RSO_CLIENT_ID=...
RSO_CLIENT_SECRET=...
RSO_REDIRECT_URI=https://api.example.com/auth/rso/callback
RSO_POST_LOGIN_REDIRECT=https://app.example.com/
RSO_SESSION_TTL_HOURS=720
```

Production redirect URLs must use HTTPS. Never commit the client secret. Rotate
it immediately if it appears in logs, a bundle, screenshots, or a chat transcript.

## Riot product registration checklist

Repository code cannot complete the portal-side registration. Before public
production use, the product owner must:

1. Sign in to the Riot Developer Portal with the product-owner account.
2. Register the Rifter product and accurately describe post-game coaching.
3. Add the production RSO redirect URI exactly as configured in
   `RSO_REDIRECT_URI`.
4. Copy the issued RSO client ID/secret into the deployment secret store.
5. Request/use a production Riot API key; do not ship a 24-hour development key.
6. Use the private staging/evidence package in `docs/staging.md` and
   `docs/riot-review/README.md` to demonstrate the product flow.
7. Confirm the displayed Riot legal notice and data usage remain compliant
   with current Riot policies.
8. Keep player opt-in explicit: no background collection for players who have
   not signed in, no replay library for other players' games, no live advice.

Until those external steps are complete, RSO can be implemented and tested
with mock upstream responses, but the public production login cannot honestly
be marked operational.

## Failure behavior

- Missing RSO configuration: `/auth/rso/login` returns `RSO_NOT_CONFIGURED`
  (503), while other API authentication paths continue to work.
- Invalid/expired/replayed state: `RSO_INVALID_STATE` (401).
- Riot token/account upstream failure: `RSO_UPSTREAM` (502). Upstream response
  bodies and OAuth secrets are not copied into API errors.
