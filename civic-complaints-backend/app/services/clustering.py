import re
from datetime import datetime, timedelta
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models import Cluster, utcnow

CLUSTER_WINDOW_HOURS = 1


def normalize_area(area: str) -> str:
    # Match a road with its junction qualifier, keeping other street names intact.
    clean = " ".join(area.split())
    clean = re.sub(r"(?i)\bm\.?\s*g\.?\s+road\b", "MG Road", clean)
    return re.sub(
        r"(?i)(\b(?:road|street|avenue))\s+junction(?:,?\s+sector\s+\d+)?$",
        r"\1",
        clean,
    )


def assign_to_cluster(
    db: Session,
    area: str,
    category: str,
    now: datetime | None = None,
) -> tuple[Cluster, bool]:
    """Match area & category against clusters from the last hour; increment or create."""
    current_time = now or utcnow()
    area_clean = normalize_area(area)
    category_clean = category.strip()
    window_start = current_time - timedelta(hours=CLUSTER_WINDOW_HOURS)

    existing = (
        db.query(Cluster)
        .filter(
            func.lower(Cluster.area) == area_clean.lower(),
            func.lower(Cluster.category) == category_clean.lower(),
            Cluster.last_seen >= window_start,
        )
        .order_by(Cluster.last_seen.desc())
        .first()
    )

    if existing is not None:
        existing.report_count += 1
        if current_time > existing.last_seen:
            existing.last_seen = current_time
        if current_time < existing.first_seen:
            existing.first_seen = current_time
        db.flush()
        return existing, True

    cluster = Cluster(
        area=area_clean,
        category=category_clean,
        report_count=1,
        first_seen=current_time,
        last_seen=current_time,
    )
    db.add(cluster)
    db.flush()
    return cluster, False
