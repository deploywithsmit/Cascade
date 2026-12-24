import secrets
import threading
from datetime import datetime, timedelta

from fastapi import HTTPException, status

from app.models import utcnow

OTP_TTL_SECONDS = 600  # 10 minutes

_lock = threading.Lock()
_otp_store: dict[str, tuple[str, datetime]] = {}


def generate_otp(phone: str) -> str:
    """Generate a 6-digit OTP code and store it with a TTL (mock SMS)."""
    normalized_phone = phone.strip()
    code = f"{secrets.randbelow(1_000_000):06d}"
    expires_at = utcnow() + timedelta(seconds=OTP_TTL_SECONDS)

    with _lock:
        _otp_store[normalized_phone] = (code, expires_at)

    return code


def verify_otp(phone: str, code: str) -> bool:
    """Verify a 6-digit OTP code for the given phone number."""
    normalized_phone = phone.strip()
    submitted_code = code.strip()

    with _lock:
        entry = _otp_store.get(normalized_phone)
        if entry is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="No active OTP found for this phone number. Please request a new OTP.",
            )

        stored_code, expires_at = entry
        if utcnow() > expires_at:
            del _otp_store[normalized_phone]
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="OTP has expired. Please request a new OTP.",
            )

        if not secrets.compare_digest(stored_code, submitted_code):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid OTP code.",
            )

        del _otp_store[normalized_phone]
        return True


def clear_otp_store() -> None:
    """Clear all stored OTPs (intended for tests)."""
    with _lock:
        _otp_store.clear()
