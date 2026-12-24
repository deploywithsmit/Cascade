from datetime import datetime, timedelta
from math import ceil

from fastapi import HTTPException, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.models import RateLog, utcnow

RATE_LIMIT_MAX_COMPLAINTS = 5
RATE_LIMIT_WINDOW_MINUTES = 60


def check_and_log_rate_limit(
    db: Session,
    device_id: str,
    ip: str,
    now: datetime | None = None,
) -> None:
    """Block a device/IP submitting more than 5 complaints in a rolling 60-minute window."""
    current_time = now or utcnow()
    window_start = current_time - timedelta(minutes=RATE_LIMIT_WINDOW_MINUTES)

    recent = (
        db.query(RateLog)
        .filter(
            RateLog.timestamp >= window_start,
            or_(RateLog.device_id == device_id, RateLog.ip == ip),
        )
        .order_by(RateLog.timestamp.desc())
        .limit(RATE_LIMIT_MAX_COMPLAINTS)
        .all()
    )

    if len(recent) == RATE_LIMIT_MAX_COMPLAINTS:
        wait = max(1, ceil((recent[-1].timestamp - window_start).total_seconds()))
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            headers={"Retry-After": str(wait)},
            detail=(
                f"Rate limit exceeded: maximum {RATE_LIMIT_MAX_COMPLAINTS} complaints "
                f"allowed per {RATE_LIMIT_WINDOW_MINUTES}-minute rolling window."
            ),
        )

    db.add(RateLog(device_id=device_id, ip=ip, timestamp=current_time))
