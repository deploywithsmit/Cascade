import os
from io import BytesIO
from typing import Literal
from uuid import UUID, uuid4

import httpx
from fastapi import (
    APIRouter,
    Depends,
    Form,
    Header,
    HTTPException,
    Query,
    Request,
    Response,
    UploadFile,
    status,
)
from PIL import Image, ImageOps
from pydantic import BaseModel
from sqlalchemy import and_, func
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import (
    Cluster,
    Complaint,
    ComplaintPin,
    ComplaintState,
    Evidence,
    utcnow,
)
from app.schemas import ComplaintCreate, ComplaintSubmitResponse
from app.services.clustering import assign_to_cluster, normalize_area
from app.services.otp import verify_otp
from app.services.rate_limiter import check_and_log_rate_limit

db_dependency = Depends(get_db)

router = APIRouter(prefix="/complaints", tags=["Complaints"])


def _extract_client_ip(request: Request) -> str:
    forwarded_for = request.headers.get("x-forwarded-for")
    if forwarded_for:
        return forwarded_for.split(",")[0].strip()
    if request.client and request.client.host:
        return request.client.host
    return "unknown"


@router.post(
    "", response_model=ComplaintSubmitResponse, status_code=status.HTTP_201_CREATED
)
def submit_complaint(
    payload: ComplaintCreate,
    request: Request,
    db: Session = db_dependency,
) -> ComplaintSubmitResponse:
    """Submit a public civic complaint with rate-limiting, duplicate clustering, and optional OTP."""
    return save_complaint(payload, request, db)


def save_complaint(payload, request, db, evidence=None):
    if (payload.latitude is None) != (payload.longitude is None):
        raise HTTPException(422, "Both pin coordinates are required.")
    now = utcnow()
    client_ip = _extract_client_ip(request)
    device_id = payload.device_id.strip()

    check_and_log_rate_limit(db, device_id=device_id, ip=client_ip, now=now)

    verified = False
    if payload.otp_code is not None:
        if not payload.phone or not payload.phone.strip():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Phone number is required when otp_code is provided.",
            )
        verified = verify_otp(payload.phone, payload.otp_code)

    complaint = Complaint(
        area=normalize_area(payload.area),
        category=payload.category.strip(),
        description=payload.description.strip(),
        photo_url=payload.photo_url.strip() if payload.photo_url else None,
        phone=payload.phone.strip() if payload.phone else None,
        device_id=device_id,
        ip=client_ip,
        verified=verified,
        created_at=now,
    )
    if evidence is not None:
        db.add(evidence)
    db.add(complaint)
    if payload.latitude is not None:
        db.flush()
        db.add(ComplaintPin(complaint_id=complaint.id, latitude=payload.latitude, longitude=payload.longitude))

    cluster, is_duplicate = assign_to_cluster(
        db,
        area=complaint.area,
        category=complaint.category,
        now=now,
    )

    db.commit()
    db.refresh(complaint)
    db.refresh(cluster)

    return ComplaintSubmitResponse(
        complaint=complaint,
        cluster=cluster,
        is_duplicate_cluster=is_duplicate,
    )


def clean_photo(photo: UploadFile) -> Evidence:
    data = photo.file.read(5 * 1024 * 1024 + 1)
    if len(data) > 5 * 1024 * 1024:
        raise HTTPException(413, "Photo exceeds 5 MB.")
    try:
        with Image.open(BytesIO(data), formats=("PNG", "JPEG", "WEBP")) as image:
            if image.width * image.height > 20_000_000:
                raise HTTPException(413, "Image exceeds 20 megapixels.")
            image.thumbnail((2048, 2048))
            output = BytesIO()
            ImageOps.exif_transpose(image).convert("RGB").save(
                output, format="JPEG", quality=90
            )
            return Evidence(id=uuid4().hex, content=output.getvalue())
    except (ValueError, OSError, Image.DecompressionBombError, SyntaxError) as exc:
        raise HTTPException(422, "Provide a valid JPEG, PNG or WebP photo.") from exc


@router.post("/with-photo", response_model=ComplaintSubmitResponse, status_code=201)
def with_photo(
    request: Request,
    photo: UploadFile,
    area: str = Form(min_length=1, max_length=120),
    latitude: float | None = Form(None),
    longitude: float | None = Form(None),
    category: str = Form(min_length=1, max_length=80),
    description: str = Form(min_length=1, max_length=5000),
    device_id: str = Form(min_length=1, max_length=120),
    phone: str | None = Form(None),
    otp_code: str | None = Form(None),
    db: Session = db_dependency,
):
    try:
        payload = ComplaintCreate(
            area=area,
            latitude=latitude,
            longitude=longitude,
            category=category,
            description=description,
            device_id=device_id,
            phone=phone,
            otp_code=otp_code,
        )
    except ValueError as exc:
        raise HTTPException(422, "Invalid complaint fields.") from exc
    evidence = clean_photo(photo)
    payload.photo_url = f"/complaints/photos/{evidence.id}"
    return save_complaint(payload, request, db, evidence)


@router.get("/photos/{photo_id}")
def evidence_image(photo_id: UUID, db: Session = db_dependency):
    evidence = db.get(Evidence, photo_id.hex)
    if not evidence:
        raise HTTPException(404, "Photo not found.")
    return Response(
        evidence.content,
        media_type="image/jpeg",
        headers={"Cache-Control": "private, no-store"},
    )


class StatusUpdate(BaseModel):
    status: Literal["Under Review", "Cascade Flagged", "Resolved"]


def official(request: Request, authorization: str = Header(default="")):
    if not authorization.startswith("Bearer "):
        raise HTTPException(401, "Sign in to the control room.")
    url = os.getenv("PLANNER_URL", "http://127.0.0.1:8000").rstrip("/")
    try:
        response = httpx.get(
            url + "/auth/session", headers={"Authorization": authorization}, timeout=4
        )
    except httpx.HTTPError as exc:
        raise HTTPException(503, "Session service unavailable.") from exc
    if (
        response.status_code == 200
        and request.method != "GET"
        and response.json().get("role") not in {"administrator", "officer"}
    ):
        raise HTTPException(403, "Officer required")
    if response.status_code != 200:
        raise HTTPException(401, "Sign in again to the control room.")


@router.patch("/{complaint_id}/status", dependencies=[Depends(official)])
def change_status(
    complaint_id: int, update: StatusUpdate, db: Session = db_dependency
):
    if not db.get(Complaint, complaint_id):
        raise HTTPException(404, "Complaint not found.")
    db.merge(ComplaintState(complaint_id=complaint_id, status=update.status))
    db.commit()
    return update


@router.get("", dependencies=[Depends(official)])
def reports(
    limit: int = Query(100, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: Session = db_dependency,
):
    rows = report_rows(db, limit, offset)
    by_id = {r["id"]: r for r in rows}
    for pin in db.query(ComplaintPin).filter(ComplaintPin.complaint_id.in_(list(by_id))):
        by_id[pin.complaint_id]["pin"] = {"lat": pin.latitude, "lng": pin.longitude}
    return rows


@router.get("/{complaint_id}")
def track(complaint_id: int, db: Session = db_dependency):
    rows = report_rows(db, 1, 0, complaint_id)
    if not rows:
        raise HTTPException(404, "No such complaint.")
    row = rows[0]
    row.pop("photo_url")
    row.pop("verified")
    return row


def report_rows(db, limit, offset, complaint_id=None):
    query = (
        db.query(Complaint, Cluster.id, Cluster.report_count, ComplaintState.status)
        .outerjoin(
            Cluster,
            and_(
                func.lower(Cluster.area) == func.lower(Complaint.area),
                func.lower(Cluster.category) == func.lower(Complaint.category),
                Complaint.created_at.between(Cluster.first_seen, Cluster.last_seen),
            ),
        )
        .outerjoin(ComplaintState, ComplaintState.complaint_id == Complaint.id)
    )
    if complaint_id is not None:
        query = query.filter(Complaint.id == complaint_id)
    rows = query.order_by(Complaint.id.desc()).limit(limit).offset(offset).all()
    return [
        {
            "id": c.id,
            "category": c.category,
            "area": c.area,
            "description": c.description,
            "verified": c.verified,
            "created_at": c.created_at,
            "photo_url": c.photo_url,
            "cluster_id": cid,
            "status": state or ("Clustered" if count and count > 1 else "Open"),
        }
        for c, cid, count, state in rows
    ]
