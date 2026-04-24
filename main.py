import os
from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager

from backend.database import engine, Base
from backend.routers import auth, assessment, documents, tasks, chat, news
from backend.news_service import fetch_news
from backend.models import NewsArticle
from backend.database import SessionLocal


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Create tables
    Base.metadata.create_all(bind=engine)
    os.makedirs("uploads", exist_ok=True)
    os.makedirs("data", exist_ok=True)

    # Initial news fetch
    try:
        db = SessionLocal()
        existing = db.query(NewsArticle).count()
        if existing == 0:
            articles = fetch_news()
            for a in articles:
                exists = db.query(NewsArticle).filter(NewsArticle.url == a["url"]).first()
                if not exists:
                    db.add(NewsArticle(**a))
            db.commit()
        db.close()
    except Exception:
        pass

    yield


app = FastAPI(
    title="RiskCulture AI Platform",
    description="Banking Risk Culture & Knowledge Management Platform",
    version="1.0.0",
    lifespan=lifespan
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# API routers
app.include_router(auth.router)
app.include_router(assessment.router)
app.include_router(documents.router)
app.include_router(tasks.router)
app.include_router(chat.router)
app.include_router(news.router)

# Serve static frontend
app.mount("/static", StaticFiles(directory="frontend/static"), name="static")


@app.get("/")
def serve_index():
    return FileResponse("frontend/index.html")


@app.get("/{full_path:path}")
def serve_spa(full_path: str):
    # Serve specific HTML pages
    page_map = {
        "dashboard": "frontend/dashboard.html",
        "assessment": "frontend/assessment.html",
        "documents": "frontend/documents.html",
        "tasks": "frontend/tasks.html",
        "news": "frontend/news.html",
        "chat": "frontend/chat.html",
    }
    if full_path in page_map and os.path.exists(page_map[full_path]):
        return FileResponse(page_map[full_path])
    return FileResponse("frontend/index.html")
