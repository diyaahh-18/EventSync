# EventSync security checks

Use Node 24, Python 3, Chromium and the browser dependencies in [Operations](OPERATIONS.md). Run these commands from the project directory.

```sh
npm ci --ignore-scripts
npm run security
```

If Chromium is outside /usr/bin/chromium, set CHROMIUM to its executable path. The browser checks need Playwright, Pillow and DejaVu Sans. The last step contacts the configured npm registry with dependency names and versions. Run the following separately to identify a failing layer.

| Command | What it checks |
| --- | --- |
| `npm run test:security` | Production access modes, response headers, origin checks, payload limits, rate limiting, cookie flags, logout, password authentication, private writes, sharing, backup restore |
| `python verify.py --security` | Two organizers and a guest in separate Chromium contexts, private posters, Judge Demo isolation, QR revocation and attendee views |
| `npm run audit:security` | Known production dependency advisories. High and critical findings or an unavailable audit service fail the check. |
| `npm audit` | Include development dependencies in the advisory report. |

The tests start disposable loopback services on ports 4196, 4198, 4201 and 4202. They skip the project .env and use temporary data directories. Keep the ports free. Expected denials can produce 4xx log entries. The test exit code determines success. Never point individual browser scripts at a production service.

The Verify workflow runs the production audit and the test groups through `npm run verify` on pushes and pull requests. Require the verify job in repository branch protection if merges must be blocked. The local checks use temporary accounts and the installed local Irys Blackboard MCP for event state.

## Hosted account checks

Both test commands include the hosted API suite. It simulates Supabase HTTP
responses and uses the installed Blackboard MCP. Browser checks build a separate
Vercel site with fixture keys, intercept requests and exercise the configured
content security policy at 320 and 1440 pixels. They never send real email.
Run `node hosted/test.mjs` or `python hosted/browser_test.py` separately to
isolate failures. Live SMTP delivery and provider session revocation require
separate checks with a dedicated test account.

Vercel combines local request caps with shared Supabase counters keyed by HMAC.
Only the service role can invoke the guard. Counters reset after 60 seconds,
with periodic cleanup of inactive rows. Keep provider and edge limits enabled.
Private reads and writes check the verified identity against auth.sessions.
After successful provider logout, replay of the old cookie fails even before
JWT expiry. Recovery requires a recent OTP session and a recovery request.
Successful password reset requests global logout. Use HTTPS and never log
passwords, reset URLs, OTPs, bearer tokens or raw authentication request bodies.

## Dependency maintenance

The lockfile uses Zod 4.6.7 for [GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5). Blackboard MCP 0.2.4 declares a Zod 3 range, so an npm override directs that dependency to the app's patched version. Review the override on every MCP upgrade and remove it when the upstream range supports the fixed version. Run `npm ls zod`, `npm run security` and `npm run verify` after changes. Exercise ID-only recovery before deploying.

## Before a public launch

Verify HTTPS, reverse proxy forwarding, account isolation and the restore procedure in the actual hosting environment. Local tests cannot certify those controls. Keep reports private and omit cookies, credentials, attendee links and real user data. Include the failing check, environment, release and request ID when available.
