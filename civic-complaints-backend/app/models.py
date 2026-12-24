from datetime import UTC, datetime

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    LargeBinary,
    String,
    Text,
)

from app.database import Base


def utcnow() -> datetime:
    """Return current UTC time as a naive datetime for consistent SQLite storage/comparison."""
    return datetime.now(UTC).replace(tzinfo=None)


class ComplaintPin(Base):
    __tablename__ = "complaint_pins"
    complaint_id = Column(Integer, ForeignKey("complaints.id", ondelete="CASCADE"), primary_key=True)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)


class Complaint(Base):
    __tablename__ = "complaints"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    area = Column(String(120), nullable=False, index=True)
    category = Column(String(80), nullable=False, index=True)
    description = Column(Text, nullable=False)
    photo_url = Column(String(500), nullable=True)
    phone = Column(String(30), nullable=True)
    device_id = Column(String(120), nullable=False, index=True)
    ip = Column(String(64), nullable=False, index=True)
    verified = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime, nullable=False, default=utcnow, index=True)


class Cluster(Base):
    __tablename__ = "clusters"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    area = Column(String(120), nullable=False, index=True)
    category = Column(String(80), nullable=False, index=True)
    report_count = Column(Integer, nullable=False, default=1)
    first_seen = Column(DateTime, nullable=False, default=utcnow)
    last_seen = Column(DateTime, nullable=False, default=utcnow, index=True)


class RateLog(Base):
    __tablename__ = "rate_log"

    id = Column(Integer, primary_key=True, autoincrement=True)
    device_id = Column(String(120), nullable=False, index=True)
    ip = Column(String(64), nullable=False, index=True)
    timestamp = Column(DateTime, nullable=False, default=utcnow, index=True)


class ComplaintState(Base):
    __tablename__ = "complaint_state"
    complaint_id = Column(Integer, primary_key=True)
    status = Column(String(40), nullable=False)


class Evidence(Base):
    __tablename__ = "evidence"
    id = Column(String(32), primary_key=True)
    content = Column(LargeBinary, nullable=False)
