import os
import uuid
from fastapi import APIRouter, Depends, UploadFile, File, HTTPException
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session
from typing import List
from pydantic import BaseModel

from ..database import get_db
from ..models import User, Document, DocumentChunk
from ..auth import get_current_user
from ..document_service import process_document
from ..ai_service import get_embedding, find_top_chunks, answer_from_documents
from ..config import UPLOAD_DIR

router = APIRouter(prefix="/api/documents", tags=["documents"])

ALLOWED_EXTENSIONS = {"pdf", "txt"}


@router.post("/upload")
async def upload_document(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    ext = file.filename.rsplit(".", 1)[-1].lower() if "." in file.filename else ""
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=400, detail="Only PDF and TXT files are supported")

    user_dir = os.path.join(UPLOAD_DIR, str(current_user.id))
    os.makedirs(user_dir, exist_ok=True)

    unique_name = f"{uuid.uuid4().hex}.{ext}"
    file_path = os.path.join(user_dir, unique_name)

    content = await file.read()
    if len(content) > 20 * 1024 * 1024:  # 20 MB limit
        raise HTTPException(status_code=400, detail="File too large (max 20 MB)")

    with open(file_path, "wb") as f:
        f.write(content)

    doc = Document(
        user_id=current_user.id,
        filename=unique_name,
        original_filename=file.filename,
        file_path=file_path,
        file_type=ext,
        file_size=len(content)
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)

    # Process in background-style (synchronous for now, fast enough for docs)
    try:
        chunks_data = process_document(file_path, ext)
        for c in chunks_data:
            chunk = DocumentChunk(
                document_id=doc.id,
                chunk_index=c["chunk_index"],
                content=c["content"],
                embedding=c["embedding"]
            )
            db.add(chunk)
        doc.total_chunks = len(chunks_data)
        db.commit()
    except Exception as e:
        # Keep the doc record but note failure
        doc.total_chunks = -1
        db.commit()
        return {"id": doc.id, "filename": file.filename, "warning": f"Processed with errors: {str(e)}"}

    return {
        "id": doc.id,
        "filename": file.filename,
        "chunks": doc.total_chunks,
        "message": "Document uploaded and indexed successfully!"
    }


@router.get("/")
def list_documents(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    docs = db.query(Document).filter(Document.user_id == current_user.id).order_by(Document.uploaded_at.desc()).all()
    return [
        {
            "id": d.id,
            "filename": d.original_filename,
            "file_type": d.file_type,
            "file_size": d.file_size,
            "total_chunks": d.total_chunks,
            "uploaded_at": d.uploaded_at.isoformat()
        }
        for d in docs
    ]


class QueryRequest(BaseModel):
    question: str
    document_ids: List[int] = []


@router.post("/query")
def query_documents(
    body: QueryRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    if not body.question.strip():
        raise HTTPException(status_code=400, detail="Question cannot be empty")

    # Get user's documents (or specific ones)
    doc_query = db.query(Document).filter(Document.user_id == current_user.id)
    if body.document_ids:
        doc_query = doc_query.filter(Document.id.in_(body.document_ids))
    docs = doc_query.all()

    if not docs:
        return {"answer": "No documents found. Please upload regulatory documents first.", "sources": []}

    # Get all chunks
    doc_ids = [d.id for d in docs]
    all_chunks = (
        db.query(DocumentChunk)
        .filter(DocumentChunk.document_id.in_(doc_ids))
        .all()
    )

    # Filter chunks that have embeddings
    chunks_with_emb = [c for c in all_chunks if c.embedding]

    if not chunks_with_emb:
        # No embeddings — do keyword search fallback
        kw = body.question.lower()
        keyword_chunks = [c for c in all_chunks if kw[:20] in c.content.lower()][:5]
        if not keyword_chunks:
            keyword_chunks = all_chunks[:5]
        relevant = keyword_chunks
    else:
        q_emb = get_embedding(body.question)
        if q_emb:
            relevant = find_top_chunks(q_emb, chunks_with_emb, top_k=5)
        else:
            relevant = chunks_with_emb[:5]

    doc_titles = [d.original_filename for d in docs]
    result = answer_from_documents(body.question, relevant, doc_titles)
    return result


@router.delete("/{doc_id}")
def delete_document(
    doc_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    doc = db.query(Document).filter(Document.id == doc_id, Document.user_id == current_user.id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    # Delete file from disk
    if os.path.exists(doc.file_path):
        os.remove(doc.file_path)

    db.delete(doc)
    db.commit()
    return {"message": "Document deleted"}
