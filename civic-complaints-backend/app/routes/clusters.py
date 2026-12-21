from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Cluster, Complaint
from app.schemas import ClusterComplaintsResponse, ClusterOut

router = APIRouter(prefix="/clusters", tags=["Clusters"])


@router.get("", response_model=list[ClusterOut])
def list_clusters(
    area: Optional[str] = Query(default=None, description="Filter by area (case-insensitive)"),
    category: Optional[str] = Query(default=None, description="Filter by category (case-insensitive)"),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
) -> list[Cluster]:
    """List complaint clusters ordered by most recently seen."""
    query = db.query(Cluster)

    if area:
        query = query.filter(func.lower(Cluster.area) == area.strip().lower())
    if category:
        query = query.filter(func.lower(Cluster.category) == category.strip().lower())

    return (
        query.order_by(Cluster.last_seen.desc(), Cluster.id.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )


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
