from load import server,url,here
from playwright.sync_api import sync_playwright
import json,os
output={}
with server(),sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox','--no-proxy-server'])
 for route in ['/checker','/live/pulse']:
  p=b.new_page(viewport=dict(width=390,height=850))
  p.add_init_script("""window.shifts=[];new PerformanceObserver(l=>{for(const e of l.getEntries())if(!e.hadRecentInput)window.shifts.push({score:e.value,items:e.sources.map(s=>[s.node?.id||s.node?.className||s.node?.nodeName,s.previousRect.y,s.currentRect.y])})}).observe({type:'layout-shift',buffered:true})""")
  p.goto(url+route)
  p.wait_for_timeout(1800)
  output[route]=p.evaluate("window.shifts")
  print(route,output[route])
(here/'shifts.json').write_text(json.dumps(output,indent=2))
