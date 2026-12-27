"""Repeat both checker viewports after the final header change, same timing as browser_perf."""
from load import server,url,here,stats
from playwright.sync_api import sync_playwright
import os,json
report=[]
with server() as origin,sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox','--no-proxy-server'])
 for w in [1360,390]:
  for i in range(5):
   p=b.new_page(viewport=dict(width=w,height=850))
   p.add_init_script("""window.lcp=null;window.cls=0;new PerformanceObserver(l=>{for(const e of l.getEntries())window.lcp=e.startTime}).observe({type:'largest-contentful-paint',buffered:true});new PerformanceObserver(l=>{for(const e of l.getEntries())if(!e.hadRecentInput)window.cls+=e.value}).observe({type:'layout-shift',buffered:true})""")
   p.goto(url+'/checker')
   p.wait_for_selector('#channels article')
   ready=p.evaluate('performance.now()')
   p.wait_for_timeout(1100)
   r=p.evaluate("""()=>({lcp,cls,bytes:performance.getEntriesByType('resource').concat(performance.getEntriesByType('navigation')).reduce((n,r)=>n+r.transferSize,0)})""")
   report.append(dict(width=w,route='/checker',ready=ready,**r))
   p.close()
  print(w,stats([r['cls'] for r in report[-5:]]),flush=True)
 (here/'layout.json').write_text(json.dumps(report,indent=2))
