import os
from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv("CHROMIUM","/usr/bin/chromium"),args=['--no-sandbox','--no-proxy-server'])
 p=b.new_page()
 p.on('pageerror',lambda e:print(str(e)[:180]))
 p.on('console',lambda m:print(m.text[:180]) if m.type=='error' else None)
 p.goto(os.getenv('URL','http://127.0.0.1:4190')+'/organizer')
 p.wait_for_selector('article',timeout=4500)
 for width in [320,360,390,768,912,1024,1440,1600]:
  p.set_viewport_size(dict(width=width,height=900))
  assert p.evaluate('''()=>{let a=document.querySelector("#historyBtn").getBoundingClientRect(),b=document.querySelector("#reset").getBoundingClientRect();return document.documentElement.scrollWidth<=innerWidth && !(a.right>b.left&&a.top<b.bottom&&a.bottom>b.top)}'''),width
 p.evaluate(Path('node_modules/axe-core/axe.min.js').read_text())
 violations=p.evaluate("async()=> (await axe.run({runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}})).violations.map(v=>[v.id,v.nodes.map(n=>n.target)])")
 print('AA findings',violations)
 p.keyboard.press('Tab')
 assert p.evaluate("document.activeElement.matches(':focus-visible')")
 assert not violations
