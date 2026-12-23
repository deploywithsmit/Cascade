"""Optional browser smoke test against local Compose. Requires Playwright and Chrome."""

import os

from dotenv import load_dotenv
from playwright.sync_api import sync_playwright

load_dotenv(".env")
with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome", headless=True)
    page = browser.new_page()
    page.set_default_timeout(8000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto("http://127.0.0.1:5173/gov/access")
    page.locator("input[type=password]").fill(
        os.getenv("GOV_PASSCODE") or "CASCADE-GOV-2026"
    )
    page.locator("button[type=submit]").click()
    page.wait_for_url("**/gov/overview")
    page.locator('a[href="/gov/water"]').first.click()
    for label in ["Dam shortage", "Pipeline leak", "Combined emergency"]:
        with page.expect_response("**/api/water/preview") as preview:
            page.get_by_role("button", name=label).click()
        assert preview.value.status == 200
        if label == "Pipeline leak":
            page.get_by_text(
                "70 L/s · 252 m³ estimated loss", exact=True
            ).first.wait_for()
            page.locator("summary").filter(has_text="JalSankalp AI · Reservoir outlook").first.click()
        page.get_by_text("Closing usable storage", exact=False).first.wait_for()
        page.get_by_role("button", name="Drought", exact=False).click()
        assert page.locator("meter:visible").count() == 4
        print(label, page.locator("h2").all_text_contents(), flush=True)
    page.get_by_role("button", name="Pipeline leak").click()
    page.get_by_label("Segment to edit").select_option("0")
    assert page.get_by_label("Current pressure (bar)").input_value() == "5"
    page.get_by_label("Segment to edit").select_option("1")
    page.get_by_label("Duration (minutes)").fill("5")
    page.get_by_role("button", name="Recalculate").click()
    page.get_by_text("Observation is shorter", exact=False).first.wait_for()
    page.get_by_label("Duration (minutes)").fill("60")
    page.get_by_label("Current pressure (bar)").fill("5")
    page.get_by_text("Known water use and operating conditions").click()
    page.get_by_label("Branch use (L/s)").fill("70")
    page.get_by_role("button", name="Recalculate").click()
    page.get_by_text("Continue monitoring", exact=True).first.wait_for()
    for width in (390, 768, 1366):
        page.set_viewport_size({"width": width, "height": 880})
        assert page.locator("main").evaluate("e=>e.scrollWidth<=e.clientWidth+1"), width
    page.get_by_label("Operating state").select_option("fault")
    page.get_by_role("button", name="Recalculate").click()
    page.get_by_text("Sensor quality is unreliable.", exact=True).first.wait_for()
    page.get_by_role("button", name="Dam shortage").click()
    page.get_by_text("First supply concern in month 2").first.wait_for()
    page.get_by_label("Storage (MCM)", exact=True).fill("150")
    page.get_by_role("button", name="Recalculate").click()
    page.get_by_role("alert").first.wait_for()
    page.get_by_label("Storage (MCM)", exact=True).fill("32")
    page.get_by_role("button", name="Recalculate").click()
    page.get_by_text("First supply concern in month 2").first.wait_for()
    for width in (390, 768, 1366):
        page.set_viewport_size({"width": width, "height": 880})
        assert page.locator("main").evaluate("e=>e.scrollWidth<=e.clientWidth+1"), width
    page.get_by_text("Advanced scenario JSON").first.click()
    page.locator("textarea").fill("{}")
    page.get_by_role("button", name="Recalculate").click()
    page.get_by_role("alert").first.wait_for()
    assert not page.locator('a[href="/gov/costs"]').count()
    assert not errors, errors
    browser.close()
