import os
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv("CHROMIUM","/usr/bin/chromium"),args=['--no-sandbox'])
 p=b.new_page(viewport=dict(width=1360,height=1060))
 p.on('pageerror',lambda e:print(e))
 p.goto(os.getenv('URL','http://127.0.0.1:4173')+'/organizer')
 p.wait_for_selector('article',timeout=3500)
 p.wait_for_timeout(500)
 p.screenshot(path='/tmp/s.png')
 p.set_viewport_size(dict(width=390,height=840))
 p.screenshot(path='/tmp/m.png')
 p.set_default_timeout(4000)
 def click(name):p.get_by_role('button',name=name,exact=True).first.click()
 assert p.locator('.bad').count()==2
 click('Manage Event')
 for k,v in dict(venue='South Hall',date='2026-11-11',time='19:30').items():p.fill('[name='+k+']',v)
 click('Review changes')
 assert 'Central Arena' in p.inner_text('.facts')
 click('Confirm & save')
 p.wait_for_selector('.facts:has-text("South Hall")')
 assert p.locator('article mark').count()==12
 for i in range(4):
  click('Preview correction')
  assert 'South Hall' in p.inner_text('dialog')
  click('Apply locally')
  p.wait_for_selector('dialog',state='hidden')
 assert p.locator('.ok').count()==4
 click('Timeline')
 click('Load old invitation')
 p.wait_for_selector('summary:has-text("Late invitation")')
 p.reload()
 p.wait_for_selector('.bad')
 assert p.locator('.bad').count()==1 and 'South Hall' in p.inner_text('.facts')
 click('Reset demo')
 p.locator('dialog .primary').click()
 p.wait_for_selector('.facts:has-text("Central Arena")')
 assert p.locator('.bad').count()==2
 print('PASS UI')
