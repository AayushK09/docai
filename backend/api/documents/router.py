import uuid

from fastapi import APIRouter, BackgroundTasks, Depends, File, UploadFile, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.api.auth.dependencies import get_current_user
from backend.api.documents.schemas import (
    DocumentListResponse,
    DocumentResponse,
    DocumentUploadResponse,
    PresignedUrlResponse,
    RenameRequest,
)
from backend.core.config import settings
from backend.core.exceptions import ForbiddenError, NotFoundError, ValidationError
from backend.core.logging import logger
from backend.db.base import get_db
from backend.models.document import Document, DocumentStatus
from backend.models.user import User
from backend.services.s3.client import s3_service
from backend.workers.processor import process_document

router = APIRouter(prefix="/documents", tags=["Documents"])

ALLOWED_MIME = {"application/pdf"}


# ── Upload ─────────────────────────────────────────────────────────────────────

@router.post("/upload", response_model=DocumentUploadResponse, status_code=status.HTTP_201_CREATED)
async def upload_document(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # Validate MIME type
    if file.content_type not in ALLOWED_MIME:
        raise ValidationError("Only PDF files are accepted")

    # Read file to check size
    contents = await file.read()
    if len(contents) > settings.max_file_size_bytes:
        raise ValidationError(
            f"File exceeds maximum size of {settings.MAX_FILE_SIZE_MB} MB"
        )

    # Upload to S3
    import io
    s3_key = s3_service.upload_file(
        io.BytesIO(contents),
        user_id=str(current_user.id),
        filename=file.filename,
        content_type=file.content_type,
    )

    # Save metadata to DB
    doc = Document(
        user_id=current_user.id,
        filename=file.filename,
        original_filename=file.filename,
        s3_key=s3_key,
        file_size=len(contents),
        status=DocumentStatus.UPLOADING,
    )
    db.add(doc)
    await db.flush()

    doc_id = str(doc.id)

    # Kick off background processing
    background_tasks.add_task(
        _run_processing,
        document_id=doc_id,
    )

    logger.info("document_upload_complete", document_id=doc_id, user_id=str(current_user.id))

    return DocumentUploadResponse(
        document_id=doc.id,
        status=DocumentStatus.UPLOADING,
        message="Document uploaded. Processing will begin shortly.",
    )


async def _run_processing(document_id: str):
    """Helper that opens its own DB session for background processing."""
    from backend.db.base import AsyncSessionLocal

    async with AsyncSessionLocal() as db:
        await process_document(document_id, db)


# ── Process (manual trigger) ──────────────────────────────────────────────────

@router.post("/{document_id}/process", response_model=DocumentResponse)
async def trigger_processing(
    document_id: uuid.UUID,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    doc = await _get_user_document(document_id, current_user, db)
    if doc.status == DocumentStatus.PROCESSING:
        raise ValidationError("Document is already being processed")

    doc.status = DocumentStatus.PENDING
    await db.flush()

    background_tasks.add_task(_run_processing, document_id=str(document_id))
    return doc


# ── List ──────────────────────────────────────────────────────────────────────

@router.get("", response_model=DocumentListResponse)
async def list_documents(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(Document)
        .where(Document.user_id == current_user.id)
        .order_by(Document.created_at.desc())
    )
    docs = result.scalars().all()
    return DocumentListResponse(documents=list(docs), total=len(docs))


# ── Get single ────────────────────────────────────────────────────────────────

@router.get("/{document_id}", response_model=DocumentResponse)
async def get_document(
    document_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return await _get_user_document(document_id, current_user, db)


# ── Rename ────────────────────────────────────────────────────────────────────

@router.patch("/{document_id}", response_model=DocumentResponse)
async def rename_document(
    document_id: uuid.UUID,
    payload: RenameRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    doc = await _get_user_document(document_id, current_user, db)
    doc.filename = payload.filename
    await db.flush()
    return doc


# ── Delete ────────────────────────────────────────────────────────────────────

@router.delete("/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_document(
    document_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    doc = await _get_user_document(document_id, current_user, db)

    # Remove from S3
    try:
        s3_service.delete_file(doc.s3_key)
    except Exception as e:
        logger.warning("s3_delete_warning", document_id=str(document_id), error=str(e))

    # Remove from ChromaDB
    try:
        from backend.services.vector.chroma import get_vector_service
        get_vector_service().delete_document(str(document_id))
    except Exception as e:
        logger.warning("vector_delete_warning", document_id=str(document_id), error=str(e))

    await db.delete(doc)


# ── Presigned URL ─────────────────────────────────────────────────────────────

@router.get("/{document_id}/download-url", response_model=PresignedUrlResponse)
async def get_download_url(
    document_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    doc = await _get_user_document(document_id, current_user, db)
    url = s3_service.generate_presigned_url(doc.s3_key)
    return PresignedUrlResponse(url=url, expires_in=settings.S3_PRESIGNED_URL_EXPIRY)


# ── Helper ────────────────────────────────────────────────────────────────────

async def _get_user_document(
    document_id: uuid.UUID,
    user: User,
    db: AsyncSession,
) -> Document:
    result = await db.execute(select(Document).where(Document.id == document_id))
    doc = result.scalar_one_or_none()
    if not doc:
        raise NotFoundError("Document not found")
    if doc.user_id != user.id:
        raise ForbiddenError("Access denied")
    return doc
