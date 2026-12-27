# EventSync measurements
Run in the EventSync source tree. The scripts are fixed to disposable data and loopback port 4393. Leave that port free. Do not point them at a shared service. They use the real local Irys Blackboard MCP installed by the app. The production-mode service uses personal access and an example HTTPS Origin header over local HTTP. No external accounts or hosting are involved.

From the app root with Node 24, Python 3.12 and Chromium installed, run these commands sequentially. Set CHROMIUM if the binary is outside /usr/bin/chromium.

    npm ci --ignore-scripts
    python -m pip install httpx==0.28.1 playwright==1.62.0
    cd perf
    python load.py
    python browser_perf.py
    node compare.mjs
    python campus.py

The four commands regenerate load.json, browser.json plus inputs.json, comparison.json and campus.json respectively. Timing values are milliseconds except fields named seconds and campus start offsets in seconds. The results were collected on a shared four-vCPU-quota Linux host, Node 24.22.3 and Chromium 156.0.8078.79. Expect variance. Avoid other benchmarks while running.

* load.py runs three 15-request waves per client level per route, alternating the level order, with 5 prior requests per route. One closed-loop worker per client, no think time. Successful latency includes the HTTP response body. p95 uses nearest rank. ok_per_sec divides successful requests by the summed wave durations. The final 60-request attendee burst shares the previous rate-limit window. Synthetic judge approvals are sequential except for one concurrent same-revision batch.
* browser_perf.py uses fresh headless browser contexts, default motion and no network shaping or CPU throttle. ready measures when the selector is visible or the attendee decision contains the expected venue. LCP and CLS are browser observations 1.1 seconds later. These are short lab samples. Test posters reuse the pre-existing Pulse Fest study fixtures. The first OCR includes local worker startup, after loading scanner.js.
* compare.mjs uses identical OCR output and the saved-channel extraction and comparison logic. It compares a recovered board against a stateless copy supplied the latest approval and against one supplied the old approval. A checker given no approval abstains by design. The five cold reads include Node process startup and MCP connection. Cached and supplied timings summarize 20 batch averages of 50 checks after four warmups. Fresh-read timings measure 100 individual read-and-check operations with an open MCP connection. Growth measures 30 read operations at each history length after adding repeated synthetic late invitations. The bytes field measures the serialized full board, not the public response.
* campus.py models the initial HTML and schedule requests plus one refresh 30 seconds later for 70 visits spaced 250 ms apart. All visitors share one loopback IP. Static resources are omitted. These are HTTP simulations, not physical phones.

Labels in cases.py predate the run. Codes v, d, t indicate venue, date and time conflicts. Combined labels require an exact set. An equals sign means a match and a question mark means manual review. Synthetic scores cannot estimate accuracy on real festival announcements. This compares information availability, not vendors or alternative databases.

For the additional control and mobile layout diagnosis run `node control.mjs` and `python shifts.py` in perf. The control manually supplies both venue names and validates agreement with every Irys classification. The shift trace is an extra diagnostic navigation per route. It reports affected elements and vertical positions in pixels, separate from the 30 browser samples.

The archived original run is in before/. For the additional checks run python history.py and python check_layout.py after the main suite. To replicate the paired measurements, run load.py on clean isolated copies of the baseline and updated app, in order old/new, new/old, old/new. Preserve load.json from each invocation as pairs/old7-1.json, pairs/new7-1.json and so on through pair 3. Run python report.py from perf to rebuild Before-after.md from the recorded files. The archive contains samples, fixtures and scripts. Executing live tests requires the EventSync source tree with dependencies.

### Thousand-attendee and storage tests

From each app version copy the same scripts into perf, create perf/campus1000 and leave port 4393 free. Use python perf/thousand.py before on the original version, then after and repeat-after on the updated version, then repeat-before on the original. Copy the resulting JSON files into the same campus1000 folder. Every run uses the same per-attendee request schedule regardless of the response status. A rejected page still gets two independent API probes. This keeps the two builds under equal demand. It models a single NAT and uses a shared pool of HTTP connections.

Run node perf/ledger.mjs on each version and save stdout to perf/campus1000/ledger-before.json or ledger-after.json. This script creates its own temporary data directory. Also run perf/load.py on old/new, new/old, old/new and preserve each load.json as campus1000/old-0.json, new-0.json through pair 2. Finally run python perf/campus_report.py to rebuild the report. Use the raw measurements to regenerate the report without running a server.

For the extra diagnostic use python perf/profile_load.py in both source trees with probe.mjs in perf. This mirrors load.py with a test-only Node preload and separate output names. Save dispatch.json under campus1000 as dispatch-old0.json through dispatch-old2.json and dispatch-new0.json through dispatch-new2.json. The report uses dispatch timings. The optional control.json, shifts.json and roundtrip.json diagnostics stay local. Use the same alternating order and keep the profiled runs separate from the earlier measurements.
