from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Cluster, Complaint, ComplaintState
from app.schemas import ClusterComplaintsResponse, ClusterOut
from app.services.clustering import normalize_area

router = APIRouter(prefix="/clusters", tags=["Clusters"])


@router.get("", response_model=list[ClusterOut])
def list_clusters(
    area: Optional[str] = Query(
        default=None, description="Filter by area (case-insensitive)"
    ),
    category: Optional[str] = Query(
        default=None, description="Filter by category (case-insensitive)"
    ),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
) -> list[Cluster]:
    """List complaint clusters ordered by most recently seen."""
    query = db.query(Cluster)

    if area:
        query = query.filter(func.lower(Cluster.area) == normalize_area(area).lower())
    if category:
        query = query.filter(func.lower(Cluster.category) == category.strip().lower())

    return (
        query.order_by(Cluster.last_seen.desc(), Cluster.id.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )


@router.get("/{cluster_id}", response_model=ClusterOut)
def get_cluster(cluster_id: int, db: Session = Depends(get_db)):
    cluster = db.get(Cluster, cluster_id)
    if not cluster:
        raise HTTPException(404, "No such cluster.")
    return cluster


@router.get("/{cluster_id}/complaints", response_model=ClusterComplaintsResponse)
def get_cluster_complaints(
    cluster_id: int,
    db: Session = Depends(get_db),
) -> ClusterComplaintsResponse:
    """View a specific cluster and all complaints belonging to it."""
    cluster = db.query(Cluster).filter(Cluster.id == cluster_id).first()
    if cluster is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Cluster with id {cluster_id} not found.",
        )

    complaints = (
        db.query(Complaint)
        .filter(
            func.lower(Complaint.area) == cluster.area.lower(),
            func.lower(Complaint.category) == cluster.category.lower(),
            Complaint.created_at >= cluster.first_seen,
            Complaint.created_at <= cluster.last_seen,
        )
        .order_by(Complaint.created_at.desc(), Complaint.id.desc())
        .all()
    )

    return ClusterComplaintsResponse(cluster=cluster, complaints=complaints)


@router.get("/{cluster_id}/active")
def active_clusters(cluster_id: int, db: Session = Depends(get_db)):
    """Only unresolved counts for the selected area cross the planner boundary."""
    selected = db.get(Cluster, cluster_id)
    if selected is None:
        raise HTTPException(404, "Unknown cluster.")
    query = (
        db.query(Cluster.id, Cluster.category, func.count(Complaint.id))
        .join(
            Complaint,
            (func.lower(Complaint.area) == func.lower(Cluster.area))
            & (func.lower(Complaint.category) == func.lower(Cluster.category))
            & Complaint.created_at.between(Cluster.first_seen, Cluster.last_seen),
        )
        .outerjoin(ComplaintState, ComplaintState.complaint_id == Complaint.id)
        .filter(
            func.lower(Cluster.area) == selected.area.lower(),
            func.coalesce(ComplaintState.status, "Open") != "Resolved",
        )
    )
    # Nearby complaints are not evidence that the same response is needed.
    query = query.filter(Cluster.id == cluster_id)
    rows = query.group_by(Cluster.id, Cluster.category).all()
    if not any(cid == cluster_id for cid, _, _ in rows):
        raise HTTPException(409, "This cluster is resolved.")
    return {
        "area": selected.area,
        **({"accident_reported": bool(query.with_entities(Complaint.id).filter(
            Complaint.description.ilike("%accident%") |
            Complaint.description.ilike("%collision%") |
            Complaint.description.ilike("%crash%")
        ).first())} if selected.category.casefold() == "traffic" else {}),
        "clusters": [
            {"category": category, "reports": count} for _, category, count in rows
        ],
    }
