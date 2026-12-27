import os,io,zipfile,datetime
from PIL import Image,ImageDraw,ImageFont
from playwright.sync_api import sync_playwright,expect
from test_account import register_test_account
assert os.environ['ISOLATED']=='1'
url=os.environ['URL']
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox','--no-proxy-server'])
 p=b.new_page(permissions=['clipboard-read','clipboard-write'])
 guest=b.new_page(viewport=dict(width=360,height=810))
 for tab in [p,guest]:
  tab.set_default_timeout(8000)
  tab.on('pageerror',lambda e:print(str(e)[:120],flush=True))
 user=register_test_account(p)
 pulse=p.request.get(url+'/api').json()
 first=dict(venue='Old Hall',date=(datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=5,minutes=30)))+datetime.timedelta(hours=3)).strftime('%Y-%m-%d'),time=(datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=5,minutes=30)))+datetime.timedelta(hours=3)).strftime('%H:%M'))
 created=p.request.post(url+'/api',data=dict(action='create',id=pulse['id'],revision=pulse['revision'],details=first,profile=dict(name='Nova Live',organizer='Club',contact='private@example.org',description='secret'))).json()
 assert p.request.post(url+'/api?event='+created['id'],data=dict(action='check',id=created['id'],revision=created['revision'],index=2,samples=first)).ok
 p.goto(url+'/checker')
 p.select_option('#switchEvent',created['id'])
 expect(p.locator('#openLive')).to_contain_text('Private')
 p.click('#openLive')
 p.click('dialog .primary')
 p.wait_for_selector('.liveCode')
 route=p.get_attribute('.liveCode a','href')
 assert route.startswith('/live/') and len(route)==54
 guest.goto(url+route)
 expect(guest.locator('#decision')).to_contain_text('Old Hall')
 assert set(guest.request.get(url+'/api'+route).json())=={'name','approved','approvedAt','verifiedAt'}
 assert guest.request.get(url+'/api?event='+created['id']).status==404
 qr=guest.request.get(url+'/api'+route+'/qr').body()
 p.keyboard.press('Escape')
 p.click('[data-action=manage]')
 p.fill('[name=venue]','New Hall')
 p.fill('[name=reason]','Heavy rain')
 p.click('dialog .primary')
 p.click('dialog .primary')
 expect(p.locator('.urgent')).to_be_visible()
 guest.click('#refresh')
 expect(guest.locator('#decision')).to_contain_text('New Hall')
 assert guest.request.get(url+'/api'+route+'/qr').body()==qr
 p.click('#historyLive')
 expect(p.locator('.decisionList')).to_contain_text('Heavy rain')
 expect(p.locator('.decisionList')).to_contain_text(user['username'])
 p.keyboard.press('Escape')
 p.click('#exportLive')
 expect(p.locator('.noticeText')).to_contain_text('Old Hall to New Hall')
 with p.expect_download() as result:p.click('dialog .primary')
 with zipfile.ZipFile(result.value.path()) as z:
  assert len(z.namelist())==5 and b'New Hall' in z.read('Email.txt')
  for name in ['Live-QR.png','Instagram-poster.png']:
   image=Image.open(io.BytesIO(z.read(name)))
   if os.getenv("DECODE_QR"):
    import zxingcpp
    assert zxingcpp.read_barcode(image).text==url+route
 p.keyboard.press('Escape')
 img=Image.new('RGB',(1100,500),'white')
 ImageDraw.Draw(img).text((40,120),'Venue: Old Hall',font=ImageFont.truetype('DejaVuSans-Bold.ttf',88),fill='black')
 buf=io.BytesIO()
 img.save(buf,'PNG')
 file=dict(name='test.png',mimeType='image/png',buffer=buf.getvalue())
 guest.set_input_files('#photo',file)
 expect(guest.locator('#changes')).to_contain_text('Old Hall',timeout=25000)
 expect(guest.locator('#changes')).to_contain_text('New Hall')
 p.set_input_files('#scanImage',file)
 slider=p.locator('.wipe input')
 expect(slider).to_be_enabled(timeout=25000)
 slider.fill("50")
 expect(p.locator('.editorNote')).to_contain_text('Corrected on the left')
 p.keyboard.press('Escape')
 p.click('#openLive')
 p.click('#stopLive')
 p.click('dialog .primary')
 expect(p.locator('#openLive')).to_contain_text('Private')
 guest.click('#refresh')
 expect(guest.locator('#decision')).to_contain_text('unavailable')
 assert guest.request.get(url+route).status==404
 assert guest.request.get(url+'/api'+route+'/qr').status==404
 print('PASS live approval, QR stability, sharing, revocation, urgency, history, ZIP and attendee OCR',flush=True)
 p.click('#quickDemo')
 p.click('dialog .primary')
 expect(p.locator('#demoRun .irysNet g.stale')).to_have_count(4,timeout=14000)
 expect(p.locator('#demoRun')).to_contain_text('An old invitation arrives',timeout=18000)
 expect(p.locator('#demoRun [data-result=stale]')).to_have_count(1)
 expect(p.locator('#demoRun [data-result=stale]')).to_contain_text('WhatsApp')
 expect(p.locator('#demoRun .netHub')).to_contain_text('Central Arena')
 expect(p.locator('#demoRun')).to_contain_text('Verified after restart',timeout=40000)
 expect(p.locator('#demoRun [data-result=matched]')).to_have_count(4)
 assert p.request.get(url+'/api').json()==pulse
 print('PASS isolated rapid judge demo with fresh Irys reader')
 import json
 with p.expect_download() as file:p.click('#proofFile')
 evidence=json.loads(file.value.path().read_text())
 assert evidence['proof']['match'] and evidence['proof']['approved']['venue']=='Central Arena'
 assert [len(c['conflicts']) for c in evidence['checks']]==[0,4,0,1,0]
 p.click('#replayRun')
 expect(p.locator('#memoryFrame')).to_contain_text('Original decision')
 p.locator('#memoryTrack').evaluate("e=>{e.value=6;e.dispatchEvent(new Event('input'))}")
 expect(p.locator('#memoryFrame')).to_contain_text('Evidence only')
 expect(p.locator('#memoryFrame [data-result=stale]')).to_have_count(1)
 expect(p.locator('#memoryFrame .netHub')).to_contain_text('Central Arena')
 p.click('#nextStep')
 expect(p.locator('#memoryFrame [data-result=stale]')).to_have_count(0)
 p.keyboard.press('Escape')
 p.click('#brief')
 p.locator('.brief summary').last.click()
 p.click('#pilotCopy')
 assert 'five campus teams' in p.evaluate('navigator.clipboard.readText()')
 with p.expect_download() as file:p.click('#pilotSheet')
 assert 'missed_conflicts' in file.value.path().read_text()
 print('PASS evidence, pilot invitation and worksheet')
 p.keyboard.press('Escape')
 guest.goto(url+'/live/pulse')
 guest.fill('#inviteText','Venue: North Lawn\nOctober 25, 2026 at 9 PM')
 guest.click('#verifyInvite')
 expect(guest.locator('#inviteResult del')).to_have_count(3)
 guest.fill('#inviteText','Venue: Central Arena\nOctober 24, 2026 at 6 PM')
 guest.click('#verifyInvite')
 expect(guest.locator('#inviteResult')).to_contain_text('Venue, date and time match.')
 guest.fill('#inviteText','Just come along')
 guest.click('#verifyInvite')
 expect(guest.locator('#inviteResult')).to_contain_text('Couldn’t detect')
 print('PASS read-only replay and guest invite checks')
