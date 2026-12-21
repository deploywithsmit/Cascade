from fastapi import APIRouter

from app.schemas import OTPRequest, OTPResponse
from app.services.otp import OTP_TTL_SECONDS, generate_otp

router = APIRouter(prefix="/otp", tags=["OTP"])


@router.post("/request", response_model=OTPResponse)
def request_otp(payload: OTPRequest) -> OTPResponse:
    """Generate a 6-digit OTP code for optional phone verification (SMS mocked for demo)."""
    code = generate_otp(payload.phone)
    return OTPResponse(
        phone=payload.phone.strip(),
        otp_code=code,
        expires_in_seconds=OTP_TTL_SECONDS,
        message="Mock SMS sent: use otp_code when submitting your complaint.",
    )
