import os
from playwright.sync_api import sync_playwright,expect

url=os.environ.get('URL','http://127.0.0.1:3000')
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox','--no-proxy-server'])
    p=b.new_page()
    p.set_default_timeout(6000)
    for path in ['/','/about','/checker', '/privacy','/contact','/terms','/404']:
        p.goto(url+path)
        expect(p.locator('header .logo' if path in ('/','/about') else '.bar strong' if path=='/checker' else '.brand')).to_have_text('EventSync')
        assert 'EventSync' in p.title()
        assert 'EventSync' in p.locator('meta[property="og:title"]').get_attribute('content')
        assert p.locator('link[rel=icon]').get_attribute('href')=='/eventsync.svg'
        assert p.eval_on_selector('img','e=>e.naturalWidth>0')
    assert p.request.get(url+'/eventsync.svg').headers['content-type']=='image/svg+xml'
    assert p.request.get(url+'/share.webp').ok
    p.goto(url+'/organizer')
    p.wait_for_selector('article')
    p.click('article .bottom button')
    with p.expect_download() as result:p.click('.png')
    assert result.value.suggested_filename.startswith('EventSync-')
    p.keyboard.press('Escape')
    for w in (320,390,1440):
        p.set_viewport_size(dict(width=w,height=850))
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    print('PASS EventSync branding, metadata, logo, export, responsive layout')
