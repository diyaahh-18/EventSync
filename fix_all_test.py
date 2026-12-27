"""Independent private ZIP checks on disposable event boards."""
from playwright.sync_api import sync_playwright,expect
from test_account import register_test_account
from PIL import Image,ImageDraw,ImageFont
import os,io,zipfile,json
assert os.environ['ISOLATED']=='1'
url=os.environ['URL']
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox','--no-proxy-server'])
 p=b.new_page(viewport={'width':1360,'height':900},reduced_motion='reduce')
 p.set_default_timeout(13000)
 errors=[];downloads=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.on('download',lambda d:downloads.append(d))
 register_test_account(p)
 pulse=p.request.get(url+'/api').json()
 profile=dict(name='Nova Night',organizer='Campus Club',contact='private@example.org',description='')
 old=dict(venue='West Hall',date='2027-10-25',time='19:30')
 new=dict(venue='East Hall',date='2027-10-31',time='20:45')
 def send(route,board,action,**args):
  r=p.request.post(url+route,data=dict(id=board['id'],revision=board['revision'],action=action,**args))
  assert r.ok,r.text()[:100]
  return r.json()
 created=send('/api',pulse,'create',profile=profile,details=old)
 ident=created['id'];route='/api?event='+ident
 def board():return p.request.get(url+route).json()
 def ready():
  expect(p.locator('dialog .primary')).to_have_text('Download all (.zip)')
  expect(p.locator('dialog .primary')).to_be_enabled(timeout=30000)
  assert p.locator('.fixPack canvas').count()==1
 def pack():
  with p.expect_download() as res:p.click('dialog .primary')
  assert res.value.suggested_filename.endswith('.zip')
  with zipfile.ZipFile(res.value.path()) as z:
   assert set(z.namelist())=={'Instagram-poster.png','Website.html','Email.txt','WhatsApp.txt'}
   assert z.testzip() is None
   return {n:z.read(n) for n in z.namelist()}
 p.goto(url+'/checker')
 p.select_option('#switchEvent',ident)
 expect(p.locator('h1')).to_have_text(profile['name'])
 expect(p.locator('#exportLive')).to_have_text('Fix All')
 p.click('#exportLive')
 ready()
 assert Image.open(io.BytesIO(pack()['Instagram-poster.png'])).size==(1080,1350)
 p.keyboard.press('Escape')
 assert board()==created
 img=Image.new('RGB',(1200,1300),'#ffe5ad')
 draw=ImageDraw.Draw(img)
 for i,line in enumerate(['NOVA NIGHT','Sky Club presents','Venue: West Hall','25 October 2027','7:30 PM']):
  draw.text((55,90+215*i),line,font=ImageFont.truetype('DejaVuSans-Bold.ttf',88),fill='#101010')
 buf=io.BytesIO();img.save(buf,'PNG')
 p.locator('article').first.locator('.bottom button').click()
 p.set_input_files('.posterWidget input',dict(name='poster.png',mimeType='image/png',buffer=buf.getvalue()))
 expect(p.locator('#sourceResult h3')).to_have_text('All three details match',timeout=35000)
 p.click('dialog .primary')
 expect(p.locator('dialog')).not_to_be_visible()
 snippets=['Doors open soon <strong>hello</strong>', 'Bring a scarf!', 'Subject: Campus tickets']
 for i,note in enumerate(snippets,1):
  p.locator('article').nth(i).locator('.bottom button').click()
  p.fill('#channelText',note+'\nVenue: West Hall\n25 October 2027\n7:30 PM')
  expect(p.locator('#sourceResult h3')).to_have_text('All three details match')
  p.click('dialog .primary')
  expect(p.locator('dialog')).not_to_be_visible()
 expect(p.locator('article .ok')).to_have_count(4)
 p.click('[data-action=manage]')
 for key,val in new.items():p.fill('[name='+key+']',val)
 p.click('dialog .primary');p.click('dialog .primary')
 expect(p.locator('article .bad')).to_have_count(4)
 before=board()
 assert 'scarf' not in json.dumps(before)
 assert p.request.post(url+route,data=dict(id=ident,revision=before['revision'],action='all')).status==400
 poster_url=url+'/api/poster?event='+ident
 original=p.request.get(poster_url).body()
 p.locator('#channels').screenshot(path='/tmp/fix-all-cards.png')
 p.click('#exportLive');ready()
 expect(p.locator('.fixPack')).to_contain_text('Your artwork')
 p.screenshot(path='/tmp/fix-all-desktop.png')
 for w in [390,320,768]:
  p.set_viewport_size(dict(width=w,height=850))
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth && document.querySelector("dialog").scrollWidth<=document.querySelector("dialog").clientWidth'),w
  if w==320:p.screenshot(path='/tmp/fix-all-mobile.png')
 p.set_viewport_size(dict(width=390,height=850))
 poster_summary=p.locator('.fixPack summary').first
 poster_summary.click()
 canvas=p.locator('.fixPack canvas')
 expect(canvas).to_be_visible()
 assert canvas.bounding_box()['y'] >= poster_summary.bounding_box()['y'] + poster_summary.bounding_box()['height']
 poster_summary.click()
 expect(canvas).not_to_be_visible()
 files=pack()
 for name,note in zip(['Website.html','WhatsApp.txt','Email.txt'],snippets):
  msg=files[name].decode()
  assert all(s in msg for s in ['East Hall','Oct 31, 2027','8:45 PM']),msg
  assert not any(s in msg for s in ['West Hall','25 October','7:30','private@example.org']),msg
  if name=='Website.html':
   html=b.new_page()
   html.set_content(msg)
   assert note in html.locator('main p').inner_text() and not html.locator('strong').count()
   html.close()
  else:assert note in msg
 photo=Image.open(io.BytesIO(files['Instagram-poster.png'])).convert('RGB')
 orig=Image.open(io.BytesIO(original)).convert('RGB')
 assert photo.size==orig.size and photo.tobytes()!=orig.tobytes()
 assert photo.crop((0,0,1200,480)).tobytes()==orig.crop((0,0,1200,480)).tobytes()
 assert board()==before and p.request.get(poster_url).body()==original
 p.keyboard.press('Escape')
 expect(p.locator('article .bad')).to_have_count(4)
 p.locator('article').first.locator('.bottom button').click()
 p.click('dialog .primary')
 p.set_input_files('.posterWidget input',dict(name='Instagram-poster.png',mimeType='image/png',buffer=files['Instagram-poster.png']))
 expect(p.locator('#sourceResult h3')).to_have_text('All three details match',timeout=35000)
 p.keyboard.press('Escape')
 assert board()==before
 p.reload()
 p.click('#exportLive');ready()
 expect(p.locator('.fixPack summary small')).to_have_text(['PNG','New draft · HTML','New draft · TXT','New draft · TXT'])
 template=pack()
 assert all(b'East Hall' in template[n] and b'West Hall' not in template[n] for n in ['Website.html','WhatsApp.txt','Email.txt'])
 assert board()==before
 revised=send(route,before,'manage',profile=profile,details={**new,'venue':'Central Stage'})
 total=len(downloads)
 p.click('dialog .primary')
 expect(p.locator('dialog .primary')).to_have_text('Refresh preview')
 assert len(downloads)==total
 p.click('dialog .primary');ready()
 expect(p.locator('.fixApproved')).to_contain_text('Central Stage')
 assert b'Central Stage' in pack()['Email.txt']
 p.keyboard.press('Escape')
 p.goto(url+'/organizer')
 expect(p.locator('.meter b')).to_have_text('0%')
 p.click('[data-action=pack]');ready()
 p.keyboard.press('Escape')
 assert board()==revised
 send(route,revised,'archive')
 p.goto(url+'/checker');expect(p.locator('h1')).to_have_text(profile['name'])
 assert p.locator('#exportLive').count()==0 and not errors,errors
 print('PASS private Fix All, corrected artwork, source text, fallback, ZIP, stale revision, verification isolation and archive')
