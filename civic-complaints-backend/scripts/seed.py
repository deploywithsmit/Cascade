import argparse
import csv
import sys
from datetime import datetime, timedelta
from pathlib import Path

from sqlalchemy.orm import Session

# Allow running directly as `python scripts/seed.py`
PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from app.database import Base, SessionLocal, engine
from app.models import Cluster, Complaint, RateLog, utcnow, Evidence, ComplaintState
from app.services.clustering import assign_to_cluster, normalize_area

DEFAULT_CSV_FILES = [
    PROJECT_ROOT / "data" / "traffic_complaints.csv",
    PROJECT_ROOT / "data" / "water_complaints.csv",
]


def _parse_bool(value: str | None) -> bool:
    return str(value or "").strip().lower() in {"1", "true", "yes", "y"}


def _parse_timestamp(row: dict[str, str], reference_time: datetime) -> datetime:
    if row.get("created_at"):
        dt = datetime.fromisoformat(row["created_at"].strip())
        return dt.replace(tzinfo=None) if dt.tzinfo else dt
    minutes_ago = float(row.get("minutes_ago") or 0)
    return reference_time - timedelta(minutes=minutes_ago)


def seed_from_csv_files(
    db: Session,
    csv_paths: list[Path],
    clear_existing: bool = False,
    reference_time: datetime | None = None,
) -> tuple[int, int]:
    """Load complaints from CSV files, create clusters, and log rate entries.

    Returns (complaints_inserted, clusters_created_or_updated).
    """
    if clear_existing:
        db.query(Evidence).delete()
        db.query(ComplaintState).delete()
        db.query(Complaint).delete()
        db.query(Cluster).delete()
        db.query(RateLog).delete()
        db.flush()

    now = reference_time or utcnow()
    rows: list[tuple[datetime, dict[str, str]]] = []

    for path in csv_paths:
        if not path.exists():
            raise FileNotFoundError(f"CSV file not found: {path}")
        with path.open("r", encoding="utf-8", newline="") as f:
            reader = csv.DictReader(f)
            for row in reader:
                ts = _parse_timestamp(row, now)
                rows.append((ts, row))

    # Process oldest-first so 1-hour clustering windows evolve chronologically
    rows.sort(key=lambda item: item[0])

    touched_cluster_ids: set[int] = set()
    inserted_count = 0

    for created_at, row in rows:
        area = normalize_area(row.get("area") or "")
        category = (row.get("category") or "").strip()
        description = (row.get("description") or "").strip()
        device_id = (row.get("device_id") or "").strip()
        ip = (row.get("ip") or "127.0.0.1").strip()

        complaint = Complaint(
            area=area,
            category=category,
            description=description,
            photo_url=(row.get("photo_url") or "").strip() or None,
            phone=(row.get("phone") or "").strip() or None,
            device_id=device_id,
            ip=ip,
            verified=_parse_bool(row.get("verified")),
            created_at=created_at,
        )
        db.add(complaint)
        db.add(RateLog(device_id=device_id, ip=ip, timestamp=created_at))

        cluster, _ = assign_to_cluster(db, area=area, category=category, now=created_at)
        touched_cluster_ids.add(cluster.id)
        inserted_count += 1

    db.commit()
    return inserted_count, len(touched_cluster_ids)


def main() -> None:
    parser = argparse.ArgumentParser(description="Seed civic complaints from CSV files.")
    parser.add_argument(
        "--clear",
        action="store_true",
        help="Clear existing complaints, clusters, and rate_log rows before seeding.",
    )
    parser.add_argument(
        "--files",
        nargs="+",
        type=Path,
        default=DEFAULT_CSV_FILES,
        help="CSV files to load (defaults to traffic_complaints.csv and water_complaints.csv).",
    )
    args = parser.parse_args()

    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        complaints_count, clusters_count = seed_from_csv_files(
            db,
            csv_paths=args.files,
            clear_existing=args.clear,
        )
        print(
            f"Seeded {complaints_count} complaints across {clusters_count} clusters "
            f"from {len(args.files)} CSV file(s)."
        )
    finally:
        db.close()


if __name__ == "__main__":
    main()
