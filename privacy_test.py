"""Exercise two unrelated creator accounts, a guest and a separate Judge Demo."""
import os, secrets
from playwright.sync_api import sync_playwright,expect
from test_account import register_test_account
assert os.environ['ISOLATED']=='1'
url=os.environ['URL']
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox','--no-proxy-server'])
 a,bob,guest=[b.new_page() for _ in range(3)]
 for p in [a,bob,guest]:p.set_default_timeout(8000)
 def get(p,route=''):return p.request.get(url+'/api'+route)
 def post(p,route,body):return p.request.post(url+'/api'+route,data=body)
 def cmd(board,action,**kwargs):return dict(id=board['id'],revision=board['revision'],action=action,**kwargs)
 def listing(p):return [e['id'] for e in get(p,'/events').json()]
 pulse=get(guest).json()
 a.goto(url+'/checker')
 a.click('[data-action=create]')
 expect(a.locator('#personalForm input[name=username]')).to_be_visible()
 expect(a.locator('#personalForm input[name=password]')).to_be_visible()
 assert not a.locator('#googleSlot,.googleSetup,script[src*="accounts.google.com"]').count()
 a.click('#changeAccount')
 login=dict(username='person_'+secrets.token_hex(4),password=secrets.token_urlsafe(24))
 for k,v in login.items():a.fill('#personalForm input[name='+k+']',v)
 a.click('dialog .primary')
 a.wait_for_selector('.eventFields')
 a.keyboard.press('Escape')
 register_test_account(bob)
 def create(p,name):
  image=a.evaluate("""()=>{const c=document.createElement('canvas');c.width=c.height=64;c.getContext('2d',{alpha:false}).fillRect(0,0,64,64);return c.toDataURL('image/webp').split(',')[1]}""")
  return post(p,'/events',cmd(pulse,'create',profile=dict(name=name,organizer='College',description='',contact=''),details=pulse['approved'],poster=image))
 assert create(guest,'Guest event').status==401
 one=create(a,'Private Alpha').json()
 two=create(bob,'Private Beta').json()
 for owner,other,board in [(a,bob,one),(bob,a,two)]:
  ident=board['id']
  assert listing(owner)==[pulse['id'],ident]
  assert listing(guest)==[pulse['id']]
  route='?event='+ident
  assert get(owner,route).json()==board
  poster=get(owner,'/poster'+route)
  assert poster.ok and poster.headers['content-type']=='image/webp'
  assert poster.headers['cache-control']=='no-store'
  assert poster.headers['cross-origin-resource-policy']=='same-origin'
  assert get(owner,route).headers['cache-control']=='no-store'
  for outsider in [guest,other]:
   denied=get(outsider,route)
   assert denied.status==404 and set(denied.json())=={'error','requestId'}
   assert board['profile']['name'] not in denied.text()
   assert get(outsider,'/workspace'+route).status==404
   assert get(outsider,'/poster'+route).status==404
   assert get(outsider,'?judge='+ident).status==410
   for action in ['proof','archive','all']:
    assert post(outsider,route,cmd(board,action)).status==404
  assert get(owner,route).json()==board
  assert post(owner,route,cmd(board,'proof')).json()['match']
 demo=post(guest,'',cmd(pulse,'judge',scenario='time')).json()
 route='?judge='+demo['id']
 assert get(guest,route).ok
 for p in [a,bob]:
  assert get(p,route).status==410
  assert post(p,route,cmd(demo,'proof')).status==410
 assert get(guest).json()==pulse
 a.reload()
 a.click('[data-action=personal]')
 a.click('dialog .primary')
 expect(a.locator('.personal')).to_have_text('Sign in')
 assert get(a,'?event='+one['id']).status==404
 a.set_viewport_size(dict(width=390,height=900))
 a.click('#menuBtn')
 a.click('.drawer .personal')
 for k,v in login.items():a.fill('#personalForm input[name='+k+']',v)
 a.click('dialog .primary')
 expect(a.locator('.eventHeading h1')).to_contain_text('Private Alpha')
 assert listing(a)==[pulse['id'],one['id']]
 assert not a.locator('option:has-text("Private Beta")').count()
 print('PASS private owner reads/writes, posters, proofs, guest restrictions, isolated judges, sign-out and mobile sign-in')
