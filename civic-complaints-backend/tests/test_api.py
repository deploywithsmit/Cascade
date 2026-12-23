from datetime import timedelta
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base, get_db
from app.main import app
from app.models import Cluster, Complaint, RateLog, utcnow
from app.services.otp import clear_otp_store
from scripts.seed import DEFAULT_CSV_FILES, seed_from_csv_files


@pytest.fixture()
def db_session(tmp_path: Path):
    db_file = tmp_path / "test_civic.db"
    engine = create_engine(
        f"sqlite:///{db_file}",
        connect_args={"check_same_thread": False},
    )
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    session = TestingSessionLocal()
    try:
        yield session
    finally:
        session.close()
        Base.metadata.drop_all(bind=engine)
        engine.dispose()


@pytest.fixture()
def client(db_session, monkeypatch):
    monkeypatch.setattr("app.main.engine", db_session.get_bind())
    clear_otp_store()

    def override_get_db():
        try:
            yield db_session
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()
    clear_otp_store()


def test_submit_complaint_without_otp(client: TestClient):
    resp = client.post(
        "/complaints",
        json={
            "area": "MG Road",
            "category": "Traffic",
            "description": "Signal stuck on red",
            "device_id": "device-1",
        },
        headers={"X-Forwarded-For": "10.0.0.1"},
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["complaint"]["verified"] is False
    assert data["complaint"]["ip"] == "10.0.0.1"
    assert data["cluster"]["report_count"] == 1
    assert data["is_duplicate_cluster"] is False


def test_optional_otp_verification_flow(client: TestClient):
    otp_resp = client.post("/otp/request", json={"phone": "+919999999999"})
    assert otp_resp.status_code == 200
    otp_data = otp_resp.json()
    assert len(otp_data["otp_code"]) == 6
    assert otp_data["otp_code"].isdigit()

    # Invalid OTP should fail with 400
    bad_resp = client.post(
        "/complaints",
        json={
            "area": "Indiranagar",
            "category": "Water",
            "description": "Pipe leak",
            "phone": "+919999999999",
            "device_id": "device-otp-1",
            "otp_code": "000000" if otp_data["otp_code"] != "000000" else "111111",
        },
        headers={"X-Forwarded-For": "10.0.0.2"},
    )
    assert bad_resp.status_code == 400

    # Valid OTP should mark complaint verified=True
    good_resp = client.post(
        "/complaints",
        json={
            "area": "Indiranagar",
            "category": "Water",
            "description": "Pipe leak",
            "phone": "+919999999999",
            "device_id": "device-otp-1",
            "otp_code": otp_data["otp_code"],
        },
        headers={"X-Forwarded-For": "10.0.0.2"},
    )
    assert good_resp.status_code == 201
    assert good_resp.json()["complaint"]["verified"] is True


def test_rate_limiting_blocks_sixth_complaint_in_60_minutes(client: TestClient):
    for i in range(5):
        resp = client.post(
            "/complaints",
            json={
                "area": f"Area-{i}",
                "category": "Traffic",
                "description": f"Complaint {i}",
                "device_id": "rate-device",
            },
            headers={"X-Forwarded-For": "10.0.0.50"},
        )
        assert resp.status_code == 201

    # 6th from same device_id/IP within 60 minutes must be blocked
    blocked = client.post(
        "/complaints",
        json={
            "area": "Area-6",
            "category": "Traffic",
            "description": "Should be blocked",
            "device_id": "rate-device",
        },
        headers={"X-Forwarded-For": "10.0.0.50"},
    )
    assert blocked.status_code == 429

    # Even with a different device_id, same IP is still blocked
    blocked_ip = client.post(
        "/complaints",
        json={
            "area": "Area-7",
            "category": "Traffic",
            "description": "Same IP should be blocked",
            "device_id": "different-device",
        },
        headers={"X-Forwarded-For": "10.0.0.50"},
    )
    assert blocked_ip.status_code == 429


def test_duplicate_clustering_and_view_cluster_complaints(
    client: TestClient, db_session
):
    r1 = client.post(
        "/complaints",
        json={
            "area": "Whitefield",
            "category": "Water",
            "description": "No water supply",
            "device_id": "dev-a",
        },
        headers={"X-Forwarded-For": "10.0.1.1"},
    )
    assert r1.status_code == 201
    cluster_id = r1.json()["cluster"]["id"]
    assert r1.json()["is_duplicate_cluster"] is False

    # Case-insensitive match within 1 hour increments report_count
    r2 = client.post(
        "/complaints",
        json={
            "area": "whitefield",
            "category": "water",
            "description": "Still no water in Sector 1",
            "device_id": "dev-b",
        },
        headers={"X-Forwarded-For": "10.0.1.2"},
    )
    assert r2.status_code == 201
    assert r2.json()["cluster"]["id"] == cluster_id
    assert r2.json()["cluster"]["report_count"] == 2
    assert r2.json()["is_duplicate_cluster"] is True

    # Simulate an older cluster (> 1 hour ago) and verify a new cluster is created
    old_time = utcnow() - timedelta(hours=2)
    old_cluster = Cluster(
        area="Koramangala",
        category="Traffic",
        report_count=1,
        first_seen=old_time,
        last_seen=old_time,
    )
    old_complaint = Complaint(
        area="Koramangala",
        category="Traffic",
        description="Old jam",
        device_id="dev-old",
        ip="10.0.1.99",
        verified=False,
        created_at=old_time,
    )
    db_session.add_all([old_cluster, old_complaint])
    db_session.commit()

    r3 = client.post(
        "/complaints",
        json={
            "area": "Koramangala",
            "category": "Traffic",
            "description": "New jam",
            "device_id": "dev-c",
        },
        headers={"X-Forwarded-For": "10.0.1.3"},
    )
    assert r3.status_code == 201
    assert r3.json()["cluster"]["id"] != old_cluster.id
    assert r3.json()["is_duplicate_cluster"] is False

    # List clusters
    clusters_resp = client.get("/clusters")
    assert clusters_resp.status_code == 200
    assert len(clusters_resp.json()) == 3

    # View cluster complaints
    detail_resp = client.get(f"/clusters/{cluster_id}/complaints")
    assert detail_resp.status_code == 200
    detail = detail_resp.json()
    assert detail["cluster"]["report_count"] == 2
    assert len(detail["complaints"]) == 2


def test_seed_from_csv_files(db_session):
    complaints_count, clusters_count = seed_from_csv_files(
        db_session,
        csv_paths=DEFAULT_CSV_FILES,
        clear_existing=True,
    )
    assert complaints_count == 12
    # 6 traffic (MG Road x3->1, Indiranagar x2 >1h apart->2, Koramangala->1 = 4)
    # 6 water (Jayanagar x2->1, Whitefield x2->1, HSR Layout x2 >1h apart->2 = 4)
    assert clusters_count == 8
    assert db_session.query(Complaint).count() == 12
    assert db_session.query(Cluster).count() == 8
    assert db_session.query(RateLog).count() == 12


def test_traffic_snapshot_is_scoped(client):
    for category in ["Water", "Traffic"]:
        response = client.post("/complaints", json={
            "area": "MG Road", "category": category, "device_id": "device-" + category,
            "description": "Road accident" if category == "Traffic" else "Pipe leak",
        })
    cid = response.json()["cluster"]["id"]
    data = client.get(f"/clusters/{cid}/active").json()
    assert data["clusters"] == [{"category": "Traffic", "reports": 1}]
    assert data["accident_reported"] is True


def test_evidence_normalization_and_active_snapshot(client):
    from io import BytesIO
    from PIL import Image

    payload = {
        "area": "MG Road",
        "category": "Water",
        "description": "test report",
        "device_id": "photo-device",
        "latitude": 18.52,
        "longitude": 73.85,
    }
    data = client.post("/complaints", json=payload).json()
    cid = data["cluster"]["id"]
    endpoint = f"/clusters/{cid}/active"
    payload["area"] = "MG Road Junction, Sector 14"
    assert (
        client.post(
            "/complaints/with-photo",
            data=payload,
            files={"photo": ("bad.jpg", b"bad", "image/jpeg")},
        ).status_code
        == 422
    )
    png = BytesIO()
    Image.new("RGB", (2, 2)).save(png, "PNG")
    response = client.post(
        "/complaints/with-photo",
        data=payload,
        files={"photo": ("test.png", png.getvalue(), "image/png")},
    )
    assert response.status_code == 201, response.text
    assert response.json()["is_duplicate_cluster"]
    assert (
        client.get(response.json()["complaint"]["photo_url"]).headers["content-type"]
        == "image/jpeg"
    )
    assert client.get(endpoint).json() == {
        "area": "MG Road",
        "clusters": [{"category": "Water", "reports": 2}],
    }
    from app.routes.complaints import official

    assert client.get("/complaints").status_code == 401
    app.dependency_overrides[official] = lambda: None
    rows = client.get("/complaints").json()
    assert "photo_url" not in client.get("/complaints/1").json()
    for row in rows:
        assert row["pin"] == {"lat": 18.52, "lng": 73.85}
        assert "pin" not in client.get(f"/complaints/{row['id']}").json()
    assert len(rows) == 2 and "phone" not in rows[0] and "ip" not in rows[0]
    for report in rows:
        assert (
            client.patch(
                f"/complaints/{report['id']}/status", json={"status": "Resolved"}
            ).status_code
            == 200
        )
    assert client.get(endpoint).status_code == 409
