import os
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv("CHROMIUM","/usr/bin/chromium"),args=['--no-sandbox','--no-proxy-server'])
 for width,mode in [(1360,'full'),(390,'skip'),(360,'reduce')]:
  p=b.new_page(viewport={'width':width,'height':850},reduced_motion='reduce' if mode=='reduce' else 'no-preference')
  p.set_default_timeout(15000)
  p.goto(os.getenv('URL','http://127.0.0.1:3000')+'/organizer')
  p.click('.demo button')
  p.click('dialog .primary')
  p.click('.guide button')
  p.click('dialog .primary')
  if mode!='reduce':
   p.wait_for_selector('.liveScan .checking',timeout=3500)
   assert p.locator('.liveScan .scanSteps>div').count()==4
   assert p.locator(".liveScan .branches g").count()==4
   assert p.locator(".liveScan .flowing .packet").first.evaluate("e=>getComputedStyle(e).animationName")=="transmit"
   if mode=='skip':p.click('.liveScan button')
   else:
    p.wait_for_selector('.liveScan .scanSteps .checked:nth-child(3)')
    expect(p.locator('.liveScan .scanSteps .bad').first).to_have_text('Outdated')
  expect(p.locator('.meter b')).to_have_text('0%')
  assert p.locator('article mark').count()==4
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
  print('PASS',width,mode)
  p.close()
