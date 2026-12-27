import os, json
from playwright.sync_api import sync_playwright, expect
assert os.environ['ISOLATED']=='1'
url=os.environ['URL']
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv("CHROMIUM","/usr/bin/chromium"),args=['--no-sandbox','--no-proxy-server'])
 p=b.new_page(reduced_motion="reduce")
 errors=[]; posts=[]
 p.on("pageerror",lambda err:errors.append(str(err)))
 p.on("request",lambda r: posts.append(r.url) if r.method=='POST' else None)
 p.goto(url+'/checker#ai')
 expect(p.locator('.aiTitle')).to_have_text('Likely destination agrees',timeout=12000)
 for width in (320,390,1280):
  p.set_viewport_size({'width':width,'height':870})
  for key,label in [('Reverse direction','Possible reversed move'),('Unclear','Check the wording'),('New venue','Likely destination agrees')]:
   p.get_by_role('button',name=key,exact=True).click()
   expect(p.locator('.aiTitle')).to_have_text(label)
   p.locator('.aiReplay summary').click()
   expect(p.locator('.aiHistoryRow strong')).to_have_text({'Reverse direction':['Agrees','Conflicts'],'New venue':['Conflicts','Agrees'],'Unclear':['Review','Review']}[key])
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth && document.querySelector("dialog").scrollWidth<=document.querySelector("dialog").clientWidth+1')
  if width==1280:p.screenshot(path='/tmp/venue-preview.png')
 p.keyboard.press('Escape')
 original=p.request.get(url+'/api').json()
 for words,label in [('Moved from North Lawn to Central Arena.','Likely destination agrees'),('We switched from Central Arena to North Lawn.','Possible reversed move'),('Central Arena or North Lawn?','Check the wording')]:
  p.fill('#draft',words+' 24 Oct 2026 at 6 PM.')
  expect(p.locator('#result .aiTitle')).to_have_text(label)
  expect(p.locator('#copyDraft')).to_have_count(0)
  expect(p.locator('#result h2')).to_have_text('Review needed')
 assert not posts,posts
 p.click('#quickDemo')
 p.get_by_role('button',name='Run demo').click()
 expect(p.locator('#demoRun .aiTitle')).to_have_text('Likely destination agrees',timeout=55000)
 count=len(posts)
 p.get_by_role('button',name='Reverse direction').click()
 expect(p.locator('.aiLab .aiTitle')).to_have_text('Possible reversed move')
 with p.expect_download() as download:p.click('#proofFile')
 d=json.loads(download.value.path().read_text())
 assert d['proof']['match'] and d['proof']['approvalEntry']!=d['proof']['latestEvidence'] and d['proof']['latestEvidence']
 assert len(posts)==count and p.request.get(url+'/api').json()==original
 assert not errors,errors
 print('PASS local inference, read-only, 3 widths, proof references, reversed and uncertain messages, no approval writes')
