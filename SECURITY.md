# EventSync security checks

Use Node 24, Python 3, Chromium and the browser dependencies in [Operations](OPERATIONS.md). Run these commands from the project directory.

```sh
npm ci --ignore-scripts
npm run security
```

If Chromium is outside /usr/bin/chromium, set CHROMIUM to its executable path. The browser checks need Playwright, Pillow and DejaVu Sans. The last step contacts the configured npm registry with dependency names and versions. Run the following separately to identify a failing layer.

| Command | What it checks |
| --- | --- |
| `npm run test:security` | Production access modes, response headers, origin checks, payload limits, rate limiting, cookie flags, logout, Google token verification, private writes, sharing, backup restore |
| `python verify.py --security` | Two organizers and a guest in separate Chromium contexts, private posters, Judge Demo isolation, QR revocation and attendee views |
| `npm run audit:security` | Known production dependency advisories. High and critical findings or an unavailable audit service fail the check. |
| `npm audit` | Include development dependencies in the advisory report. |

The tests start disposable loopback services on ports 4196, 4198, 4201 and 4202. They skip the project .env and use temporary data directories. Keep the ports free. Expected denials can produce 4xx log entries. The test exit code determines success. Never point individual browser scripts at a production service.

The Verify workflow runs the production audit and the test groups through `npm run verify` on pushes and pull requests. Require the verify job in repository branch protection if merges must be blocked. The local checks use temporary signing keys for Google and the installed local Irys Blackboard MCP for event state.

## Dependency maintenance

The lockfile uses Zod 4.6.7 for [GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5). Blackboard MCP 0.2.4 declares a Zod 3 range, so an npm override directs that dependency to the app's patched version. Review the override on every MCP upgrade and remove it when the upstream range supports the fixed version. Run `npm ls zod`, `npm run security` and `npm run verify` after changes. Exercise ID-only recovery before deploying.

## Before a public launch

Verify HTTPS, reverse proxy forwarding, live Google OAuth origins and the restore procedure in the actual hosting environment. Local tests cannot certify those controls. Keep reports private and omit cookies, credentials, attendee links and real user data. Include the failing check, environment, release and request ID when available.
