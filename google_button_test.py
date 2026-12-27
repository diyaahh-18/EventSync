"""Live SDK layout regression check. No login, tokens or account selection."""
import os
from playwright.sync_api import sync_playwright, expect

url = os.environ.get("URL", "http://127.0.0.1:3000")
with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"),
        args=["--no-sandbox"],
    )
    for width in (1280, 390, 320):
        page = browser.new_page(viewport={"width": width, "height": 820}, locale="en-US")
        page.goto(url + "/#account")
        slot = page.locator("#googleSlot")
        expect(slot).to_be_visible()
        # This local test origin is deliberately outside Google's registered origins.
        # Exercise the first-party HTML that is visible before the iframe loads.
        button = slot.locator('[role="button"]')
        expect(button).to_be_visible(timeout=15000)
        for mode in ("normal", "stylesheet unavailable"):
            if mode != "normal":
                page.evaluate("""() => {
                    for (const sheet of document.styleSheets)
                      if (sheet.ownerNode?.id === 'googleidentityservice_button_styles')
                        sheet.disabled = true;
                }""")
            size = button.bounding_box()
            logo = button.locator("svg").bounding_box()
            assert 36 <= size["height"] <= 48 and slot.bounding_box()["height"] <= 54, size
            assert logo and 14 <= logo["width"] <= 24 and logo["height"] <= 24, logo
            assert button.inner_text().strip() == "Continue with Google", button.inner_text()
            assert page.locator("dialog").evaluate("d => d.scrollWidth <= d.clientWidth")
            expect(page.locator("#personalForm")).to_be_visible()
            print("PASS", width, mode, "button", size["height"], "logo", logo["width"])
        page.close()
    browser.close()
