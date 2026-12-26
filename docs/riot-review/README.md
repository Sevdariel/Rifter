# Riot review evidence package

This directory contains the operator-facing package for a private Riot product
review. Complete the legal templates before publishing staging; do not send Riot
any secrets, API keys, session cookies, or player-private data.

## Reviewer access instructions

1. Open the reviewer entry URL supplied by the operator, normally
   `https://api.<staging-domain>/auth/staging/reviewer`.
2. Enter the reviewer access code supplied separately by the operator.
3. The browser is redirected to the staging web app with a short-lived,
   opaque demo session.
4. Open **Matches**, select one of the seeded matches, then open its analysis
   report and coached moments.
5. Review the public legal pages at `/legal/terms.html` and
   `/legal/privacy.html` on the web domain.

The demo is pre-seeded with sanitized and match-ID-anonymized fixtures. It does not require the
reviewer to own a League account, does not ask for e-mail or a password, and
does not use live Riot API calls or a live LLM.

## Product flow demonstrated

| Flow                   | Evidence in staging                                                                                               |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Access control         | Reviewer code is exchanged for an opaque read-only server-side session; production target is RSO OAuth.           |
| Match history          | Seeded `/matches` data scoped to the demo identity.                                                               |
| Post-game analysis     | Stored report contract, summary, priorities, timestamps, mistakes, and fixes.                                     |
| Data tier transparency | Reports are explicitly `basic` because no parsed replay is fabricated.                                            |
| Compliance boundary    | No live advice, hidden information, input automation, opponent scouting, or public replay library.                |
| Operational security   | Private ingress, no machine token in the web bundle, private DB/object storage, hidden metrics, security headers. |

## Production architecture statement

In production, players authenticate with Riot Sign-On. The backend exchanges
the OAuth code server-side, identifies the player's own PUUID, creates an opaque
session cookie, and scopes every match/report/replay read and write to that
PUUID. The desktop app captures only the player's own live data and uploads it
only after explicit opt-in configuration. Analysis is produced after the game,
not during live play.

## Compliance matrix

| Requirement               | Current evidence                                                                           |
| ------------------------- | ------------------------------------------------------------------------------------------ |
| Play first, analyze after | Analysis endpoints operate on completed Match-V5/replay data; no in-game advice UI exists. |
| No hidden information     | Live capture uses the player's own visible Live Client Data; analysis is post-game.        |
| No opponent scouting      | Match and report APIs are scoped to the authenticated player's own PUUID.                  |
| No input automation       | Desktop code has no input-injection or game-process modification path.                     |
| Player consent            | Production uses RSO; desktop sync/upload is explicit opt-in configuration.                 |
| Secrets server-side       | Riot/LLM/RSO secrets are backend-only; web runtime config carries no machine token.        |
| Replay privacy            | Replay objects are private, server-generated keys, and scoped to the owning player.        |
| Rate limits               | Riot client handles `429`/`Retry-After`; deployment docs forbid key rotation/evasion.      |

## Operator checklist before submission

- [ ] Staging is deployed according to `docs/staging.md`.
- [ ] `node scripts/check-staging-package.mjs` passes on the host checkout.
- [ ] Legal pages are completed with accurate operator/contact/retention data.
- [ ] Reviewer entry URL and code were sent through separate private channels.
- [ ] Screenshots or a short current video of match list → report → moment are attached to the Riot application.
- [ ] The application text states clearly that staging is a private deterministic demo and production login is RSO.
- [ ] No Riot key, RSO secret, reviewer code, session cookie, or real player-private identity appears in the submission.

## Templates

`templates/terms.html` and `templates/privacy.html` are starting points only.
They must be completed by the operator and are not legal advice.
