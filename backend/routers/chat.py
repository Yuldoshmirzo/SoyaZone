from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import List

from ..database import get_db
from ..models import User, ChatMessage
from ..auth import get_current_user
from ..ai_service import aria_chat
from ..models import KnowledgeAssessment

router = APIRouter(prefix="/api/chat", tags=["chat"])


class ChatRequest(BaseModel):
    message: str
    context: str = "general"


@router.post("/")
def chat(
    body: ChatRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    # Build user context
    latest_assessment = (
        db.query(KnowledgeAssessment)
        .filter(KnowledgeAssessment.user_id == current_user.id)
        .order_by(KnowledgeAssessment.taken_at.desc())
        .first()
    )
    user_context = {
        "name": current_user.full_name or current_user.username,
        "robot_name": current_user.robot_name,
        "department": current_user.department,
        "role": current_user.role,
        "weak_areas": latest_assessment.weak_areas if latest_assessment else []
    }

    # Retrieve recent history (last 10 messages)
    history = (
        db.query(ChatMessage)
        .filter(ChatMessage.user_id == current_user.id, ChatMessage.context == body.context)
        .order_by(ChatMessage.created_at.desc())
        .limit(10)
        .all()
    )
    history.reverse()
    messages = [{"role": m.role, "content": m.content} for m in history]
    messages.append({"role": "user", "content": body.message})

    reply = aria_chat(messages, user_context)

    # Save both user message and reply
    db.add(ChatMessage(user_id=current_user.id, role="user", content=body.message, context=body.context))
    db.add(ChatMessage(user_id=current_user.id, role="assistant", content=reply, context=body.context))
    db.commit()

    return {"reply": reply, "robot_name": current_user.robot_name}


@router.get("/history")
def chat_history(
    context: str = "general",
    limit: int = 30,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    messages = (
        db.query(ChatMessage)
        .filter(ChatMessage.user_id == current_user.id, ChatMessage.context == context)
        .order_by(ChatMessage.created_at.desc())
        .limit(limit)
        .all()
    )
    messages.reverse()
    return [
        {
            "id": m.id,
            "role": m.role,
            "content": m.content,
            "created_at": m.created_at.isoformat()
        }
        for m in messages
    ]


@router.delete("/history")
def clear_history(
    context: str = "general",
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    db.query(ChatMessage).filter(
        ChatMessage.user_id == current_user.id,
        ChatMessage.context == context
    ).delete()
    db.commit()
    return {"message": "Chat history cleared"}
