from playwright.sync_api import sync_playwright,expect
import io,os
from PIL import Image,ImageDraw,ImageFont
img=Image.new('RGB',(1100,600),'#ffcc80')
draw=ImageDraw.Draw(img)
for i,line in enumerate(['PULSE FEST','Venue: North Lawn','25 October 2026','7:30 PM']):
 draw.text((65,40+130*i),line,font=ImageFont.truetype('DejaVuSans-Bold.ttf',78),fill='#101010')
buf=io.BytesIO()
img.save(buf,'PNG')
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv("CHROMIUM","/usr/bin/chromium"),args=['--no-sandbox','--no-proxy-server'])
 for width in (1360,390):
  p=b.new_page(viewport={'width':width,'height':860})
  p.on('pageerror',lambda e:print(e))
  p.on('console',lambda m:print(m.text[:180]) if m.type=='error' else None)
  url=os.getenv('URL','http://127.0.0.1:4188')
  p.goto(url+'/organizer')
  p.wait_for_selector('article')
  board=p.request.get(url+'/api').json()
  requests=[]
  p.on('request',lambda r:requests.append((r.url,r.method)))
  p.click('.scanOpen')
  p.locator('input[type=file]').set_input_files(dict(name='test.png',mimeType='image/png',buffer=buf.getvalue()))
  p.wait_for_selector(".report h3",timeout=18000)
  print(width,p.input_value('textarea'),p.inner_text('.hint'),p.inner_text('.report'))
  assert p.locator('.report mark').count()==3
  p.click('.report summary')
  assert 'Central Arena' in p.inner_text('.report details')
  assert p.evaluate("document.querySelector('dialog').scrollWidth<=document.querySelector('dialog').clientWidth")
  for tab,msg,count in [('WhatsApp','🎉 Join us at North Lawn on Oct 24, 2026 at 6 PM!',1),('Email','Subject: Pulse Fest\nVenue: Central Arena\nDate: 2026-10-24\nTime: 18:00',0),('Email','Venue: West Hall\n24 October 2026 at 8:15 pm',2),('WhatsApp','<img src=x> See you soon',0)]:
   p.get_by_role('button',name=tab,exact=True).click()
   p.fill('textarea',msg)
   p.click('.scan .primary')
   p.wait_for_selector('.report h3')
   assert p.locator('.report mark').count()==count,p.inner_text('.report')
   if not count: assert ('Incomplete' if 'soon' in msg else 'All three') in p.inner_text('.report')
  assert all((u.startswith(url) or u.startswith('blob:')) and m=='GET' for u,m in requests),requests
  assert board==p.request.get(url+'/api').json()
  print('PASS scans, read-only')
  p.close()
 if os.getenv('ISOLATED'):
  p=b.new_page()
  p.goto(url+'/organizer')
  p.click('.scanOpen')
  p.get_by_role('button',name='WhatsApp',exact=True).click()
  p.fill('textarea','South Hall on 11 November 2026 at 7:30 PM')
  a=b.new_page()
  a.goto(url+'/organizer')
  a.click('text=Manage Event')
  for k,v in dict(venue='South Hall',date='2026-11-11',time='19:30').items():a.fill('[name='+k+']',v)
  a.click('text=Review changes')
  a.click('text=Confirm & save')
  a.wait_for_selector('.facts:has-text("South Hall")')
  p.click('.scan .primary')
  expect(p.locator('.report h3')).to_have_text('All three fields match')
  a.click('#reset')
  a.click('dialog .primary')
  a.wait_for_selector('.facts:has-text("Central Arena")')
  print('PASS cross-tab approval')
