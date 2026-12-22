"""Exercise the production dashboard with isolated API storage."""

import os
from pathlib import Path
from tempfile import TemporaryDirectory

from fastapi.testclient import TestClient
from playwright.sync_api import sync_playwright

from cascade.main import create_app
from cascade.twin import tick
from tests.test_twin import Model

os.environ["TRAFFIC_EMAIL"] = "traffic@cascade.example"
os.environ["WATER_EMAIL"] = "water@cascade.example"
with (
    TemporaryDirectory() as folder,
    TestClient(create_app(client=Model(), db_path=Path(folder) / "t.db")) as client,
    sync_playwright() as pw,
):
    browser = pw.chromium.launch(channel="chrome")
    p = browser.new_page(viewport={"width": 1440, "height": 960})
    p.set_default_timeout(7500)
    errors = []
    p.on("pageerror", lambda e: errors.append(e.stack))

    def serve(route):
        req = route.request
        response = client.request(
            req.method,
            "/" + req.url.split("/api/")[1],
            content=req.post_data,
            headers={
                "Authorization": req.headers.get("authorization", ""),
                "content-type": "application/json",
            },
        )
        route.fulfill(
            status=response.status_code,
            content_type="application/json",
            body=response.content,
        )

    p.route("**/api/**", serve)
    p.route("**/civic/**", lambda r: r.fulfill(json=[]))
    # Stub the Maps JS transport, including auth failure, without consuming quota.
    p.route("**/api/maps/config", lambda r: r.fulfill(json={"browserKey": "fixture"}))
    p.route(
        "https://maps.googleapis.com/maps/api/js?*",
        lambda r: r.fulfill(
            content_type="text/javascript",
            body="""
    class Shape {constructor(options){this.options=options} addListener(){} setMap(m){this.map=m}}
    class Label {
      static preventMapHitsFrom(){}
      setMap(m){this.map=m;if(m){this.onAdd();this.draw()}else this.onRemove()}
      getPanes(){return {overlayMouseTarget:this.map.el}}
      getProjection(){return {fromLatLngToDivPixel:p=>({x:(p.lng-73.75)*3050,y:(18.57-p.lat)*2600})}}
    }
    window.google={maps:{Map:class{constructor(el){this.el=el}fitBounds(){}},LatLng:class{constructor(p){Object.assign(this,p)}},
    Circle:Shape,Polygon:Shape,Polyline:Shape,OverlayView:Label,TrafficLayer:class extends Shape{setMap(m){window.traffic=!!m}}}}
    window.cascadeMapReady()
    """,
        ),
    )
    p.goto(os.getenv("TEST_ORIGIN", "http://127.0.0.1:5173") + "/gov/access")
    p.locator("input[type=password]").fill(
        os.getenv("GOV_PASSCODE") or "CASCADE-GOV-2026"
    )
    p.locator("button[type=submit]").click()

    def click(name):
        p.get_by_role("button", name=name, exact=True).first.click()

    click("Khadakwasla Dam")
    p.get_by_text("Khadakwasla Dam · 18", exact=False).wait_for()
    click("Reservoir")
    assert not p.get_by_text("Khadakwasla Dam", exact=True).count()
    click("Reservoir")
    click("Panshet Valley")
    assert p.get_by_text("Varasgaon Dam", exact=True).count() == 1
    click("City")
    p.get_by_label("Google traffic").check()
    p.wait_for_function("window.traffic===true")
    click("Offline map")
    p.locator(".leaflet-container").wait_for()
    click("Google Maps")
    p.locator(".case").last.click()
    p.get_by_text("Warn residents first", exact=True).wait_for()
    click("Approve simulation")
    tick(client.app.state.ledger)
    p.get_by_text("1 · Contact residents", exact=True).first.wait_for()
    click("Reset demo")
    p.get_by_text("Start an incident", exact=False).wait_for()
    p.get_by_role("button", name="Khadakwasla Dam", exact=True).first.wait_for()
    p.evaluate("window.gm_authFailure()")
    p.get_by_text("Google Maps unavailable", exact=False).wait_for()
    p.locator(".leaflet-container").wait_for()
    p.route("**/api/maps/config", lambda r: r.fulfill(json={"browserKey": ""}))
    p.screenshot(path=os.path.join(os.environ["TEMP"], "cascade-twin.png"))
    p.get_by_text("Kothrud", exact=True).first.click()
    p.get_by_text("9,200 residents", exact=False).first.wait_for()
    click("Facilities")
    assert p.get_by_text("P", exact=True).count() == 0
    p.locator(".case").first.click()
    p.get_by_text("Warn residents first", exact=True).wait_for()
    click("Approve simulation")
    tick(client.app.state.ledger)
    p.get_by_text("1 · Contact residents", exact=True).first.wait_for()
    for _ in range(5):
        tick(client.app.state.ledger)
    p.get_by_text("Resolved", exact=True).wait_for(timeout=12000)
    p.get_by_text("WhatsApp · Shivajinagar residents", exact=True).wait_for()
    visitor = browser.new_page()
    visitor.route("**/api/**", serve)
    visitor.goto(os.getenv("TEST_ORIGIN", "http://127.0.0.1:5173") + "/")
    visitor.get_by_text("WhatsApp demo · Local service updates", exact=True).click(
        timeout=5000
    )
    visitor.get_by_label("Locality", exact=True).select_option(
        "Shivajinagar", timeout=5000
    )
    visitor.get_by_text(
        "Shivajinagar · Pipeline burst resolved", exact=False
    ).first.wait_for(timeout=5000)
    visitor.close()
    p.get_by_text("Traffic · Urgent notice sent", exact=False).wait_for()
    p.get_by_text("Water · Completion report received", exact=False).wait_for(
        timeout=16000
    )
    p.get_by_text("Traffic · Completion report received", exact=False).click()
    with p.expect_download() as email:
        p.get_by_text("Download email", exact=True).filter(visible=True).first.click()
    assert b"traffic@cascade.example" in email.value.path().read_bytes()
    click("Reset demo")
    p.get_by_text("Start an incident", exact=False).wait_for()
    p.locator(".case").first.click()
    p.get_by_label("Department response").select_option("manual")
    click("Approve simulation")
    p.get_by_text("Incident timeline", exact=True).wait_for()
    pages = []
    for dept in ("Traffic", "Water"):
        url = p.get_by_text("Open " + dept + " task", exact=False).get_attribute("href")
        page = browser.new_page()
        page.route("**/api/**", serve)
        page.goto(os.getenv("TEST_ORIGIN", "http://127.0.0.1:5173") + url)
        page.get_by_text("Accept task", exact=True).click(timeout=5000)
        page.get_by_text("Work started", exact=True).click(timeout=5000)
        page.get_by_text("Completion report", exact=True).first.wait_for(timeout=5000)
        pages.append(page)
    for _ in range(6):
        tick(client.app.state.ledger)
    for page in pages:
        page.locator("textarea").fill("All assigned work finished")
        page.locator("button").click(timeout=6000)
        page.get_by_text("Report submitted.", exact=False).wait_for(timeout=5000)
        page.close()
    tick(client.app.state.ledger)
    p.get_by_text("Resolved", exact=True).wait_for()
    click("Reset demo")
    click("Reports")
    click("Generate now")
    with p.expect_download() as dl:
        click("PDF")
    assert dl.value.path().read_bytes().startswith(b"%PDF")
    p.set_viewport_size({"width": 390, "height": 844})
    click("Map")
    p.locator(".leaflet-container").wait_for()
    assert p.locator("body").evaluate("(e)=>e.scrollWidth") <= 390
    assert not errors, errors
    print("Map, layer, scenario, review, reset, report, PDF and mobile passed.")
    browser.close()
