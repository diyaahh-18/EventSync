# EventSync deployment and recovery

## Vercel preview

Vercel builds the public pages and runs a serverless API for configured projects.
It includes the interactive Pulse Fest demo and a text invite checker that
runs entirely in the browser. Run `npm ci --ignore-scripts` followed by
`npm run build && node vercel-site/build.mjs` to generate `vercel-site/dist`.

Set `SITE_ORIGIN` to the public HTTPS origin if you use a different domain.
After building, run `python vercel-site/test_ui.py` with the Playwright
prerequisites in [Operations](OPERATIONS.md). It starts a temporary loopback
server and checks both the content and the interactive flows.

### Optional hosted sign-in with Supabase

The public demo and browser-only checker run without credentials. Adding the
following configuration enables the private workspace at `/workspace`.

1. Create a **dedicated** Supabase Free project. Use the SQL Editor to run
   [hosted/schema.sql](hosted/schema.sql) once. It creates the boards table
   and a private poster bucket. Run [hosted/restore.sql](hosted/restore.sql) next to add demo isolation, sharing and archive support. Apply [hosted/guard.sql](hosted/guard.sql) before deploying the API, including on existing installations. It adds the service-only request and session guard. Do not add public Storage policies.
2. Under Authentication, enable Email and set Site URL to
   `https://eventsync-snowy.vercel.app/workspace` or your equivalent.
   Allow the exact HTTPS workspace URL as a redirect. Keep the password recovery template link set to `{{ .ConfirmationURL }}`. The browser clears recovery fragments before rendering the new password form. Open the link promptly and finish within 15 minutes. Configure SMTP before inviting external users. The default email service
   restricts delivery to authorized project team addresses.
3. If you connected Supabase through Vercel Marketplace, EventSync also
   recognizes the integration’s `SUPABASE_ANON_KEY` and
   `SUPABASE_SERVICE_ROLE_KEY`. Check that they belong to this project.
   Otherwise, in Vercel → EventSync → Settings → Environment Variables, add
   `SUPABASE_URL` (project HTTPS origin without a trailing slash),
   `SUPABASE_PUBLISHABLE_KEY` (sb_publishable_…) and
   `SUPABASE_SECRET_KEY` (sb_secret_…, mark Sensitive) for Production.
   Get both keys from Supabase project settings. Never commit them or put
   them in browser code. Keep production secrets out of preview deployments.
4. Redeploy the main branch. Open the homepage and choose **Sign in**.
   Register a test address, confirm it, create a synthetic event and upload a
   test poster. Reopen it after signing out and signing back in. Check with a
   second account that the first event is absent and its URL returns 404.

Hosted accounts use email and password. Local username accounts and data stay
separate. Supabase verifies the user on each request. Only the server can
access the database and private bucket. The function scopes reads and writes
to the verified user ID and conditionally updates the previous revision.
Each read restores a private snapshot into a temporary directory and runs the
official Blackboard MCP. A failure returns an error instead of a successful
verification. The public demo remains synthetic. The four-channel dashboard is at `/checker`, the quick text tool at
`/invite`, guided scenarios at `/organizer#judge`, and the comparison studio
at `/studio`. Demo boards are scoped to a secure browser cookie. They expire
after 24 hours of inactivity or one hour for guided runs. Expired rows are
removed on subsequent demo creation. Personal events persist independently.
Sharing requires explicit opt-in. The public API reads only the approved
projection, committed alongside the snapshot and removed upon revocation or
archive. The proof stages the saved MCP file before launching an independent
reader with only its board ID.

Run `node hosted/test.mjs` to check the API with a simulated Supabase HTTP
service and the real MCP. This does not test a live database or email delivery.
The hosted version has a 2 MiB poster limit and a snapshot size guard.
Hashed per-minute counters are shared across functions. Monitor project usage and configure
provider limits before inviting a large audience. Ensure backups and review
orphaned poster objects after interrupted uploads. Free quotas can change.

## Standalone Node deployment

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
2. Copy `deploy.env.example` to `.env.production` with permissions 0600. Supply a bare production domain and a monitored support address. Generate each of BACKUP_KEY and METRICS_TOKEN independently using `openssl rand -hex 32`. Keep them out of source control.
3. Register two test accounts with distinct usernames and passwords in separate browsers. Check login, ownership isolation, logout and re-login.
4. Compose uses ACCESS_MODE=personal. The seeded examples are readable, Judge Demo is session-specific, and each private event requires its creator’s session. Local password registration remains available. If access must be invite-only, use a separate access policy or the optional organizer gate in [Operations](OPERATIONS.md) before exposing the service.
5. Use the supplied Caddy configuration only on a host authorized to accept public traffic. It terminates TLS and rewrites X-Real-IP. Keep the Node port inaccessible from outside this isolated network. Do not enable TRUST_PROXY if untrusted clients can reach Node directly.

## Only after launch approval

Provision DNS, inbound 80 and 443, outbound HTTPS for ACME, and persistent volumes. Run `docker compose --env-file .env.production up -d --build` on that host. Verify HTTPS, /api/health and the support contact. Check signs of startup failure with `docker compose --env-file .env.production logs --tail=50 app`. Do not remove volumes during an upgrade.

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

### Email verification codes

Keep email confirmation enabled. In Supabase Authentication → Emails →
Confirm signup, set the subject to **Your EventSync verification code** and
replace the body with [the email template](hosted/confirm-email.html).
Save it before testing with a new account. The app accepts 6–10 digits,
including leading zeros. Set the Site URL to the deployed workspace as
described above for any remaining link flows. The email sender name and
address require custom SMTP with an authorized sender. The template only
controls the message. Keep SMTP credentials in Supabase.
