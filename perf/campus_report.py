"""Rebuild the comparison from recorded loopback measurements."""
from pathlib import Path
from math import ceil
from statistics import median
import json

root = Path(__file__).parent / 'campus1000'
def load(file):
    return json.loads((root/(file+'.json')).read_text())
def pct(values,p):
    return sorted(values)[ceil(p*len(values)/100)-1]
def fmt(v):
    return f'{v:.2f}' if isinstance(v,float) else str(v)
lines=[]
def row(*cols):
    lines.append(' | '.join(map(fmt,cols)))
def table(*cols):
    row(*cols)
    row(*['---']*len(cols))
def text(s):
    lines.extend([s,''])

text('# EventSync • 1,000 campus attendees')
text('Two paired HTTP simulations against isolated production-mode servers on the same shared host. The order was baseline, updated, updated, baseline. Each run scheduled 1,000 simulated attendees at 20 ms intervals over 20 seconds behind a single campus IP. Each sent a page request, an independent decision lookup and a refresh 30 seconds after that lookup. All probes ran even after a rejection to keep demand identical. These are HTTP requests over pooled loopback connections, excluding static assets, TLS, phones, public networks and browser rendering. The attendee count describes arrivals, not simultaneous connections.')
text('Both updated runs completed 1,000 journeys with no throttling. The original limits rejected all refresh probes. Full-run p95 latency improved for the page and initial lookup. In the matched cohort the initial lookup p99 worsened, and the server-side burst probe still recorded occasional slow responses. Treat these as lab results, not a production latency guarantee.')
text('## End-to-end completion')
table('Build','Run','All 3 steps','HTTP 200','HTTP 429','Other errors')
results={}
for version in ['before','after']:
    for run,prefix in enumerate(['','repeat-'],1):
        a=load(prefix+version)
        assert len({(v['visitor'],v['stage']) for v in a})==len(a)==3000
        results[version,run]=a
        row(version,run,1000-len({v['visitor'] for v in a if v['status']!=200}),sum(v['status']==200 for v in a),sum(v['status']==429 for v in a),sum(v['status'] not in (200,429) for v in a))
text('')
text('## Successful request latency in milliseconds')
text('Each updated run served more traffic than the baseline. Rejections are excluded from timing. A dash indicates no successful response. Percentiles use nearest rank. Each successful page was checked for its decision element and each schedule for Central Arena.')
table('Step','Build','Run','Successes','Median','p95','p99','Maximum')
for stage in ['page','decision','refresh']:
    for (version,run),a in results.items():
        x=[r['ms'] for r in a if r['stage']==stage and r['status']==200]
        row(stage,version,run,len(x), *([median(x),pct(x,95),pct(x,99),max(x)] if x else ['—']*4))
text('')
text('## Equal-size sample on admitted visitors')
text('Pooled p99 in milliseconds for the same visitor IDs with successful page and initial decision responses in both builds. Refreshes are excluded because none were admitted on the baseline.')
table('Step','Pairs','Before p99','After p99')
for stage in ['page','decision']:
    pairs=[]
    for run in [1,2]:
        old,new=[{(r['visitor'],r['stage']):r['ms'] for r in results[b,run] if r['status']==200} for b in ['before','after']]
        pairs.extend((old[i,stage],new[i,stage]) for i in range(1000) if all((i,k) in b for b in [old,new] for k in ['page','decision']))
    row(stage,len(pairs),*[pct(x,99) for x in zip(*pairs)])
text('')
text('## Short parallel bursts')
text('Three paired runs of the previous load.py workload in alternating order. At 15 clients each endpoint has 45 requests per run and a separate burst has 60. Values are p95 milliseconds. This closed-loop workload includes client contention. The timings vary and some medians regress.')
table('Endpoint','Before samples','After samples','Before median','After median')
for path in ['/','/api','/api/live/pulse','same-IP burst']:
    groups=[[next(r['p95'] for r in load(f'{v}-{n}')['summary'] if r['route']==path and r['clients']==15) for n in range(3)] for v in ['old','new']]
    row(path,*[', '.join(map(fmt,g)) for g in groups],*map(median,groups))
text('')
text('## Blackboard storage and performance')
text('One disposable board per build. Four venue approvals per late invitation. Bytes are actual state.json lengths. Read p95 uses 20 full MCP read-and-reconstruct operations per checkpoint. Write p95 includes every append since the prior checkpoint and any packing work. Recovery compares all reconstructed records and derived fields with the in-memory result in a fresh process given the board ID. All times in milliseconds.')
table('Revisions','Build','Bytes','Read p95','Write p95','Cold recovery')
for group in zip(load('ledger-before'),load('ledger-after')):
    for v,a in zip(['before','after'],group):
        row(a['size'],v,a['bytes'],pct(a['reads'],95),pct(a['writes'],95),'Pass' if a['recovered'] else 'Fail')
text('')
text('EventSync uses the official local MCP for appends and reads. Its own maintenance extension packs older groups of 32 within the official local store. This is an EventSync-specific format. Independent raw readers see compressed entries. The record count is preserved and disk usage still grows with unique content. Full history reconstruction and the existing 2,000-revision write guard remain. No production data was used in the benchmarks.')
text('## Inside the HTTP server')
text('A separate diagnostic repeated the short workload in three alternating pairs with a Node diagnostics_channel probe. The probe starts at HTTP request dispatch and stops at the response finish event. This excludes socket queueing prior to dispatch, network travel and client scheduling. It includes the warm-up requests and burst. Times are pooled across three runs in milliseconds. The matching client logs are in roundtrip-*.json.')
table('Endpoint','Build','Responses','p95','p99','Max')
for path in ['/','/api','/api/live/pulse']:
    for version in ['old','new']:
        a=[r for n in range(3) for r in load(f'dispatch-{version}{n}') if r['path']==path]
        assert a and all(r['status']==200 for r in a)
        x=[r['ms'] for r in a]
        row(path,version,len(x),pct(x,95),pct(x,99),max(x))
(root/'Results.md').write_text('\n'.join(lines))
