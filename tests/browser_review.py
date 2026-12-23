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
    page.on("dialog", lambda d: d.accept("Test note"))
    for label, allowed in [
        ("Pipeline leak", True),
        ("Combined emergency", False),
        ("Dam shortage", False),
    ]:
        page.get_by_role("button", name=label).click()
        page.get_by_role("button", name="Investigate with Water Agentic AI").click()
        first = page.locator("article").first
        first.get_by_text("Inspect investigation and evidence").click()
        approve = first.get_by_role("button", name="approve recommendation")
        assert approve.is_enabled() == allowed
        if allowed:
            approve.click()
        else:
            first.get_by_role("button", name="reject recommendation").click()
        first.get_by_text("Test note", exact=False).wait_for()
        print(label, "review recorded")
    page.reload()
    page.get_by_text("Test note", exact=False).first.wait_for()
    assert page.get_by_text("Test note", exact=False).count() == 3
    page.locator('a[href="/gov/agents"]').first.click()
    page.get_by_text("Distribution Agentic AI", exact=True).first.wait_for()
    assert not errors, errors
    browser.close()
