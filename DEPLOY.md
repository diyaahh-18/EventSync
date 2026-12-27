# EventSync deployment and recovery

## Vercel preview

The Vercel configuration builds a static site from `vercel-site/build.mjs`.
It includes the interactive Pulse Fest demo and a text invite checker that
runs entirely in the browser. Run `npm ci --ignore-scripts` followed by
`node vercel-site/build.mjs` to generate `vercel-site/dist`.

Set `SITE_ORIGIN` to the public HTTPS origin if you use a different domain.
After building, run `python vercel-site/test_ui.py` with the Playwright
prerequisites in [Operations](OPERATIONS.md). It starts a temporary loopback
server and checks both the content and the interactive flows.

The preview does not provide accounts, persistent Irys history, poster
uploads, or live sharing. The full organizer workspace still requires the
persistent Node deployment described below. The Vercel build leaves the
local server and Docker workflow unchanged.

This package starts with empty storage. It excludes preview credentials, accounts, approvals and private posters. The private preview and the synthetic Pulse Fest replica are separate from this deployment. No DNS changes, audience changes or public deployment are part of preparing these files.

## Private preflight

Use Node 24, npm, Bash, tar, gzip, Docker Engine and Docker Compose v2. Install the browser prerequisites from [Operations](OPERATIONS.md) for the full suite. Run from the project root.

```sh
npm ci --ignore-scripts
npm run build
npm run lint
DATA_DIR=$(mktemp -d) DECODE_QR=1 npm run verify
docker compose --env-file deploy.env.example config -q
docker build -t eventsync:release .
```

Compose validation checks interpolation and syntax. The example placeholders deliberately fail application startup. Do not print the expanded production configuration to CI logs.

## Configure the future host

1. Prepare one Linux host with durable storage, encrypted disks and a restricted operator account. Run one application replica per volume. Back up the encryption key in a separate secret store. Restrict direct access to the Docker daemon.
2. Copy `deploy.env.example` to `.env.production` with permissions 0600. Supply a bare production domain, a monitored support address and a Google OAuth **Web application** client ID. Generate each of BACKUP_KEY and METRICS_TOKEN independently using `openssl rand -hex 32`. Keep them out of source control. No Google client secret is used.
3. Register the exact HTTPS origin in Google Auth Platform. Keep the app in testing until the consent screen, domain ownership, terms, privacy policy and support details are reviewed. Test with two authorized Google users in separate browsers. Check login, ownership isolation, logout and re-login. Move the audience to production only after approval and complete any verification required by Google.
4. Compose uses ACCESS_MODE=personal. The seeded examples are readable, Judge Demo is session-specific, and each private event requires its creator’s session. Local password registration remains available. If access must be invite-only, use a separate access policy or the optional organizer gate in [Operations](OPERATIONS.md) before exposing the service.
5. Use the supplied Caddy configuration only on a host authorized to accept public traffic. It terminates TLS and rewrites X-Real-IP. Keep the Node port inaccessible from outside this isolated network. Do not enable TRUST_PROXY if untrusted clients can reach Node directly.

## Only after launch approval

Provision DNS, inbound 80 and 443, outbound HTTPS for Google public keys and ACME, and persistent volumes. Run `docker compose --env-file .env.production up -d --build` on that host. Verify HTTPS, /api/health and the support contact. Check signs of startup failure with `docker compose --env-file .env.production logs --tail=50 app`. Do not remove volumes during an upgrade.

Use disposable events to test all four cards. Explicitly enable one attendee link. Scan the printed QR on a signed-out phone, confirm the venue changes at the same URL, revoke it and check the previous link returns 404. An archived event needs a new link even after restoration. QR URLs are bearer links. Offline QR copies contain plain text and cannot be recalled.

## Monitoring and backups

- Probe GET /api/health every minute. Three consecutive failures, restart loops or disk space below 20% warrant operator attention. Health checks include the local Blackboard reader.
- GET /api/metrics requires an Authorization header containing Bearer followed by the metrics token. Keep the token in the monitor's secret store. Poll request, server error, rate-limit, UI failure and backup counters. They reset on restart. Investigate new backup failures immediately and a missing or stale successful backup after 25 hours. Correlate server errors using the X-Request-ID response header and structured logs. No external notification destination is configured.
- With BACKUP_DIR configured, the server schedules an encrypted snapshot 30 seconds after startup and every 24 hours after startup. It waits for writes to finish and briefly returns 503 with Retry-After for new POSTs during a snapshot. Reads remain available. BACKUP_KEEP defaults to 14 successful snapshots. A restart also consumes one slot. Snapshot files contain account hashes, the owner index, board pointers, private posters and local MCP records. Configuration, encryption keys, sessions and signing keys are excluded.
- Export the encrypted files from the snapshots volume to separate restricted storage after each successful backup. A second volume on the same host cannot protect against host loss. Keep the matching keys separately, retain older keys during rotation and test a restore regularly. Archive and revocation do not erase history.

## Recovery drill

Use a trusted snapshot and a new, empty location on a restricted host. Set BACKUP_KEY in the recovery shell using the operator secret store. The restore command validates the authentication tag before extraction and refuses existing destinations. Use an absolute path. Never extract over a running service.

```sh
umask 077
work=$(mktemp -d)
NODE_ENV=development node backups.mjs restore "$SNAPSHOT_FILE" "$work/recovered"
DATA_DIR="$work/recovered" NODE_ENV=development node board.mjs "$BOARD_ID" >/dev/null
DATA_DIR="$work/recovered" HOST=127.0.0.1 PORT=4199 NODE_ENV=development node startup.mjs
```

Verify owner login, poster retrieval, the latest approval and stored checks on localhost. Stop the drill process. To cut over, stop the production writer, keep the existing volume for rollback and copy the complete restored directory including dotfiles into a new volume owned by the container's node user. Point the app mount at that volume and start one instance. Recheck attendee access before opening traffic because a snapshot may predate later revocations. On failure, stop the writer and return to the previous matching image and volume.
