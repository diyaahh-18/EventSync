"""Transient vs permanent failures, ambiguity, private paging and revision changes."""
import os
from playwright.sync_api import sync_playwright, expect
from test_account import register_test_account

assert os.environ["ISOLATED"] == "1"
url = os.environ["URL"]
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"), args=["--no-sandbox","--no-proxy-server"])
    p = browser.new_page(viewport={"width":390,"height":850}, reduced_motion="reduce")
    p.set_default_timeout(10000)
    errors = []
    p.on("pageerror", lambda exc: errors.append(str(exc)))
    p.goto(url + "/live/pulse")
    expect(p.locator("#decision")).to_contain_text("Central Arena")
    for pair in ["Meadow Stage or Central Arena", "Central Arena or Meadow Stage"]:
        p.fill("#inviteText", pair+"? 24 October 2026 at 6 PM")
        p.click("#verifyInvite")
        expect(p.locator("#inviteResult")).to_contain_text("Multiple details")
        expect(p.locator("#inviteResult ins")).to_have_count(0)
    p.fill("#inviteText","Venue: Central Arena, Block D | 24 October 2026 at noon")
    p.click("#verifyInvite")
    expect(p.locator("#inviteResult del")).to_have_text(["Central Arena, Block D","noon"])
    path = url+"/api/live/pulse"
    attempts=[]
    def throttle(route):
        attempts.append(1)
        route.fulfill(status=429,headers={"Retry-After":"4"})
    p.route(path,throttle)
    p.click("#refresh")
    expect(p.locator("#verified")).to_contain_text("Unverified · Last checked")
    expect(p.locator("#decision")).to_contain_text("Central Arena")
    expect(p.locator("#addCalendar")).to_have_count(0)
    expect(p.locator("#inviteResult")).to_be_empty()
    p.click("#refresh")
    p.wait_for_timeout(400)
    assert len(attempts)==1
    p.unroute(path,throttle)
    expect(p.locator("#addCalendar")).to_be_visible(timeout=12000)
    p.route(path, lambda r:r.abort())
    p.click("#refresh")
    expect(p.locator("#verified")).to_contain_text("Unverified")
    expect(p.locator("#decision")).to_contain_text("Central Arena")
    p.unroute(path)
    p.route(path,lambda r:r.fulfill(status=404))
    expect(p.locator("#decision")).to_contain_text("unavailable", timeout=12000)
    expect(p.locator("body")).not_to_contain_text("Central Arena")
    p.unroute(path)
    register_test_account(p)
    outsider = browser.new_page()
    pulse=p.request.get(url+"/api").json()
    profile=dict(name="Test Festival",organizer="Club",description="",contact="")
    def post(board,action,venue):
        route="/api" if action=="create" else "/api?event="+board["id"]
        response=p.request.post(url+route,data=dict(action=action,id=board["id"],revision=board["revision"],profile=profile,details={**pulse["approved"],"venue":venue}))
        assert response.ok,response.status
        return response.json()
    board=post(pulse,"create","Hall 0")
    for i in range(1,26):
        board=post(board,"manage","Hall "+str(i))
    suffix="?event="+board["id"]
    for name in ("current","history"):
        assert outsider.request.get(url+"/api/"+name+suffix).status==404
    head=p.request.get(url+"/api/current"+suffix).json()
    assert set(head)=={"approved","revision","id"} and head["approved"]["venue"]=="Hall 25"
    p.goto(url+"/checker")
    p.click("#menuBtn")
    p.select_option("#switchEvent",board["id"])
    expect(p.locator("h1")).to_have_text("Test Festival")
    p.click("#historyLive")
    for n in (12,24,26):
        expect(p.locator(".decisionList li")).to_have_count(n)
        if n<26:p.click("#older")
    expect(p.locator("#older")).to_be_hidden()
    assert p.locator(".decisionList li strong:first-of-type").first.inner_text()=="Hall 25"
    expect(p.locator(".decisionList li").last).to_contain_text("Hall 0")
    assert not errors,errors
    print("PASS ambiguity, named time, qualifier, throttling, retry, revocation and private history pagination")
