# EventSync release checklist

The [deployment guide](DEPLOY.md) covers setup and recovery. The preview stays private. The automated tests use synthetic data.

| Area | Implemented in this release | Before opening access |
| --- | --- | --- |
| Announcement verification | Source-based checks on four private cards, local poster OCR, per-field comparisons, stale revision rejection and Irys recovery | Confirm extracted details against representative artwork and invite formats. External platforms are not polled. |
| Hosting | Compose, Caddy, HTTPS origin checks, a non-root app container and persistent volumes | Choose an authorized domain, verify TLS, test external reachability and review the legal pages. |
| Google | Server-side verification, nonce binding, expiry and replay tests with ephemeral signing keys | Configure the actual HTTPS origin, test two Google accounts and review the Google audience before launch. |
| Personal access | Separate owner IDs, secure sessions, restricted poster and proof endpoints, session-specific Judge Demo and read-only examples in personal production mode | Decide if registration should be limited. Plan support and password recovery. |
| Durability | Single writer per data volume, encrypted scheduled backups, retention and a tested restore into a new directory | Secure the encryption key separately, arrange off-host copies and drill volume failover. |
| Attendee QR | Opt-in URLs use the latest approval, anonymous minimal responses, revocation on archive, separate offline QR copies for private preview | Scan a real print from a signed-out phone on the final domain and verify revocation. |
| Monitoring | Health check, protected counters, generic browser failure signal, JSON logs and request IDs | Connect the operator's uptime monitor, configure alert routing and test incident delivery. |

## Operating limits

The local Blackboard service uses one process per volume and reads full histories. The service supports up to 100 custom events including archives. Boards have a 2,000-entry write guard. Use a controlled pilot and measure memory, disk, concurrent sessions and response latency before expanding. Browser tests include responsive desktop and mobile layouts. Schedule manual screen reader and real-device checks before launch.
