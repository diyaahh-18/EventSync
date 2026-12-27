import os,io
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright, expect
assert os.environ['ISOLATED']=='1'
url=os.environ['URL']
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox','--no-proxy-server'])
 p=b.new_page(permissions=['clipboard-read','clipboard-write'])
 p.set_default_timeout(7000)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto(url+"/studio")
 expect(p.locator('.channel')).to_have_count(5)
 expect(p.locator('.master .badge')).to_have_text('2 conflicts require attention')
 expect(p.locator('.compare del')).to_have_text('Room 102')
 expect(p.locator('.compare ins')).to_have_text('Main Auditorium, Block B')
 p.evaluate(Path('node_modules/axe-core/axe.min.js').read_text())
 def audit():
  p.wait_for_timeout(300)
  violations=p.evaluate("async()=> (await axe.run({runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}})).violations.map(v=>[v.id,v.nodes.map(n=>n.target)])")
  assert not violations,violations
  for w in (320,360,390,580,680,700,768,880,960,1024,1150,1280,1440,1920):
   p.set_viewport_size(dict(width=w,height=870))
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),w
  p.set_viewport_size(dict(width=1360,height=860))
 audit()
 p.click('.actions button:first-child')
 expect(p.locator('.actions button:first-child')).to_have_text('Copied')
 assert 'Main Auditorium' in p.evaluate('navigator.clipboard.readText()')
 with p.expect_download() as result:p.locator('.actions button').nth(1).click()
 assert Image.open(result.value.path()).size==(1080,1080)
 p.click('.sync')
 expect(p.locator('.master .badge')).to_have_text('1 conflict requires attention')
 p.locator('.channel').nth(1).click()
 expect(p.locator('.compare del')).to_have_text('17:00 IST')
 p.click('.sync')
 expect(p.locator('.master .badge')).to_have_text('All 5 channels verified')
 p.reload()
 p.evaluate(Path("node_modules/axe-core/axe.min.js").read_text())
 expect(p.locator('.master .badge')).to_have_text('All 5 channels verified')
 for n,sel in [(2,'.web'),(3,'.email'),(0,'.insta')]:
  p.locator('.channel').nth(n).click()
  expect(p.locator(sel)).to_be_visible()
 p.click('.edit')
 p.fill('[name=venue]','Studio 42')
 p.click('dialog .primary')
 expect(p.locator('.facts')).to_contain_text('Main Auditorium')
 p.click('dialog .primary')
 expect(p.locator('.master .badge')).to_have_text('4 conflicts require attention')
 p.locator('.channel').last.click()
 expect(p.locator('.phone')).to_contain_text('Studio 42')
 p.eval_on_selector('.qrbox img','e=>e.decode()')
 assert p.eval_on_selector('.qrbox img','e=>e.naturalWidth>0')
 assert 'Studio 42' in p.request.get(url+'/api/live/tech').text()
 with p.expect_download() as result:p.click('[download="EventSync.svg"]')
 assert '<svg' in result.value.path().read_text()
 with p.expect_download() as result:p.click('.phone button')
 assert 'Studio 42' in result.value.path().read_text()
 audit()
 p.locator('nav button').last.click()
 p.fill('textarea','Venue: Room 102 on Oct 24, 2026 at 5 PM')
 p.click('.audit button.primary')
 expect(p.locator('.report del')).to_have_count(2)
 expect(p.locator('.timeline')).to_contain_text('Studio 42')
 audit()
 p.select_option('select','')
 expect(p.locator('.facts')).to_contain_text('Central Arena')
 p.select_option('select','tech')
 expect(p.locator('.facts')).to_contain_text('Studio 42')
 assert not errors,errors
 print('PASS React master edit, sync, clipboard, downloads, attendee QR, audit, 14 widths and axe checks')
