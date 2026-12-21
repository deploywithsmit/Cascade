from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Complaint, utcnow
from app.schemas import ComplaintCreate, ComplaintSubmitResponse
from app.services.clustering import assign_to_cluster
from app.services.otp import verify_otp
from app.services.rate_limiter import check_and_log_rate_limit

router = APIRouter(prefix="/complaints", tags=["Complaints"])


def _extract_client_ip(request: Request) -> str:
    forwarded_for = request.headers.get("x-forwarded-for")
    if forwarded_for:
        return forwarded_for.split(",")[0].strip()
    if request.client and request.client.host:
        return request.client.host
    return "unknown"


@router.post("", response_model=ComplaintSubmitResponse, status_code=status.HTTP_201_CREATED)
def submit_complaint(
    payload: ComplaintCreate,
    request: Request,
    db: Session = Depends(get_db),
) -> ComplaintSubmitResponse:
    """Submit a public civic complaint with rate-limiting, duplicate clustering, and optional OTP."""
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
        area=payload.area.strip(),
        category=payload.category.strip(),
        description=payload.description.strip(),
        photo_url=payload.photo_url.strip() if payload.photo_url else None,
        phone=payload.phone.strip() if payload.phone else None,
        device_id=device_id,
        ip=client_ip,
        verified=verified,
        created_at=now,
    )
    db.add(complaint)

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
