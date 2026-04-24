from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from pydantic import BaseModel
from datetime import datetime
from typing import List, Optional
import json

from ..database import get_db
from ..models import User, KnowledgeAssessment
from ..auth import get_current_user
from ..config import BANKING_QUESTIONS
from ..ai_service import analyse_assessment

router = APIRouter(prefix="/api/assessment", tags=["assessment"])


class SubmitAnswers(BaseModel):
    answers: List[dict]  # [{question_id, selected}]


@router.get("/questions")
def get_questions(current_user: User = Depends(get_current_user)):
    """Return questions without revealing correct answers."""
    questions_safe = []
    for q in BANKING_QUESTIONS:
        questions_safe.append({
            "id": q["id"],
            "category": q["category"],
            "question": q["question"],
            "options": q["options"],
        })
    return {
        "questions": questions_safe,
        "time_limit": 120,
        "total": len(questions_safe)
    }


@router.post("/submit")
def submit_assessment(body: SubmitAnswers, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    q_map = {q["id"]: q for q in BANKING_QUESTIONS}
    cat_scores = {}
    cat_counts = {}
    detailed = []

    for ans in body.answers:
        qid = ans.get("question_id")
        selected = ans.get("selected")
        q = q_map.get(qid)
        if not q:
            continue
        cat = q["category"]
        correct = (selected == q["correct"])
        score = 100 if correct else 0

        cat_scores[cat] = cat_scores.get(cat, 0) + score
        cat_counts[cat] = cat_counts.get(cat, 0) + 1

        detailed.append({
            "question_id": qid,
            "category": cat,
            "selected": selected,
            "correct_index": q["correct"],
            "is_correct": correct,
            "explanation": q["explanation"]
        })

    # Normalise to percentages
    scores_pct = {}
    for cat, total in cat_scores.items():
        scores_pct[cat] = round(total / cat_counts[cat], 1)

    weak_areas = [cat for cat, pct in scores_pct.items() if pct < 70]
    overall = round(sum(scores_pct.values()) / len(scores_pct), 1) if scores_pct else 0

    ai_analysis = analyse_assessment(scores_pct, weak_areas, current_user.full_name or current_user.username)

    assessment = KnowledgeAssessment(
        user_id=current_user.id,
        total_score=overall,
        scores_by_category=scores_pct,
        answers=detailed,
        weak_areas=weak_areas,
        ai_analysis=ai_analysis
    )
    db.add(assessment)
    db.commit()
    db.refresh(assessment)

    return {
        "assessment_id": assessment.id,
        "total_score": overall,
        "scores_by_category": scores_pct,
        "weak_areas": weak_areas,
        "detailed_answers": detailed,
        "ai_analysis": ai_analysis
    }


@router.get("/history")
def get_history(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    records = (
        db.query(KnowledgeAssessment)
        .filter(KnowledgeAssessment.user_id == current_user.id)
        .order_by(KnowledgeAssessment.taken_at.desc())
        .limit(10)
        .all()
    )
    return [
        {
            "id": r.id,
            "total_score": r.total_score,
            "scores_by_category": r.scores_by_category,
            "weak_areas": r.weak_areas,
            "ai_analysis": r.ai_analysis,
            "taken_at": r.taken_at.isoformat()
        }
        for r in records
    ]


@router.get("/latest")
def get_latest(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    record = (
        db.query(KnowledgeAssessment)
        .filter(KnowledgeAssessment.user_id == current_user.id)
        .order_by(KnowledgeAssessment.taken_at.desc())
        .first()
    )
    if not record:
        return None
    return {
        "id": record.id,
        "total_score": record.total_score,
        "scores_by_category": record.scores_by_category,
        "weak_areas": record.weak_areas,
        "ai_analysis": record.ai_analysis,
        "taken_at": record.taken_at.isoformat()
    }
