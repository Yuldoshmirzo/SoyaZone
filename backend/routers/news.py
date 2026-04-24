from fastapi import APIRouter, Depends, BackgroundTasks
from sqlalchemy.orm import Session
from datetime import datetime

from ..database import get_db
from ..models import NewsArticle
from ..auth import get_current_user
from ..models import User
from ..news_service import fetch_news

router = APIRouter(prefix="/api/news", tags=["news"])


def _refresh_news(db: Session):
    articles = fetch_news()
    new_count = 0
    for a in articles:
        exists = db.query(NewsArticle).filter(NewsArticle.url == a["url"]).first()
        if not exists:
            news = NewsArticle(**a)
            db.add(news)
            new_count += 1
    if new_count:
        db.commit()
    return new_count


@router.get("/")
def get_news(
    limit: int = 30,
    category: str = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    query = db.query(NewsArticle).order_by(NewsArticle.published_at.desc())
    if category:
        query = query.filter(NewsArticle.category == category)
    articles = query.limit(limit).all()

    return [
        {
            "id": a.id,
            "title": a.title,
            "summary": a.summary,
            "url": a.url,
            "source": a.source,
            "category": a.category,
            "published_at": a.published_at.isoformat() if a.published_at else None,
        }
        for a in articles
    ]


@router.post("/refresh")
def refresh_news(
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    background_tasks.add_task(_refresh_news, db)
    return {"message": "News refresh started in background"}


@router.get("/categories")
def get_categories(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    rows = db.query(NewsArticle.category).distinct().all()
    return [r[0] for r in rows if r[0]]
