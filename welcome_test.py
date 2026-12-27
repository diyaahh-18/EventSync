import os
from playwright.sync_api import sync_playwright,expect

url=os.environ['URL']
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox','--no-proxy-server'])
 p=b.new_page()
 p.set_default_timeout(12000)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 for w in (1440,390,320,768,820,1050,1280):
  p.set_viewport_size({'width':w,'height':940})
  for route in ['/','/about','/checker']:
   p.goto(url+route)
   p.wait_for_selector('#channels article' if route=='/checker' else 'h1')
   p.evaluate('document.fonts.ready')
   if w in (1440,390) and route=='/':
    p.wait_for_timeout(2150)
    p.screenshot(path='/tmp/welcome'+str(w)+'.png')
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),(route,w)
   if w<=800 and route=='/':
    p.click('button');p.click('nav a[href="/about"]')
    expect(p).to_have_url(url+'/about')
 for size in (1440,375):
  p.set_viewport_size({'width':size,'height':900})
  p.goto(url)
  before=p.request.get(url+'/api').json()
  p.click('#move')
  expect(p.locator('.sample.outdated')).to_have_count(4,timeout=30000)
  expect(p.locator('#action')).to_be_enabled()
  p.wait_for_timeout(900)
  p.screenshot(path='/tmp/cards'+str(size)+'.png')
  p.click('#action')
  expect(p.locator('.sample.outdated')).to_have_count(0,timeout=16000)
  expect(p.locator('.preview b')).to_have_text(['Central Arena']*4)
  p.click('#late')
  expect(p.locator('#receipt')).to_contain_text('Reader PID',timeout=32000)
  expect(p.locator('.sample.outdated')).to_have_count(1)
  expect(p.locator('.s2 .preview b')).to_have_text('North Lawn')
  expect(p.locator('.node b').last).to_have_text('Central Arena · Still approved')
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
  p.screenshot(path='/tmp/memory'+str(size)+'.png')
  p.click('.reset')
  expect(p.locator('.preview b')).to_have_text(['North Lawn']*4)
  assert before==p.request.get(url+'/api').json()
 p.emulate_media(reduced_motion='reduce')
 p.goto(url)
 animations=p.evaluate('document.getAnimations().map(a=>[a.animationName,a.transitionProperty,a.effect.target.outerHTML.slice(0,80)])');assert not animations,animations
 p.click('.buttons a.alt')
 expect(p.locator('#draft')).to_be_focused()
 p.click('.bar strong a')
 p.click('.finish a.alt')
 p.wait_for_selector('dialog[open]')
 assert not errors,errors
 print('PASS homepage, about, mobile navigation, four-card dashboard, draft and demo links, reduced motion')
