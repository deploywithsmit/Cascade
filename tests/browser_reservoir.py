"""Use production UI with temporary planner and SDK fixture. Never write to Compose."""

import os
from pathlib import Path
from tempfile import TemporaryDirectory

from dotenv import load_dotenv
from fastapi.testclient import TestClient
from playwright.sync_api import sync_playwright

from cascade.main import create_app
from tests.test_water import Provider

load_dotenv(".env")
os.environ["DAM_AUTOMATION"] = "0"
with (
    TemporaryDirectory() as temp,
    TestClient(create_app(db_path=Path(temp) / "db", client=Provider())) as api,
    sync_playwright() as driver,
):
    browser = driver.chromium.launch(channel="chrome")
    page = browser.new_page()
    page.set_default_timeout(10000)
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))

    def serve(route):
        request = route.request
        path = request.url.split("/api/", 1)[1]
        response = api.request(
            request.method,
            "/" + path,
            content=request.post_data,
            headers={
                "Authorization": request.headers.get("authorization", ""),
                "content-type": "application/json",
            },
        )
        route.fulfill(
            status=response.status_code,
            content_type="application/json",
            body=response.content,
        )

    page.route("**/api/**", serve)
    page.route("**/civic/**", lambda r: r.fulfill(json=[]))
    page.goto("http://127.0.0.1:5173/gov/access")
    page.locator("input[type=password]").fill(
        os.getenv("GOV_PASSCODE") or "CASCADE-GOV-2026"
    )
    page.locator("button[type=submit]").click()
    page.wait_for_url("**/gov/overview")
    page.locator('a[href="/gov/water"]').first.click()
    page.get_by_role("button", name="15-day dam operations").click()
    page.get_by_role('button', name='Run Dam Simulation', exact=True).wait_for()
    page.get_by_role("button", name="Simulate All Dams").click()
    page.get_by_label("Decision note", exact=False).fill(
        "Verify all limits", timeout=22000
    )
    days = page.get_by_role("group", name="Daily weather").get_by_role("button")
    assert days.count() == 15
    page.locator("[data-forecast-chart] .recharts-line-curve").first.wait_for()
    for metric in ["Distribution", "Temperature", "Evaporation", "Storage"]:
        page.get_by_role("button", name=metric, exact=True).click()
    days.last.click()
    assert days.last.get_attribute("aria-pressed") == "true"
    page.get_by_text("Water balance for", exact=False).first.click()
    page.get_by_text("Opening storage", exact=True).first.wait_for()
    for dam in ["Temghar Dam", "Panshet Dam", "Varasgaon Dam", "Khadakwasla Dam"]:
        page.get_by_role("button", name=dam, exact=True).click()
        page.get_by_text(dam + " · Revision 1", exact=True).wait_for()
    page.get_by_label("Decision note", exact=False).fill("Verify all limits")
    for width in (390, 768, 1440):
        page.set_viewport_size({"width": width, "height": 880})
        assert page.locator("main").evaluate("e=>e.scrollWidth<=e.clientWidth+1"), width
    page.get_by_role("button", name="Approve plan").click()
    page.get_by_role("button", name="Simulate unexpected storage drop").click()
    page.get_by_text("Reported conditions diverge", exact=False).first.wait_for()
    assert not errors, errors
    print("Training, daily projections, approval and exception passed")
    browser.close()
