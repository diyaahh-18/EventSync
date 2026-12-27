"""Exercise the Vercel build locally without access to organizer data."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright, expect

dist = Path(__file__).resolve().parent / "dist"
handler = partial(SimpleHTTPRequestHandler, directory=str(dist))
with ThreadingHTTPServer(("127.0.0.1", 0), handler) as http, sync_playwright() as pw:
    Thread(target=http.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{http.server_port}"
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"))
    page = browser.new_page(reduced_motion="reduce")
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.add_init_script("""
      window.shifts = 0;
      new PerformanceObserver(list => {
        for (const e of list.getEntries()) if (!e.hadRecentInput) window.shifts += e.value;
      }).observe({type:"layout-shift", buffered:true});
    """)
    for path in ("/", "/checker/", "/about/", "/404.html"):
        page.set_viewport_size({"width": 360, "height": 820})
        page.goto(base + path)
        page.evaluate("document.fonts.ready")
        page.keyboard.press("Tab")
        assert page.evaluate("getComputedStyle(document.activeElement).outlineStyle !== 'none'"), path
        assert page.title() == page.locator('meta[property="og:title"]').get_attribute("content")
        for tag in ('name="description"', 'property="og:image"', 'name="twitter:card"'):
            assert page.locator(f"meta[{tag}]").get_attribute("content")
        assert page.evaluate("document.getAnimations().length === 0")
        print(path, "initial CLS", page.evaluate("window.shifts"))
        for width in (1440, 1024, 820, 768, 540, 390, 320):
            page.set_viewport_size({"width": width, "height": 820})
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (path,width)
            assert page.evaluate("""[...document.querySelectorAll('button, .btn')].every(
                el=>!el.offsetWidth || (el.scrollWidth<=el.clientWidth+1 && getComputedStyle(el).whiteSpace==='nowrap'))"""), (path,width)
        if path == "/":
            page.click("#move")
            expect(page.locator(".sample.outdated")).to_have_count(4)
            page.click("#action")
            expect(page.locator(".sample.outdated")).to_have_count(0)
            page.click("#late")
            expect(page.locator(".sample.outdated")).to_have_count(1)
            expect(page.locator(".node b").last).to_contain_text("Still approved")
            page.click("#late")
            expect(page.locator(".sample.outdated")).to_have_count(0)
        elif path == "/checker/":
            page.click("#checker button")
            expect(page.locator("#result .conflict")).to_contain_text("North Lawn")
            for name in ("venue", "message"):
                field = page.locator(f'[name="{name}"]')
                previous = field.input_value()
                field.fill("   ")
                page.click("#checker button")
                expect(page.locator("#formError")).to_be_visible()
                expect(field).to_be_focused()
                field.fill(previous)
            page.fill("textarea", "Venue: Central Arena on Oct 24, 2026 at 6 PM.")
            page.click("#checker button")
            expect(page.locator("#result h2")).to_have_text("Details match")
    assert not errors, errors
    browser.close()
    http.shutdown()
    print("PASS static pages, metadata, focus, responsive controls, venue demo and invite validation")
