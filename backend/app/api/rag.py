"""
RAG API Endpoints:
- Upload multiple files (PDF, DOCX, TXT, MD, CSV, JSON)
- Index, chunk, and manage documents
- Query knowledge base with semantic ranking & LLM synthesis
- System status & inspection
"""

import logging
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Query, status
from sqlalchemy.orm import Session, joinedload

from app.core.database import get_db
from app.core.config import get_settings
from app.models.models import RAGDocument, RAGChunk
from app.schemas.schemas import (
    RAGDocumentOut, RAGChunkOut, RAGQueryRequest,
    RAGQueryResponse, RAGSource, RAGStatusResponse
)
from app.services.rag_service import (
    extract_text_from_file, chunk_document_pages,
    search_chunks, generate_rag_answer
)
from app.utils.dependencies import get_current_admin

logger = logging.getLogger(__name__)
settings = get_settings()
router = APIRouter(prefix="/api/rag", tags=["rag"])


# ── 1. Upload Multiple Files ───────────────────────────────────────────────────
@router.post("/upload", response_model=List[RAGDocumentOut])
async def upload_multiple_documents(
    files: List[UploadFile] = File(...),
    db: Session = Depends(get_db),
):
    """
    Upload one or multiple files to index into the RAG knowledge base.
    Supported formats: PDF, DOCX, TXT, MD, CSV, JSON, code files.
    """
    if not files:
        raise HTTPException(status_code=400, detail="No files provided for upload.")

    indexed_docs: List[RAGDocument] = []

    for file in files:
        if not file.filename:
            continue

        try:
            content = await file.read()
            file_size = len(content)

            # Extract text pages
            pages = extract_text_from_file(file.filename, content)
            if not pages:
                # If extraction returned empty, still record as 0 chunks or skip
                logger.warning(f"No extractable text found in {file.filename}")
                continue

            # Split into semantic chunks
            chunks_data = chunk_document_pages(
                pages,
                chunk_size=settings.RAG_CHUNK_SIZE,
                chunk_overlap=settings.RAG_CHUNK_OVERLAP,
            )

            # Create document record
            ext = file.filename.split(".")[-1].lower() if "." in file.filename else "txt"
            doc = RAGDocument(
                filename=file.filename,
                file_type=ext,
                file_size=file_size,
                chunk_count=len(chunks_data),
                status="indexed",
            )
            db.add(doc)
            db.flush()  # Populates doc.id

            # Insert chunks
            for c in chunks_data:
                chunk_obj = RAGChunk(
                    document_id=doc.id,
                    chunk_index=c["chunk_index"],
                    content=c["content"],
                    page_number=c.get("page_number"),
                    char_count=c.get("char_count", len(c["content"])),
                )
                db.add(chunk_obj)

            indexed_docs.append(doc)

        except Exception as e:
            logger.error(f"Error indexing {file.filename}: {e}", exc_info=True)
            continue

    if not indexed_docs:
        raise HTTPException(
            status_code=400,
            detail="Could not extract readable text from the provided file(s). Please verify file formats (PDF, DOCX, TXT, MD, CSV)."
        )

    db.commit()
    for d in indexed_docs:
        db.refresh(d)

    return indexed_docs


# ── 2. List Indexed Documents ──────────────────────────────────────────────────
@router.get("/documents", response_model=List[RAGDocumentOut])
def list_documents(db: Session = Depends(get_db)):
    """List all indexed documents in the knowledge base."""
    docs = db.query(RAGDocument).order_by(RAGDocument.created_at.desc()).all()
    return docs


# ── 3. View Chunks for a Specific Document ─────────────────────────────────────
@router.get("/documents/{doc_id}/chunks", response_model=List[RAGChunkOut])
def get_document_chunks(doc_id: str, db: Session = Depends(get_db)):
    """Retrieve all chunks belonging to a document."""
    doc = db.query(RAGDocument).filter(RAGDocument.id == doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    chunks = db.query(RAGChunk).filter(RAGChunk.document_id == doc_id).order_by(RAGChunk.chunk_index.asc()).all()
    return chunks


# ── 4. Delete a Document ───────────────────────────────────────────────────────
@router.delete("/documents/{doc_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_document(
    doc_id: str,
    db: Session = Depends(get_db),
    _=Depends(get_current_admin),
):
    """Delete a document and its indexed chunks (Admin only)."""
    doc = db.query(RAGDocument).filter(RAGDocument.id == doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    db.delete(doc)
    db.commit()
    return None


# ── 5. Clear All Documents ─────────────────────────────────────────────────────
@router.delete("/clear", status_code=status.HTTP_204_NO_CONTENT)
def clear_all_documents(
    db: Session = Depends(get_db),
    _=Depends(get_current_admin),
):
    """Clear all documents and chunks from the knowledge base (Admin only)."""
    db.query(RAGChunk).delete()
    db.query(RAGDocument).delete()
    db.commit()
    return None


# ── 6. Query the Knowledge Base (RAG) ──────────────────────────────────────────
@router.post("/query", response_model=RAGQueryResponse)
async def query_knowledge_base(
    req: RAGQueryRequest,
    db: Session = Depends(get_db),
):
    """
    Ask a question against the uploaded documents.
    Retrieves the most relevant chunks using BM25 & semantic matching,
    then generates a synthesized response citing the sources.
    """
    clean_q = req.query.strip()
    if not clean_q:
        raise HTTPException(status_code=400, detail="Query cannot be empty.")

    # Total counts
    total_docs = db.query(RAGDocument).count()
    total_chunks = db.query(RAGChunk).count()

    # Query candidate chunks
    chunk_query = db.query(RAGChunk).options(joinedload(RAGChunk.document))
    if req.document_ids:
        chunk_query = chunk_query.filter(RAGChunk.document_id.in_(req.document_ids))

    candidate_chunks = chunk_query.all()

    # Perform hybrid retrieval ranking
    top_k = req.top_k or settings.RAG_TOP_K or 5
    ranked = search_chunks(clean_q, candidate_chunks, top_k=top_k)

    # Generate answer with sources
    answer, model_used = await generate_rag_answer(clean_q, ranked)

    # Format sources
    sources_out: List[RAGSource] = []
    for chunk, score in ranked:
        fname = chunk.document.filename if chunk.document else "Document"
        excerpt = chunk.content[:200] + "..." if len(chunk.content) > 200 else chunk.content
        sources_out.append(
            RAGSource(
                document_id=chunk.document_id,
                filename=fname,
                page_number=chunk.page_number,
                chunk_index=chunk.chunk_index,
                excerpt=excerpt,
                score=score,
            )
        )

    return RAGQueryResponse(
        query=clean_q,
        answer=answer,
        sources=sources_out,
        model_used=model_used,
        total_docs_indexed=total_docs,
        total_chunks_indexed=total_chunks,
    )


# ── 7. System Status ───────────────────────────────────────────────────────────
@router.get("/status", response_model=RAGStatusResponse)
def get_rag_status(db: Session = Depends(get_db)):
    """Check RAG engine status and active provider."""
    total_docs = db.query(RAGDocument).count()
    total_chunks = db.query(RAGChunk).count()

    active_provider = "Local Semantic RAG"
    if settings.GEMINI_API_KEY:
        active_provider = "Google Gemini 1.5 Flash (Generative AI)"
    elif settings.OPENAI_API_KEY:
        active_provider = "OpenAI GPT-4o-mini (Generative AI)"

    return RAGStatusResponse(
        status="ready",
        total_documents=total_docs,
        total_chunks=total_chunks,
        active_provider=active_provider,
        gemini_configured=bool(settings.GEMINI_API_KEY),
        openai_configured=bool(settings.OPENAI_API_KEY),
    )
