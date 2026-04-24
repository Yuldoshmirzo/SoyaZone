from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel
from datetime import datetime
from typing import Optional, List

from ..database import get_db
from ..models import User, Task
from ..auth import get_current_user
from ..ai_service import suggest_task_approach

router = APIRouter(prefix="/api/tasks", tags=["tasks"])

VALID_PRIORITIES = {"red", "yellow", "green"}
VALID_STATUSES = {"todo", "in_progress", "done"}


class TaskCreate(BaseModel):
    title: str
    description: Optional[str] = None
    priority: str = "green"
    due_date: Optional[datetime] = None
    tags: Optional[List[str]] = []


class TaskUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    priority: Optional[str] = None
    status: Optional[str] = None
    due_date: Optional[datetime] = None
    tags: Optional[List[str]] = None


@router.get("/")
def list_tasks(
    status: Optional[str] = None,
    priority: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    query = db.query(Task).filter(Task.user_id == current_user.id)
    if status:
        query = query.filter(Task.status == status)
    if priority:
        query = query.filter(Task.priority == priority)

    # Sort by priority (red > yellow > green) then by due_date
    priority_order = {"red": 0, "yellow": 1, "green": 2}
    tasks = query.all()
    tasks.sort(key=lambda t: (priority_order.get(t.priority, 3), t.due_date or datetime.max))

    return [_task_to_dict(t) for t in tasks]


@router.post("/")
def create_task(
    body: TaskCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    if body.priority not in VALID_PRIORITIES:
        raise HTTPException(status_code=400, detail="Priority must be red, yellow, or green")

    ai_notes = suggest_task_approach(body.title, body.description or "", body.priority)

    task = Task(
        user_id=current_user.id,
        title=body.title.strip(),
        description=body.description,
        priority=body.priority,
        due_date=body.due_date,
        tags=body.tags or [],
        ai_notes=ai_notes
    )
    db.add(task)
    db.commit()
    db.refresh(task)
    return _task_to_dict(task)


@router.patch("/{task_id}")
def update_task(
    task_id: int,
    body: TaskUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    task = db.query(Task).filter(Task.id == task_id, Task.user_id == current_user.id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")

    if body.title is not None:
        task.title = body.title.strip()
    if body.description is not None:
        task.description = body.description
    if body.priority is not None:
        if body.priority not in VALID_PRIORITIES:
            raise HTTPException(status_code=400, detail="Invalid priority")
        task.priority = body.priority
    if body.status is not None:
        if body.status not in VALID_STATUSES:
            raise HTTPException(status_code=400, detail="Invalid status")
        task.status = body.status
        if body.status == "done":
            task.completed_at = datetime.utcnow()
    if body.due_date is not None:
        task.due_date = body.due_date
    if body.tags is not None:
        task.tags = body.tags

    db.commit()
    db.refresh(task)
    return _task_to_dict(task)


@router.delete("/{task_id}")
def delete_task(
    task_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    task = db.query(Task).filter(Task.id == task_id, Task.user_id == current_user.id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    db.delete(task)
    db.commit()
    return {"message": "Task deleted"}


@router.get("/summary")
def task_summary(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    all_tasks = db.query(Task).filter(Task.user_id == current_user.id).all()
    return {
        "total": len(all_tasks),
        "by_priority": {
            "red": len([t for t in all_tasks if t.priority == "red" and t.status != "done"]),
            "yellow": len([t for t in all_tasks if t.priority == "yellow" and t.status != "done"]),
            "green": len([t for t in all_tasks if t.priority == "green" and t.status != "done"]),
        },
        "by_status": {
            "todo": len([t for t in all_tasks if t.status == "todo"]),
            "in_progress": len([t for t in all_tasks if t.status == "in_progress"]),
            "done": len([t for t in all_tasks if t.status == "done"]),
        }
    }


def _task_to_dict(t: Task) -> dict:
    return {
        "id": t.id,
        "title": t.title,
        "description": t.description,
        "priority": t.priority,
        "status": t.status,
        "due_date": t.due_date.isoformat() if t.due_date else None,
        "created_at": t.created_at.isoformat(),
        "completed_at": t.completed_at.isoformat() if t.completed_at else None,
        "ai_notes": t.ai_notes,
        "tags": t.tags or []
    }
