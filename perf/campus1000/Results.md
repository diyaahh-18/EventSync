# EventSync • 1,000 campus attendees

Two paired HTTP simulations against isolated production-mode servers on the same shared host. The order was baseline, updated, updated, baseline. Each run scheduled 1,000 simulated attendees at 20 ms intervals over 20 seconds behind a single campus IP. Each sent a page request, an independent decision lookup and a refresh 30 seconds after that lookup. All probes ran even after a rejection to keep demand identical. These are HTTP requests over pooled loopback connections, excluding static assets, TLS, phones, public networks and browser rendering. The attendee count describes arrivals, not simultaneous connections.

Both updated runs completed 1,000 journeys with no throttling. The original limits rejected all refresh probes. Full-run p95 latency improved for the page and initial lookup. In the matched cohort the initial lookup p99 worsened, and the server-side burst probe still recorded occasional slow responses. Treat these as lab results, not a production latency guarantee.

## End-to-end completion

Build | Run | All 3 steps | HTTP 200 | HTTP 429 | Other errors
--- | --- | --- | --- | --- | ---
before | 1 | 0 | 900 | 2100 | 0
before | 2 | 0 | 900 | 2100 | 0
after | 1 | 1000 | 3000 | 0 | 0
after | 2 | 1000 | 3000 | 0 | 0


## Successful request latency in milliseconds

Each updated run served more traffic than the baseline. Rejections are excluded from timing. A dash indicates no successful response. Percentiles use nearest rank. Each successful page was checked for its decision element and each schedule for Central Arena.

Step | Build | Run | Successes | Median | p95 | p99 | Maximum
--- | --- | --- | --- | --- | --- | --- | ---
page | before | 1 | 300 | 2.43 | 6.04 | 21.18 | 40.58
page | before | 2 | 300 | 1.90 | 4.89 | 17.12 | 27.91
page | after | 1 | 1000 | 1.95 | 4.45 | 8.72 | 47.81
page | after | 2 | 1000 | 1.84 | 4.43 | 6.74 | 31.16
decision | before | 1 | 600 | 2.34 | 6.17 | 10.80 | 26.92
decision | before | 2 | 600 | 2.21 | 5.55 | 8.19 | 26.75
decision | after | 1 | 1000 | 2.07 | 4.31 | 6.76 | 24.91
decision | after | 2 | 1000 | 1.81 | 4.37 | 6.33 | 35.06
refresh | before | 1 | 0 | — | — | — | —
refresh | before | 2 | 0 | — | — | — | —
refresh | after | 1 | 1000 | 1.79 | 4.19 | 11.23 | 46.67
refresh | after | 2 | 1000 | 1.64 | 4.11 | 6.07 | 21.55


## Equal-size sample on admitted visitors

Pooled p99 in milliseconds for the same visitor IDs with successful page and initial decision responses in both builds. Refreshes are excluded because none were admitted on the baseline.

Step | Pairs | Before p99 | After p99
--- | --- | --- | ---
page | 600 | 17.93 | 17.96
decision | 600 | 8.09 | 10.54


## Short parallel bursts

Three paired runs of the previous load.py workload in alternating order. At 15 clients each endpoint has 45 requests per run and a separate burst has 60. Values are p95 milliseconds. This closed-loop workload includes client contention. The timings vary and some medians regress.

Endpoint | Before samples | After samples | Before median | After median
--- | --- | --- | --- | ---
/ | 89.02, 45.53, 43.88 | 42.52, 38.40, 43.52 | 45.53 | 42.52
/api | 50.25, 40.89, 37.26 | 49.37, 33.24, 59.40 | 40.89 | 49.37
/api/live/pulse | 40.27, 41.75, 39.75 | 42.98, 34.52, 44.20 | 40.27 | 42.98
same-IP burst | 103.21, 123.57, 86.45 | 141.08, 91.10, 93.88 | 103.21 | 93.88


## Blackboard storage and performance

One disposable board per build. Four venue approvals per late invitation. Bytes are actual state.json lengths. Read p95 uses 20 full MCP read-and-reconstruct operations per checkpoint. Write p95 includes every append since the prior checkpoint and any packing work. Recovery compares all reconstructed records and derived fields with the in-memory result in a fresh process given the board ID. All times in milliseconds.

Revisions | Build | Bytes | Read p95 | Write p95 | Cold recovery
--- | --- | --- | --- | --- | ---
50 | before | 31666 | 9.19 | 9.16 | Pass
50 | after | 12969 | 9.75 | 9.41 | Pass
150 | before | 94617 | 7.55 | 13.60 | Pass
150 | after | 19766 | 6.66 | 8.07 | Pass
500 | before | 315257 | 18.08 | 27.81 | Pass
500 | after | 34103 | 9.26 | 6.62 | Pass


EventSync uses the official local MCP for appends and reads. Its own maintenance extension packs older groups of 32 within the official local store. This is an EventSync-specific format. Independent raw readers see compressed entries. The record count is preserved and disk usage still grows with unique content. Full history reconstruction and the existing 2,000-revision write guard remain. No production data was used in the benchmarks.

## Inside the HTTP server

A separate diagnostic repeated the short workload in three alternating pairs with a Node diagnostics_channel probe. The probe starts at HTTP request dispatch and stops at the response finish event. This excludes socket queueing prior to dispatch, network travel and client scheduling. It includes the warm-up requests and burst. Times are pooled across three runs in milliseconds. The matching client logs are in roundtrip-*.json.

Endpoint | Build | Responses | p95 | p99 | Max
--- | --- | --- | --- | --- | ---
/ | old | 420 | 1.60 | 6.03 | 14.76
/ | new | 420 | 0.72 | 2.48 | 8.85
/api | old | 423 | 1.40 | 5.23 | 12.44
/api | new | 423 | 0.76 | 2.35 | 6.48
/api/live/pulse | old | 600 | 0.69 | 2.91 | 12.71
/api/live/pulse | new | 600 | 0.45 | 3.54 | 18.04