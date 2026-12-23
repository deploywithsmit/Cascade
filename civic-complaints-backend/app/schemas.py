from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict, Field


class OTPRequest(BaseModel):
    phone: str = Field(..., min_length=5, max_length=30, description="Phone number to send mock OTP to")


class OTPResponse(BaseModel):
    phone: str
    otp_code: str
    expires_in_seconds: int
    message: str


class ComplaintCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    latitude: float | None = Field(None, ge=-90, le=90)
    longitude: float | None = Field(None, ge=-180, le=180)
    area: str = Field(..., min_length=1, max_length=120)
    category: str = Field(..., min_length=1, max_length=80)
    description: str = Field(..., min_length=1, max_length=5000)
    photo_url: Optional[str] = Field(default=None, max_length=500)
    phone: Optional[str] = Field(default=None, max_length=30)
    device_id: str = Field(..., min_length=1, max_length=120)
    otp_code: Optional[str] = Field(
        default=None,
        min_length=6,
        max_length=6,
        description="Optional 6-digit OTP code from /otp/request",
    )


class ComplaintOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    area: str
    category: str
    description: str
    photo_url: Optional[str]
    phone: Optional[str]
    device_id: str
    ip: str
    verified: bool
    created_at: datetime


class ClusterOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    area: str
    category: str
    report_count: int
    first_seen: datetime
    last_seen: datetime


class ComplaintSubmitResponse(BaseModel):
    complaint: ComplaintOut
    cluster: ClusterOut
    is_duplicate_cluster: bool


class ClusterMember(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    area: str
    category: str
    description: str
    created_at: datetime
    verified: bool


class ClusterComplaintsResponse(BaseModel):
    cluster: ClusterOut
    complaints: list[ClusterMember]
