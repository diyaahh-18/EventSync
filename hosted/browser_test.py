"""Test the Vercel build and CSP without contacting a real mailbox or API."""
import xml.etree.ElementTree as ET
import json
import os
import subprocess
import time
import tempfile
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

origin = "https://workspace.invalid"
sandbox = tempfile.TemporaryDirectory()
assets = Path(sandbox.name).resolve() / "test-site"
headers = {h["key"]: h["value"] for h in json.loads(Path("vercel.json").read_text())["headers"][0]["headers"]}
subprocess.run(["node", str(Path("vercel-site/build.mjs").resolve()), "--fixture"], cwd=sandbox.name, check=True, env={
    "PATH": os.environ["PATH"], "SITE_ORIGIN": origin,
    "SUPABASE_URL": "https://fixture.supabase.co",
    "SUPABASE_PUBLISHABLE_KEY": "fixture-public",
    "SUPABASE_SECRET_KEY": "fixture-private",
})


routes = ["/", "/about", "/checker", "/contact", "/invite", "/privacy", "/studio", "/terms", "/workspace"]
urls = [n.text for n in ET.parse(assets / "sitemap.xml").iter("{http://www.sitemaps.org/schemas/sitemap/0.9}loc")]
assert urls == [origin + path for path in routes]
robots = (assets / "robots.txt").read_text()
assert "User-agent: *\nAllow: /" in robots and "Sitemap: " + origin + "/sitemap.xml" in robots
for path in routes:
    html = (assets / path.lstrip("/") / "index.html").read_text()
    assert html.count('name="robots"') == 1 and 'content="index, follow"' in html and 'noindex' not in html
    assert html.count('rel="canonical"') == 1 and f'rel="canonical" href="{origin}{path}"' in html
    assert f'property="og:url" content="{origin}{path}"' in html
    assert f'({origin}{path})' in (assets / "llms.txt").read_text()
for private in ["attendee/index.html", "organizer/index.html", "pilot/index.html", "404.html"]:
    assert "noindex" in (assets / private).read_text()


def check(browser, width):
    context = browser.new_context(viewport={"width": width, "height": 850}, service_workers="block")
    signed_in = False
    errors = []
    email = "test@example.org"

    def route(request):
        nonlocal signed_in
        req = request.request
        assert req.url.startswith(origin + "/")
        path = urlsplit(req.url).path
        if not path.startswith("/api/"):
            file = (assets / path.lstrip("/")).resolve()
            assert file.is_relative_to(assets)
            if file.is_dir():
                file /= "index.html"
            return request.fulfill(path=file, headers=headers)
        if path == "/api/account":
            return request.fulfill(json={"username": email if signed_in else None,
                                         "expires": int(time.time()+600)*1000})
        if path == "/api/events":
            assert signed_in
            return request.fulfill(json=[])
        assert req.method == "POST" and not urlsplit(req.url).query
        data = req.post_data_json
        if path == "/api/account/reset":
            assert data == {"password":"fixture-only-password","access":"fixture.token.demo"}
            return request.fulfill(json={"ok":True})
        assert data["username"] == email
        if path == "/api/account/recover":
            return request.fulfill(json={"ok":True})
        if path == "/api/account/register":
            return request.fulfill(json={"confirmation": True})
        if path == "/api/account/resend":
            assert set(data) == {"username"}
            return request.fulfill(json={"confirmation": True})
        assert path == "/api/account/verify" and set(data) == {"username", "code"}
        if data["code"] != "012345":
            return request.fulfill(status=400, json={"error": "Expired code"})
        signed_in = True
        request.fulfill(json={"ok": True})

    context.route("**/*", route)
    context.on("weberror", lambda error: errors.append(str(error.error)))
    context.on("console", lambda msg: errors.append(msg.text) if "content security policy" in msg.text.lower() else None)
    context.set_default_timeout(10000)
    page = context.new_page()
    for path in ["/", "/invite", "/about", "/workspace"]:
        page.goto(origin + path)
        page.wait_for_selector("h1")
        if path == "/":
            assert 50 <= len(page.title()) <= 60
            assert 120 <= len(page.locator('meta[name=description]').get_attribute('content')) <= 160
            graph = json.loads(page.locator('head script[type="application/ld+json"]').text_content())
            assert {item["@type"] for item in graph["@graph"]} == {"Organization", "WebApplication"}
            assert page.locator("h1").count() == 1 and page.locator("h3").count() >= 3
            assert 500 <= len(page.locator("body").inner_text().split()) <= 750
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            assert page.evaluate("[...document.images].every(i=>i.hasAttribute('alt') && i.width && i.height)")
            assert page.locator('link[rel=stylesheet]').count() == 1
            assert page.locator("script[src]:not([defer]):not([async])").count() == 0
    page.click("#forgot")
    page.fill("[name=username]", email)
    page.click("#recovery button")
    page.wait_for_selector("text=check your inbox")
    page.goto(origin + "/workspace#type=recovery&access_token=fixture.token.demo")
    page.reload()
    page.wait_for_selector("#recovery")
    assert "#" not in page.url
    page.fill("[name=password]", "fixture-only-password")
    page.fill("[name=repeat]", "mismatch")
    page.click("#recovery button")
    page.wait_for_selector("text=Passwords must match")
    page.fill("[name=repeat]", "fixture-only-password")
    page.click("#recovery button")
    page.wait_for_selector("text=Password updated")
    page.click("#backLogin")
    other = context.new_page()
    other.goto(origin + "/workspace")
    other.wait_for_selector("#hostedLogin")
    page.click("#alternate")
    assert page.locator("#hostedLogin").get_attribute("method") == "post"
    page.fill("[name=username]", email)
    page.fill("[name=password]", "fixture-only-password")
    page.click("#hostedLogin .primary")
    page.click("[value=resend]")
    page.wait_for_selector("text=Check your inbox")
    page.fill("[name=code]", "111111")
    page.click("#hostedLogin .primary")
    page.wait_for_selector("text=Expired code")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.fill("[name=code]", "012345")
    page.click("#hostedLogin .primary")
    for tab in [page, other]:
        tab.wait_for_selector(".workspaceIntro [data-action=create]")
        assert tab.url == origin + "/workspace"
    assert not errors, errors
    context.close()
    print("PASS hosted CSP, signup, resend, expired code and cross-tab login", width)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"))
    for width in (320, 1440):
        check(browser, width)
    browser.close()
sandbox.cleanup()
