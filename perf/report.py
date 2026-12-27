"""Generate the comparison from saved samples, including the paired repeats."""
import json
from pathlib import Path
from statistics import median

root = Path(__file__).parent
def read(name):
    return json.loads((root/(name+".json")).read_text())

lines = ["# EventSync performance and reliability", "",
"Local production-mode HTTP, disposable synthetic boards, official local Irys Blackboard MCP and headless Chromium. Each arrow goes from the archived baseline to the updated build. Times are milliseconds. See README.md for workloads and sampling. No public traffic or deployment.", ""]
def table(title, fields):
    lines.extend(["## "+title,""," | ".join(fields)," | ".join(["---"]*len(fields))])
def row(*values):
    lines.append(" | ".join(str(round(v,5) if isinstance(v,float) else v) for v in values))
def note(s):
    lines.extend(["",s,""])
def pair(name):
    return [read(prefix+name) for prefix in ("before/","")]
def change(values):
    return " → ".join(str(round(v,5) if isinstance(v,float) else v) for v in values)

table("Shared campus address",["Stage","HTTP 200 out of 70","Successful median"])
for stage in ["page","decision","refresh"]:
    groups=[[r["ms"] for r in data if r["stage"]==stage and r["status"]==200] for data in pair("campus")]
    row(stage,change(map(len,groups)),change(map(median,groups)))
note("Seventy arrivals at 250 ms intervals with one refresh after 30 seconds. HTML, schedule and QR requests now have independent budgets. The simulation retains the original fixed refresh interval. Real clients also stagger their requests. These limits still need validation at a larger campus gate.")
table("Original load benchmark",["Endpoint","Clients","HTTP 200","Median","p95","Successes/s"])
loads=pair("load")
for a,b in zip(*(d["summary"] for d in loads)):
    if a["route"]=="warm":continue
    assert (a["route"],a["clients"],sum(a["codes"].values()))==(b["route"],b["clients"],sum(b["codes"].values()))
    row(a["route"],a["clients"],change(f"{x['codes']['200']}/{sum(x['codes'].values())}" for x in [a,b]),*[change([a[k],b[k]]) for k in ("median","p95","ok_per_sec")])
note("20 sequential approval writes had median "+change(d["writes"]["median"] for d in loads)+" and p95 "+change(d["writes"]["p95"] for d in loads)+". Both races accepted one writer and rejected seven stale revisions with HTTP 409. The final burst shares the prior traffic window. Its latency measures successful requests only.")
table("Repeat runs at 15 clients",["Endpoint","Baseline p95 samples","Updated p95 samples","Median of p95s"])
for route in ["/","/api","/api/live/pulse","same-IP burst"]:
    groups=[[next(r for r in read(f"pairs/{build}7-{i}")["summary"] if r["clients"]==15 and r["route"]==route) for i in range(1,4)] for build in ["old","new"]]
    row(route,*[", ".join(str(r["p95"]) for r in g) for g in groups],change(median(r["p95"] for r in g) for g in groups))
note("Three additional pairs in alternating order. The initial attendee and dashboard p95 regressions did not repeat consistently. Each ordinary cell has only 45 requests, so treat timing differences as directional. All three bursts went from 40 to 60 successes.")
table("Chromium medians",["Viewport","Page","LCP","Layout shift (CLS)","Ready","Transferred bytes"])
old,new=pair("browser")
for w in [390,1360]:
    for path in ["/","/checker","/live/pulse"]:
        groups=[[r for r in data if r["width"]==w and r["route"]==path] for data in [old,read("layout") if path=="/checker" else new]]
        row(w,path,*[change(median(r[k] for r in g) for g in groups) for k in ("lcp","cls","ready","bytes")])
note("Five fresh contexts per cell. Initial updated mobile checker CLS was "+str(round(median(r["cls"] for r in new if r["width"]==390 and r["route"]=="/checker"),5))+". After hiding organizer controls before first paint, check_layout.py repeated both checker viewports with identical timing. The table uses layout.json for these cells. Short lab observations cannot establish field Core Web Vitals.")
table("Checker and memory",["Metric","Before","After"])
ocr=[[r["ocr_ms"] for r in d if r["ocr_ms"] is not None] for d in pair("inputs")]
row("First poster",*[g[0] for g in ocr])
row("Median of ten posters",*map(median,ocr))
comp=pair("comparison")
for k,name in [("irys","Irys recovered"),("stateless","Manually supplied current approval"),("staleReference","Manually supplied old approval")]:
    row(name+" out of 50",*[d[k] for d in comp])
row("Cold recoveries preserving approval after late input out of five",*[len(d["recovery"]) for d in comp])
row("Median cold start",*[median(r["coldMs"] for r in d["recovery"]) for d in comp])
for key in ("cached","supplied","freshRead"):
    row(key+" p95",*[d["timings"][key]["p95"] for d in comp])
note("40 synthetic text samples and ten local OCR samples, scored by exact conflict set. Both current-reference checkers now agree. The stateless checker given just an ID abstains. Irys supplies persistent approved context. Parsing improvements are shared. No estimate of real-world accuracy follows from this fixture set.")
table("Full MCP history",["Entries","Serialized bytes","Read p95"])
for a,b in zip(*(d["growth"] for d in comp)):
    row(a["entries"],change([a["bytes"],b["bytes"]]),change([a["p95"],b["p95"]]))
note("Raw board size continues to grow. The following separate test uses approval changes and compares HTTP bodies on the updated build. It measures the cost of requesting the full board versus the compact routes, independently of MCP storage.")
table("Updated HTTP payload sizes in bytes",["Revisions","Full /api","/api/current","/api/history","Decisions in page"])
for r in read("history"):
    row(*[r[k] for k in ["entries","full","current","history","items"]])
note("Repeated checks can use the compact head at the same revision. Initial loads and changed revisions still fetch full state. The guest projection depends on the single-writer lock. Before horizontal scaling, add shared invalidation and rate limiting, and profile long-lived boards.")
(root/"Before-after.md").write_text("\n".join(lines))
