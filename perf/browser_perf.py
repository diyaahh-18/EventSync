from load import server,url,here,clock,stats
from playwright.sync_api import sync_playwright
import os,json,base64
from cases import cases
report=[]
with server() as origin,sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox','--no-proxy-server'])
 for w in [1360,390]:
  for route,selector in [('/','#move'),('/checker','#channels article'),('/live/pulse','#decision')]:
   for i in range(5):
    p=b.new_page(viewport=dict(width=w,height=850))
    p.add_init_script("""window.lcp=null;window.cls=0;new PerformanceObserver(l=>{for(const e of l.getEntries())window.lcp=e.startTime}).observe({type:'largest-contentful-paint',buffered:true});new PerformanceObserver(l=>{for(const e of l.getEntries())if(!e.hadRecentInput)window.cls+=e.value}).observe({type:'layout-shift',buffered:true})""")
    p.goto(url+route)
    p.wait_for_selector(selector)
    if route=='/live/pulse':p.wait_for_function("document.querySelector('#decision').innerText.includes('Central Arena')")
    ready=p.evaluate('performance.now()')
    p.wait_for_timeout(1100)
    r=p.evaluate("""()=>({lcp,cls,bytes:performance.getEntriesByType('resource').concat(performance.getEntriesByType('navigation')).reduce((n,r)=>n+r.transferSize,0)})""")
    report.append(dict(width=w,route=route,ready=ready,**r))
    p.close()
   print(w,route,stats([r['lcp'] for r in report[-5:] if r['lcp']]),flush=True)
 (here/'browser.json').write_text(json.dumps(report,indent=2))
 p=b.new_page()
 p.goto(url+'/checker');p.wait_for_selector('#channels')
 p.evaluate("async()=>{await loadScanner()}")
 rows=[]
 for i,(channel,expected,source) in enumerate(cases,1):
  text=source;elapsed=None
  if channel=='Poster':
   data=base64.b64encode((here/'posters'/f'{i}.png').read_bytes()).decode()
   start=clock()
   text=p.evaluate("""async data=>{let img=new Image();img.src="data:image/png;base64,"+data;await img.decode();return readPoster(img,{})}""",data)
   elapsed=round((clock()-start)*1000,2)
   print(i,elapsed,flush=True)
  rows.append(dict(i=i,channel=channel,expected=expected,text=text,ocr_ms=elapsed))
 (here/'inputs.json').write_text(json.dumps(rows,indent=2))
