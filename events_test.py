"""Run only with the isolated test service. Creates and archives synthetic events."""
import json, os, subprocess
from playwright.sync_api import sync_playwright,expect
assert os.environ.get('ISOLATED')=='1'
url=os.environ['URL']
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox','--no-proxy-server'])
 p=b.new_page(viewport={'width':1360,'height':900},reduced_motion='reduce')
 p.set_default_timeout(6000)
 p.on('pageerror',lambda error:print(error))
 from test_account import register_test_account
 register_test_account(p)
 p.goto(url+'/organizer')
 initial=p.request.get(url+'/api').json()
 expect(p.locator('.hero small')).to_contain_text('Synthetic Demo')
 def click(label):p.get_by_role('button',name=label,exact=True).click()
 def fill(name,value):p.fill('input[name='+name+']',value)
 def board():return p.request.get(url+'/api?event='+p.input_value('#switchEvent')).json()
 def create(name,venue):
  p.click('[data-action=create]')
  for k,v in dict(name=name,organizer='Sky Club',description='An open evening',contact='team@example.org',venue=venue,date='2027-06-15',time='20:00').items():fill(k,v)
  click('Review event')
  click('Confirm & create')
  expect(p.locator('h1')).to_have_text(name)
  expect(p.locator('.hero small')).to_contain_text('Your Event')
  expect(p.locator('article .pending')).to_have_count(4)
  assert not p.locator('article .ok').count()
  return board()
 one=create('Lunar Night','Grand Plaza')
 def check(index,text,result):
  card=p.locator('article').nth(index)
  card.locator('.bottom button').click()
  if not p.locator('#channelText').count(): p.click('dialog .primary')
  p.fill('#channelText',text)
  expect(p.locator('#sourceResult h3')).to_have_text(result)
  p.click('dialog .primary')
  expect(p.locator('dialog')).not_to_be_visible()
 message="For club members only\nVenue: Grand Plaza\n15 June 2027\n8:00 PM"
 check(1,message.split('15 June')[0],'Needs review')
 check(1,message+' or 9:00 PM','Needs review')
 for i in [1,2,3]:check(i,message,'All three details match')
 expect(p.locator('.meter b')).to_have_text('75%')
 click('Manage Event')
 fill('venue','West Field')
 click('Review changes')
 click('Confirm & save')
 expect(p.locator('.meter b')).to_have_text('0%')
 expect(p.locator('article .bad')).to_have_count(3)
 check(2,message,'Outdated')
 check(1,message.replace('Grand Plaza','West Field'),'All three details match')
 expect(p.locator('.meter b')).to_have_text('25%')
 one=board()
 assert 'club members' not in json.dumps(one)
 assert one['approved']['venue']=='West Field'
 assert json.loads(subprocess.check_output(['node','board.mjs',one['id']]))==one
 assert p.request.post(url+'/api?event='+one['id'],data=dict(action='all',id=one['id'],revision=one['revision'])).status>=400
 p.goto(url+'/checker')
 expect(p.locator('.channelCounts')).to_contain_text('2 outdated')
 p.locator('#channels').screenshot(path='/tmp/eventsync-private-cards.png')
 p.click('#reviewChanges')
 expect(p.locator('#changeReview [aria-label=Unchecked]')).to_have_count(1)
 expect(p.locator('#changeReview del')).to_have_text('Grand Plaza')
 p.locator('#channels article').nth(3).locator('.bottom button').click()
 expect(p.locator('dialog del')).to_have_text('Grand Plaza')
 p.keyboard.press('Escape')
 p.goto(url+'/organizer')
 expect(p.locator('h1')).to_have_text('Lunar Night')
 p.set_viewport_size(dict(width=320,height=850))
 two=create('Solar Music','East Hall')
 assert len({initial['id'],one['id'],two['id']})==3
 assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
 p.select_option('#switchEvent',one['id'])
 expect(p.locator('h1')).to_have_text('Lunar Night')
 assert board()==one
 p.click('.demo button')
 click('Start walkthrough')
 p.wait_for_selector('.guide')
 expect(p.locator('.hero small')).to_contain_text('Guided Demo')
 assert not p.locator('#switchEvent').count()
 click('Exit demo')
 expect(p.locator('h1')).to_have_text('Lunar Night')
 assert board()==one
 click('Live persistence proof')
 expect(p.locator('dialog h2')).to_have_text('Persistence verified', timeout=30000)
 click('Done')
 click('Manage Event')
 click('Archive event')
 click('Archive')
 click('Restore event')
 click('Restore')
 click('Manage Event')
 p.keyboard.press('Escape')
 assert not board()['archived']
 recovered=json.loads(subprocess.check_output(['node','board.mjs',two['id']]))
 assert recovered==two
 assert p.request.get(url+'/api').json()==initial
 assert p.request.get(url+'/api?judge='+one['id']).status==410
 print('PASS event creation, management, archive, isolation and fresh recovery',one['id'],two['id'])
