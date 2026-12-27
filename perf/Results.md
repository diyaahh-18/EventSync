**Archived baseline.** See [the new comparison](Before-after.md) for the rerun.

# EventSync | Performance and decision memory

**Release recommendation — fix shared-network refresh failures before a campus pilot.** The production-mode loopback server answered every request in the main run. On a shared IP, 30 of 70 simulated visitors then missed their first automatic update in a separate test.

## 1. A campus arrival burst

70 attendees opened the same festival page, one every 250 ms, from a single IP. The model sent the HTML request, the decision lookup, then a refresh 30 seconds later. Total elapsed time was 47.27 seconds.

| Request | 200 OK | 429 limited | Successful p95 |
|---|---:|---:|---:|
| Page | 70 | 0 | 38.3 ms |
| Initial decision | 70 | 0 | 11.3 ms |
| First refresh | 40 | 30 | 16.5 ms |

The 180-per-minute live budget includes page loads, decision requests and QR generation. All 210 requests fell within one window. The current attendee error handler clears the displayed details on failed refresh. This consequence follows from code inspection. The test simulated HTTP traffic and did not observe 70 physical phones.

**Priority 1.** Separate lightweight page and schedule reads from expensive QR generation. Keep abuse protection, add backoff and jitter, and honor Retry-After. On a temporary throttle, keep an explicitly time-stamped last-known view marked unverified. Clear revoked links immediately. Re-run with at least 70 shared-IP clients for multiple polling cycles and an organizer change during the run.

## 2. Short load runs

45 requests per cell. Median / p95 in milliseconds. The 405 measured requests all returned 200 with expected content. The concurrency levels represent in-flight client workers.

| Route | 1 | 5 | 15 | Successful requests/s at 15 |
|---|---:|---:|---:|---:|
| Homepage HTML | 3.6 / 6.6 | 13.2 / 31.6 | 42.0 / 68.4 | 240 |
| Dashboard API | 3.4 / 7.6 | 12.0 / 41.1 | 30.9 / 47.6 | 285 |
| Attendee API | 6.1 / 9.7 | 18.6 / 31.1 | 34.3 / 57.2 | 251 |

After 140 attendee reads including warmups, another 60 from that IP returned 40 successes and 20 HTTP 429s. This is separate from the 70-visitor simulation. Twenty sequential approvals had 10.1 ms median and 16.2 ms p95 latency. Eight writes against one revision produced one accepted update and seven expected 409 conflicts. The revision advanced exactly once.

These short bursts include local HTTP client overhead. They cannot establish sustained capacity, a maximum user count, or performance over mobile data.

## 3. Irys and stateless verification

The same saved-channel checker scored the same 40 text samples and 10 freshly OCR-read posters. Exact scoring requires the right set of conflicts or the right match/review outcome.

| Input to the checker | Exact results |
|---|---:|
| Recovered Irys board | 48/50 |
| Stateless, current approval supplied | 47/50 |
| Stateless, current approval and previous venue supplied | 48/50 |
| Stateless, deliberately obsolete approval supplied | 12/50 |

Case 10 asked “North Lawn or Central Arena?” with a matching date and time. The current-only checker marked it verified. With both venues available, it requested review. Both history-aware modes requested review for “Central Arena, Block D” and “noon” instead of identifying the expected venue and time conflicts.

**Priority 2.** Treat alternative locations as ambiguous even without a known old venue. Test the attendee checker separately because it receives only the approved schedule. Add tests for named times and location qualifiers. Validate with independent organizers and real artwork before making accuracy claims.

Five isolated boards covered unchanged details, venue, date, time and a combined change. After corrections and a late old invite, five new Node processes recovered the full state from the board ID and existing local storage. All five preserved the approval. A stateless checker without a reference abstains by design. Manually supplying the correct approval reproduced all five outcomes.

| Timing | Median | p95 |
|---|---:|---:|
| Stateless check, current approval supplied | 0.047 ms | 0.112 ms |
| Check with recovered board already in memory | 0.046 ms | 0.134 ms |
| Read from warm MCP and check | 1.37 ms | 4.67 ms |

The first two summarize 20 batch averages of 50 checks. The third summarizes 100 single operations. Cold process recovery took 0.87–1.16 seconds, median 1.04 seconds. Durable context is the measured benefit. This test does not compare Irys to another persistent database.

## 4. Browser performance and growth

Median of five cold Chromium contexts per route and width. Largest Contentful Paint (LCP) measures when the largest visible content appeared. Cumulative Layout Shift (CLS) measures unexpected movement, with 0.10 or lower a useful target.

| Page | 1360 px LCP / CLS | 390 px LCP / CLS |
|---|---:|---:|
| Home | 1.21 s / 0.000 | 0.96 s / 0.000 |
| Checker | 1.28 s / 0.086 | 1.13 s / 0.114 |
| Attendee | 0.96 s / 0.076 | 0.53 s / 0.253 |

**Priority 3.** Reserve space for the attendee decision while it loads. A mobile trace showed the invite form and refresh button moving down 307 pixels. Stabilize the checker header, main area and footer during initial rendering. Repeat on physical devices. OCR took 2.99 seconds for the first poster and 1.37 seconds median across 10. Keep the progress indicator and reuse the worker.

**Priority 4.** Separate current approval reads from paginated history. At 7, 50 and 150 entries, full JSON grew from 3,870 to 25,371 to 75,446 bytes. Median local reads grew from 1.60 to 2.20 to 5.46 ms, and p95 from 4.29 to 7.60 to 14.23 ms. Any cache must invalidate on approval changes and revocation. Benchmark longer sessions before scaling.

## Scope

One four-vCPU-quota cloud computer, disposable loopback app, local official Blackboard MCP and synthetic data. No external traffic, real user accounts or changes to the private preview. See README.md for methods, fixtures and reproduction. The raw JSON files include per-request status and latency, browser samples, case-level decisions and recovery timings.
