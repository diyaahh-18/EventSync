import os,io,zipfile,zxingcpp
from PIL import Image
from playwright.sync_api import sync_playwright,expect
assert os.environ.get('ISOLATED')=='1'
def decode(data):
 code=zxingcpp.read_barcode(Image.open(io.BytesIO(data)))
 assert code
 text=code.text
 print(text)
 assert 'Central Arena' in text and '18:00 IST' in text and '2026-10-24' in text and 'http' not in text
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv("CHROMIUM","/usr/bin/chromium"),args=['--no-sandbox','--no-proxy-server'])
 p=b.new_page()
 p.on('pageerror',lambda e:print(e))
 p.goto(os.environ['URL']+'/checker')
 p.wait_for_selector('#openLive',timeout=6500)
 p.evaluate('document.fonts.ready')
 p.wait_for_timeout(500)
 for w in [1280,320,390,768,1101]:
  p.set_viewport_size(dict(width=w,height=900))
  p.screenshot(path=f'/tmp/clean{w}.png',full_page=True)
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),w
 p.click('#openLive')
 expect(p.locator('dialog')).to_contain_text('Offline copy')
 for selector in ['.liveActions [download$=png]','#qrPrint']:
  with p.expect_download() as d:p.click(selector)
  decode(d.value.path().read_bytes())
 p.keyboard.press('Escape')
 p.click('#exportLive')
 with p.expect_download() as d:p.click('dialog .primary')
 with zipfile.ZipFile(d.value.path()) as z:
  decode(z.read('Event-QR.png'))
  assert b'http' not in z.read('WhatsApp.txt')
 p.keyboard.press('Escape')
 p.click('[data-action=manage]')
 p.fill('[name=venue]','Studio 45')
 p.click('dialog .primary')
 p.click('dialog .primary')
 expect(p.locator('.facts')).to_contain_text('Studio 45')
 data=p.request.get(os.environ['URL']+'/api/live/pulse/qr').body()
 updated=zxingcpp.read_barcode(Image.open(io.BytesIO(data))).text
 assert 'Studio 45' in updated and 'Central Arena' not in updated
 print('PASS offline preview QR and replacement')
