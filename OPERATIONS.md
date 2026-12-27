# EventSync

A pre-send announcement checker for the IRYS Prove & Build engineering challenge. TechSpark Summit and Pulse Fest use synthetic announcements across five channels. This app never sends or publishes an announcement.

## Workspace

The interactive homepage at / lets visitors move Pulse Fest from North Lawn to Central Arena. **Move to Central Arena** creates a session-scoped synthetic Irys board and approves the move. **Fix all four** corrects the four demo copies. **Test the old invite** records an outdated WhatsApp forward, then starts a fresh process to recover the approval by board ID. The proof appears only if the recovered state matches and the old forward conflicts. Reset returns the page to its initial example. The next run creates a separate board. No personal events or shared Pulse Fest records are changed.

See /about for the approval and privacy model. The workspace at /checker opens Pulse Fest on a fresh tab. Use /#demo for the isolated proof and /#brief for the campus pilot. Review changes compares the four local copies in place. Use /#review to open it directly. The standalone workspace remains available at /studio. TechSpark and Pulse Fest are shared synthetic boards. Personal production mode keeps these examples read-only. Do not enter private information in either. The event selector also lists your account’s private boards. Use Account and tools for authentication, event creation, local OCR, the ZIP correction pack and an isolated judge demo.

The Irys diagram shows checks of four saved copies against the organizer’s approved record. A pulse represents a comparison. Green means verified and red means outdated. The animation runs after a confirmed detail change, in the short judge demo and in the guided scenarios at /organizer. Skip animation or enable reduced motion to bypass the scan animation. Scanning one message or poster shows a single connection. These checks run locally.

Confirm edits to the master record, review channel differences, then copy or download the corrected version. For synthetic boards, a local correction records a new entry on the Irys board. It never pushes to external platforms. Times use India Standard Time (UTC+05:30). Calendar downloads provide a one-hour slot. The map link sends the venue to Google Maps only when clicked.

Public Pulse Fest replication is disabled by default. The optional legacy synthetic preview replica requires preview mode, its dedicated signing key, an HTTPS host in SYNTHETIC_PULSE_ORIGIN and explicit PUBLISH_SYNTHETIC_PULSE=1. Keep this unset for private review. The pack includes no key. Older links and previously shared content on other hosts have their own lifecycle.

For all events by default in the private Cloud preview, new QR codes contain the event name, venue, ISO date and time in IST as plain text. Use a QR reader that displays text. Codes printed before this change still point to the restricted URL and need replacing. Download a fresh copy after each approval. Offline codes cannot be revoked once distributed. Set OFFLINE_QR=1 to use this mode elsewhere. The hosted attendee page is separate and still requires preview access.

With a public production origin and OFFLINE_QR=0, codes contain the live attendee URL. Live QR links for private events require owner opt-in. Anyone with a live link and access to the host can read the name, date, time, venue and approval timestamp without an EventSync account. QR URLs have no scheduled expiry. Keep PUBLIC_ORIGIN reachable and stable. Revocation invalidates old links. Archive invalidates the old link permanently. Re-enable sharing to issue a fresh link after restoring. The Cloud preview remains owner-only. The attendee page refreshes every 30 seconds while visible, on return to the page and on demand. Attendee OCR runs in the browser.

The workspace reads the official local Blackboard MCP. A server-computed SHA-256 fingerprint covers the board ID and latest approval. This is a content identifier, not an on-chain receipt or independent tamper-proof guarantee. Preserve .board.tech with the other data. Use npm run build after editing ui/ and before packaging the image. The server serves dist/ without a development bundler.

## Local setup

Use Node 24 with npm and Bash on Linux, macOS or WSL. Run these commands from this directory.

```sh
npm ci --ignore-scripts
npm run build
npm start
```

Visit http://127.0.0.1:4173. Pulse Fest is shared with everyone who can reach the app. Private events require a personal account. Keep it local. The optional development flag --preview additionally listens on 3000 for the owner-only Cloud preview behind the platform access gate. Never forward that flag to an untrusted network.

### Check the four announcements

Open a personal event. Its four cards start **Unchecked** unless you supplied an event poster at creation. Upload the Instagram artwork, then paste the actual website wording, WhatsApp message and email separately. Click **Save check** to attach the detected fields to that channel. A draft in the general checker stays separate.

Include a labeled venue, a date with a four-digit year and one start time in IST. The browser extracts evidence and the server normalizes the fragments against the current Blackboard approval. **Verified** means all three extracted values match. **Outdated** means a recognized detail conflicts. **Needs review** means the evidence is incomplete or ambiguous, or comes from a legacy manual entry. Check OCR and the detected fields before saving. A saved check stores only the event fragments, source, time, actor and any resized poster. Full message bodies and raw OCR stay in the browser.

Edit the approved schedule and confirm to recompute every status. Each verified channel contributes 25 percentage points. Use **Review changes** to see the differences. Recheck revised source material to clear a conflict. The system cannot confirm that content was actually published, authenticate its origin, or monitor external accounts. The server refuses a stale revision or a request to mark a private channel fixed without evidence.

On an active personal event, select **Announcements → Fix All** or use **Fix All** in the organizer view. Expand each preview and choose **Download all (.zip)** to save an Instagram PNG, website HTML, WhatsApp TXT and email TXT. If attendee sharing is already enabled, the pack also includes the QR. The export checks the current approval again before downloading. It never publishes, replaces the saved poster or marks a channel verified.

For personal events, Fix All uses wording from complete checks in this page session and substitutes the approved details. After a reload or when a reliable correction is unavailable, the preview labels replacement text **New draft**. The poster uses your saved artwork when OCR can locate all required edits, otherwise it uses a template. Review each file before sharing. After replacing a source, check it again with **Save check**. Only the synthetic demo can apply fixes directly to local copies.

The checker at /checker checks one message or poster against the current approval. Try the prefilled Pulse Fest invitation, then copy the corrected message. Use Clear to paste your own English draft. Include one venue, one date with a named month and one start time. The checker blocks copying when a field is missing or multiple values are detected. Review suggestions before using them. Upload poster accepts JPEG, PNG or WebP files up to 8 MB and 20 megapixels. Scans stay in the browser.

The checker uses local Fraunces, Inter and Space Grotesk variable fonts from Fontsource. No external font host is needed. The mobile event menu contains the event switcher and Create Event. Use Try live example to load the original event details and compare them with the current decision. The illustrated ticket is decorative.

## Secondary organizer workspace at /organizer

- Edit details, review the exact changes and confirm. Scan the four copies, preview individual corrections or use Fix all. The percentage measures fully matching channels.
- Check announcement accepts English text and PNG, WebP or JPEG posters up to 10 MB. Local Tesseract.js loads on demand. Check extraction manually, especially ambiguous dates, multiple times and unusual venues. These read-only checks never change the score.
- The Instagram card exports a synthetic 1080 × 1350 PNG. Copying approved text or corrected text uses browser clipboard permissions.
- Judge demo creates an independent board. Choose venue, date or time, repair all channels, load a forwarded invitation, then correct WhatsApp and recover the decision. Exit or Finish returns to the main board. Reset demo creates a new main board and keeps the previous one on disk.

## Configuration

Node loads .env when present. Existing environment values take precedence. Copy .env.example only for local setup. Keep production credentials in your deployment secret store. No external API key is required.

| Setting | Meaning |
| --- | --- |
| NODE_ENV | development by default. Set exactly production to enable organizer authentication, HTTPS origin checks, HSTS and production limits. |
| ORGANIZER_PASSWORD | Required only for gated production. Use a unique random secret with 32–256 non-whitespace characters, for example the output of openssl rand -hex 32. Rotate by replacing the secret and restarting. |
| GOOGLE_CLIENT_ID | Optional public Google OAuth Web client ID. Enables Sign in with Google for personal workspaces. No OAuth client secret or redirect URI is used. |
| PUBLIC_ORIGIN | Required in production. Exact HTTPS site origin without a trailing slash or path. Development defaults to the local URL. Used for same-origin checks and metadata. |
| CONTACT_EMAIL | Production support mailbox. Required in production and visible on /contact. |
| HOST | 127.0.0.1 by default. Production containers listen on 0.0.0.0 inside the container. |
| PORT | Local HTTP port, default 4173. |
| DATA_DIR | Private writable persistent directory containing .board and .blackboard. Defaults to the working directory or /data in Docker. |
| ACCESS_MODE | Production defaults to gated with an extra organizer password. Compose sets personal for individual accounts and read-only shared examples. |
| TRUST_PROXY | Set to 1 only behind the supplied isolated proxy or an equivalent trusted proxy that replaces X-Real-IP. |
| BACKUP_DIR, BACKUP_KEY | Set a dedicated backup destination and a separate random 64-character hex encryption key to enable scheduled snapshots. |
| BACKUP_KEEP | Number of successful snapshots to retain, 1–365. Defaults to 14. |
| METRICS_TOKEN | Independent random 64-character hex bearer token. When absent /api/metrics is disabled. |
| DEMO_TTL_MINUTES | Judge session lifetime, default 60, range 1–1440. Expiry removes the app session. Historical boards remain on disk. |

## Components and storage

- server.mjs handles HTTP routing and safe errors. security.mjs validates JSON using Zod, checks origins, limits request rates and manages secure HTTP-only same-site sessions for the production deployment gate. Only gated deployments require the additional organizer session. Session lifetime is one hour. A restart signs out all sessions.
- store.mjs enforces a single writer per data directory, checks revisions, serializes mutations per board and replaces the pointer atomically. A judge session expires on restart. Avoid concurrent independent writers, including external MCP writers. A lock may take 30 seconds to expire after a crash.
- board.mjs uses the official @iqidis/blackboard-mcp through stdio. bb_create and bb_add_entries record decisions and evidence. Only original and approved events determine the current decision. The inspector reads records returned by bb_get_state.
- Run node board.mjs BOARD_ID in the same data directory configuration to read the board in a fresh process. The proof starts its own reader with only the ID as event input and compares all recovered fields, channel copies and records. The dashboard server stays running. No evidence is imported again.
- app.js coordinates UI state. judge.js, proof.js, art.js, exports.js and scanner.js own their workflows. monitor.js emits local eventsync:activity and eventsync:error events. No analytics or error data goes to an external service. Review consent, redaction and CSP before connecting a provider.
- /api/health checks the active in-process MCP connection and revision. Use the separate proof to check disk recovery. Structured stderr logs include request identifiers and status. Alert on 5xx responses, restart loops, throttling, memory growth and disk usage.

## Deployment

Use [DEPLOY.md](DEPLOY.md) for private preflight, the future Caddy and Compose deployment, Google audience checks, metrics and a restore drill. [LAUNCH.md](LAUNCH.md) lists remaining checks. No public deployment is required for local testing.

## Verification

Run `npm run security` for the focused security suite. See [SECURITY.md](SECURITY.md) for coverage, prerequisites and dependency maintenance.

npm test runs the real ID-only recovery test and production HTTP controls on temporary ports 4196 and 4198. The recovery test creates a synthetic board. npm run lint checks JavaScript and CSS formatting and JavaScript linting. npm run format rewrites those sources.

For the full suite install Python 3, Pillow, Playwright, DejaVu Sans and Chromium. Set CHROMIUM to the browser executable when it is outside /usr/bin/chromium. Run npm run verify. This starts disposable local services on ports 4201–4205. Install zxing-cpp and set DECODE_QR=1 to test live and offline QR decoding, including an additional service on 4205. Do not point browser.py or ISOLATED=1 tests at live data. The workflow in .github/workflows/verify.yml runs verification and builds the image. It does not deploy.

Automated axe checks cover the seeded dashboard. Manual screen-reader testing, real-device checks, production load tests and field Core Web Vitals remain launch tasks. Each process holds board data in memory and returns complete event histories. The app caps active demo sessions and board revisions. Before moving to multiple writers or tenants, add shared rate limits, transactional coordination, paginated reads and a supported durable shared Blackboard service. Never run multiple replicas against independent copies of the same event.

## Google sign-in for personal accounts

1. In [Google Auth Platform](https://console.cloud.google.com/auth/clients), select a project, finish Branding and Audience, and add test users if your external app is in testing.
2. Under Clients, create a Web application client. Add the **exact dashboard origin** under Authorized JavaScript origins, including a non-default port. Use `http://127.0.0.1:4173` for local development. For a Cloud preview, copy the origin from **Sign in → Set up Google sign-in**. Leave redirect URIs empty for this popup flow.
3. Add `GOOGLE_CLIENT_ID=your-web-client-id.apps.googleusercontent.com` to the server's existing `.env` or deployment configuration. Use the entire client ID from Google. Keep the client secret out of the app. Restart the server, open **Sign in** and select **Continue with Google**. Open the dashboard in a standalone browser tab and allow popups. Origin changes can take time to propagate.
4. Verify with an authorized Google account. Create a synthetic event, sign out and sign back in with that account. Verify that a second Google account cannot see the event. If Google is unavailable, existing password accounts remain usable.

Google login creates a separate personal workspace on first use. It does not link existing password accounts, bypass the production organizer gate or change the Cloud preview access policy. EventSync loads Google Identity Services on demand in the account dialog. The server needs HTTPS access to Google's public signing keys at `www.googleapis.com/oauth2/v3/certs`. It validates the signature, issuer, client, token age, verified email and a one-time browser challenge. Event ownership uses a stable Google subject hash. The email is held in the one-hour session and the board records “Google organizer”. EventSync does not request access to Gmail, Drive or Calendar.

`npm test` verifies the Google identity checks with ephemeral keys and simulated tokens. A live account test requires a registered client ID.

Run `python google_button_test.py` against a running local preview with Google enabled to check the real Google button on desktop and mobile. This optional check downloads the Google SDK and tests the initial button with and without its stylesheet. It does not sign anyone in. If the SDK changes, review its new CSS before refreshing the two CSP hashes in security.mjs.

## Managing multiple events

Use Sign in or Create an account. On mobile, open the menu first. Usernames are case insensitive and passwords require at least 12 characters. Keep your password in a password manager. No email recovery is configured. Account → Sign out clears the session. Sessions expire after one hour and are cleared on restart. Sign in again to recover saved events.

Pulse Fest is a shared synthetic board. Never put private data in it. Judge Demo is bound to the current browser session and has its own temporary board. accounts.mjs manages random HTTP-only sessions and salted scrypt password hashes. The app enforces account ownership for private events, their histories, corrections, proofs and uploaded posters. Operators with direct filesystem or MCP access can still read the local data. Keep that access restricted.

Use Create Event beside My events. Enter a synthetic name, organizer, venue, date and time, with optional contact and description. Review and confirm. Each new event starts with four independent evidence slots and a separate official Irys Blackboard. The selector remembers the current event in this tab. Judge Demo always starts independently with Pulse Fest. Exit returns to the previous event.

Manage Event edits the profile and approved schedule, opens the timeline, enters a replacement channel copy or scans an image or pasted text. The profile supplies shared branding. Only venue, date and time contribute to consistency. Raw OCR and pasted evidence stay in the browser. Only Save check updates the corresponding personal channel. Archive makes a custom board read-only. Restore it from My events. Reset demo applies only to the seeded festival.

**Back up all account, ownership, poster and board data together.** The .board.events file maps private board IDs to immutable account IDs. Legacy IDs without an owner are inaccessible until an operator assigns them offline. The service reconstructs the profile, approvals, channels and archive status from each board. The registry supports up to 100 custom events including archives across all accounts. Judge boards are excluded from this index.

## Create an event from a poster

Choose Create Event → Upload poster. Use a synthetic PNG, JPEG or WebP up to 10 MB and 24 megapixels. Local English OCR fills empty fields only. A clear title, named organizer, labeled venue, explicit year and one start time work best. Check the extracted text and review suggestions before confirming. Removing the image clears its unchanged suggestions. Manual event creation still works.

On confirmation the browser sends a resized WebP (up to 2048 px on the longest side and 2 MiB) to the local authenticated event service. Allow a 3 MiB POST to /api/events at the proxy. Raw OCR output and original file metadata stay out of the event record. Include DATA_DIR/.board.posters with the board index and Blackboard files in private backups. The original event entry records attachment presence. The proof verifies Blackboard records and does not recreate image bytes. The dashboard opens the saved poster separately from generated announcement templates. Editing a schedule never rewrites the uploaded artwork.

### Correcting an uploaded poster

Open the poster in the event header. The browser rereads its saved WebP using Tesseract word and symbol locations, including for previously created events. Changing the approved venue, date or time reruns the comparison. Red outlines mark likely conflicts. Upload the revised poster to check the Instagram card again.

Review the suggested text and remove false matches with ×. For missed text, choose a detail and use Draw box around the old value with a small margin. Inspect Correction preview, then Download corrected PNG. If the event has changed in another tab, reopen the poster against the latest approval. Downloading never overwrites the saved poster or changes the Irys decision. Manual boxes are temporary.

The exported PNG uses the dimensions of the saved WebP. Only selected rectangles are repainted. Local edge sampling estimates the background and the text color. Lettering uses fitted sans-serif text. Flat backgrounds and horizontal English text work best. Review textured backgrounds, decorative type, long replacements, ambiguous dates and multiple schedules by hand.

### Reliability and performance checks

See [measured before and after results](perf/Before-after.md) and [reproduction instructions](perf/README.md). Use disposable data for tests.

The single writer replaces the in-memory board after an acknowledged Blackboard write. Live requests resolve the link on every request and use the approved fields from that committed snapshot. The checked time reflects the server lookup. A restart restores approvals from Blackboard. Keep one writer per data directory. Multiple replicas would need shared invalidation and rate limits.

A temporary attendee lookup failure leaves the last details in the open tab marked unverified and removes calendar and map actions. The page retries with backoff and respects Retry-After. Permanent errors clear the details. Live page, decision and QR limits are separate per IP. Check the trusted proxy configuration and measure at expected venue traffic before increasing capacity.

GET /api/current returns the selected board ID, revision and approval. GET /api/history returns up to 12 decisions newest first. Pass the returned before cursor on subsequent requests and restart if the revision changes. Use the same event or judge query and authorization as /api. These optimizations reduce repeat transfers. The full board is still required for recovery and some organizer operations.

### Campus load and history storage

See [the 1,000-attendee comparison](perf/campus1000/Results.md). Live HTML and schedule checks allow 1,500 and 3,000 reads respectively per IP per minute. A second shared counter allows 250 of those reads per IP per second. QR generation remains capped at 60 per IP per minute. These are in-process fixed windows. Configure trusted proxy handling before deployment. Authentication and organizer write budgets are separate.

The official local Irys Blackboard MCP still acknowledges each append and serves bb_get_state. The application builds its next state from the acknowledged entries, avoiding a second full read after every write. EventSync uses a **local storage extension** for Blackboard 0.2.4. Its IPC channel is confined to the child process and serializes compaction with writes. It uses the package's internal store API, pinned in package.json. Retest storage compatibility before upgrading.

After the first 34 records and then at 32-record intervals, the writer losslessly packs groups of 32 older entries into gzip archives tagged eventsync-archive-v1. It verifies every archive before saving via the official store's temporary file and rename. The first and most recent records stay unpacked. The newest entry preserves the high ID for subsequent appends. Failed packing leaves the prior acknowledged append in place. A read never starts compaction. Old single-entry records stay readable. Compression savings depend on the data.

**Compatibility** Keep a backup before rollout. Raw MCP tools see archive records. EventSync expands them during recovery, including original entry IDs, timestamps and metadata. Run node board.mjs BOARD_ID with the correct DATA_DIR to inspect a full export locally. Treat output as private. Use this version or a compatible reader to restore packed boards. Do not point older EventSync releases at a packed data directory. Retain the single-writer lock and existing backup procedure. Compression does not delete the audit trail, reclaim old event directories or lift the 2,000-revision application guard.

### AI wording check and Irys decision replay

Open /checker#ai on the synthetic Pulse Fest board. Reverse the move, select the unclear question, and expand the prior-approval comparison. In a real draft, the advisory panel appears when the checker finds exactly two different venue mentions. It never enables a copy, saves a check or sends a message. Judge Demo runs the restart proof first and includes the approval and evidence entry IDs in its downloadable JSON.

venue-ai.js runs a local linear classifier trained with logistic loss on 49 authored English phrases (98 labeled mentions). Features are position-specific words and adjacent word pairs around each span. The scorer uses no venue names as features for the scored span and receives no board state. The detector uses event history to find spans. The UI requires opposing scores beyond ±0.95 and defers questions or conditional phrasing using a conservative rule. Scores are not calibrated probabilities. A separate comparison uses the latest organizer approval. All multiple-venue cases retain the existing manual-review guard. Test this on real, permission-cleared language before relying on it.

To regenerate the model from the project root run node perf/train_venue.mjs and format venue-weights.js with the project Prettier. Run node perf/context.mjs to regenerate perf/context.json on disposable boards. This uses a new process for each ID and checks that the same message yields opposite verdicts. IDs will change. No uploaded announcements or pilot responses are used to train the model.
