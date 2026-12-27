# EventSync performance and reliability

Local production-mode HTTP, disposable synthetic boards, official local Irys Blackboard MCP and headless Chromium. Each arrow goes from the archived baseline to the updated build. Times are milliseconds. See README.md for workloads and sampling. No public traffic or deployment.

## Shared campus address

Stage | HTTP 200 out of 70 | Successful median
--- | --- | ---
page | 70 → 70 | 5.43969 → 3.15651
decision | 70 → 70 | 5.44906 → 3.01208
refresh | 40 → 70 | 4.85913 → 3.08509

Seventy arrivals at 250 ms intervals with one refresh after 30 seconds. HTML, schedule and QR requests now have independent budgets. The simulation retains the original fixed refresh interval. Real clients also stagger their requests. These limits still need validation at a larger campus gate.

## Original load benchmark

Endpoint | Clients | HTTP 200 | Median | p95 | Successes/s
--- | --- | --- | --- | --- | ---
/ | 1 | 45/45 → 45/45 | 3.59 → 2.713 | 6.585 → 6.943 | 261.1 → 301.0
/api | 1 | 45/45 → 45/45 | 3.429 → 3.181 | 7.571 → 6.862 | 255.3 → 277.0
/api/live/pulse | 1 | 45/45 → 45/45 | 6.065 → 2.722 | 9.655 → 5.866 | 158.5 → 320.3
/ | 5 | 45/45 → 45/45 | 13.19 → 10.861 | 31.649 → 23.307 | 261.2 → 343.9
/api | 5 | 45/45 → 45/45 | 12.025 → 9.517 | 41.061 → 27.23 | 265.7 → 383.2
/api/live/pulse | 5 | 45/45 → 45/45 | 18.591 → 8.898 | 31.135 → 30.0 | 220.5 → 383.4
/ | 15 | 45/45 → 45/45 | 42.02 → 29.821 | 68.374 → 59.12 | 240.0 → 282.1
/api | 15 | 45/45 → 45/45 | 30.902 → 34.743 | 47.639 → 68.174 | 285.1 → 250.0
/api/live/pulse | 15 | 45/45 → 45/45 | 34.311 → 33.773 | 57.198 → 165.443 | 251.2 → 175.0
same-IP burst | 15 | 40/60 → 60/60 | 28.345 → 21.976 | 120.904 → 77.846 | 176.7 → 385.5

20 sequential approval writes had median 10.107 → 8.569 and p95 16.195 → 12.15. Both races accepted one writer and rejected seven stale revisions with HTTP 409. The final burst shares the prior traffic window. Its latency measures successful requests only.

## Repeat runs at 15 clients

Endpoint | Baseline p95 samples | Updated p95 samples | Median of p95s
--- | --- | --- | ---
/ | 47.893, 63.078, 73.286 | 62.829, 45.675, 59.179 | 63.078 → 59.179
/api | 45.318, 59.17, 65.546 | 54.95, 44.14, 68.398 | 59.17 → 54.95
/api/live/pulse | 57.496, 65.16, 60.336 | 39.775, 37.5, 67.448 | 60.336 → 39.775
same-IP burst | 356.66, 109.5, 124.343 | 89.208, 104.873, 119.739 | 124.343 → 104.873

Three additional pairs in alternating order. The initial attendee and dashboard p95 regressions did not repeat consistently. Each ordinary cell has only 45 requests, so treat timing differences as directional. All three bursts went from 40 to 60 successes.

## Chromium medians

Viewport | Page | LCP | Layout shift (CLS) | Ready | Transferred bytes
--- | --- | --- | --- | --- | ---
390 | / | 960 → 836 | 0 → 0 | 1148.9 → 1237.2 | 40120 → 40120
390 | /checker | 1128 → 1104 | 0.11437 → 0 | 1332.8 → 1308.3 | 233273 → 235530
390 | /live/pulse | 532 → 484 | 0.25274 → 0 | 1019.4 → 877.9 | 103212 → 107773
1360 | / | 1212 → 996 | 0 → 0 | 1548.1 → 1161.7 | 40120 → 40120
1360 | /checker | 1280 → 1292 | 0.08618 → 0 | 1508.1 → 1558.1 | 233273 → 235530
1360 | /live/pulse | 960 → 724 | 0.07637 → 0.00505 | 1190.8 → 864.2 | 103212 → 107773

Five fresh contexts per cell. Initial updated mobile checker CLS was 0.10385. After hiding organizer controls before first paint, check_layout.py repeated both checker viewports with identical timing. The table uses layout.json for these cells. Short lab observations cannot establish field Core Web Vitals.

## Checker and memory

Metric | Before | After
--- | --- | ---
First poster | 2993.39 | 2582.53
Median of ten posters | 1367.125 | 506.86
Irys recovered out of 50 | 48 | 50
Manually supplied current approval out of 50 | 47 | 50
Manually supplied old approval out of 50 | 12 | 13
Cold recoveries preserving approval after late input out of five | 5 | 5
Median cold start | 1037.37024 | 871.55742
cached p95 | 0.13361 | 0.33281
supplied p95 | 0.11235 | 0.3385
freshRead p95 | 4.66698 | 4.76776

40 synthetic text samples and ten local OCR samples, scored by exact conflict set. Both current-reference checkers now agree. The stateless checker given just an ID abstains. Irys supplies persistent approved context. Parsing improvements are shared. No estimate of real-world accuracy follows from this fixture set.

## Full MCP history

Entries | Serialized bytes | Read p95
--- | --- | ---
7 | 3870 → 3870 | 4.28748 → 6.18602
50 | 25371 → 25371 | 7.59891 → 5.15511
150 | 75446 → 75446 | 14.22995 → 11.64762

Raw board size continues to grow. The following separate test uses approval changes and compares HTTP bodies on the updated build. It measures the cost of requesting the full board versus the compact routes, independently of MCP storage.

## Updated HTTP payload sizes in bytes

Revisions | Full /api | /api/current | /api/history | Decisions in page
--- | --- | --- | --- | ---
7 | 4108 | 104 | 1071 | 7
50 | 26464 | 106 | 1892 | 12
150 | 78628 | 108 | 1907 | 12

Repeated checks can use the compact head at the same revision. Initial loads and changed revisions still fetch full state. The guest projection depends on the single-writer lock. Before horizontal scaling, add shared invalidation and rate limiting, and profile long-lived boards.
