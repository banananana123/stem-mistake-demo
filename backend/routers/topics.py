"""
FastAPI Router for Topics (By Topic view).
"""

from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models import Topic
from backend.schemas import TopicCreate, TopicResponse

router = APIRouter(prefix="/topics", tags=["Topics"])


@router.get("", response_model=List[TopicResponse])
def list_topics(
    subject: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    """Lists topics, optionally filtered by subject, with question counts."""
    query = db.query(Topic)
    if subject and subject != "All":
        query = query.filter(Topic.subject == subject)
    topics = query.all()

    results = []
    for t in topics:
        resp = TopicResponse.model_validate(t)
        resp.question_count = len(t.questions)
        results.append(resp)
    return results


@router.post("", response_model=TopicResponse)
def create_topic(payload: TopicCreate, db: Session = Depends(get_db)):
    """Creates a new topic node."""
    topic = Topic(
        subject=payload.subject,
        name=payload.name,
        code=payload.code,
        parent_id=payload.parent_id,
        description=payload.description,
    )
    db.add(topic)
    db.commit()
    db.refresh(topic)
    return topic
