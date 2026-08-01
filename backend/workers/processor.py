"""
Document processing pipeline:
  S3 → text extraction → chunking → embedding → ChromaDB
"""
import io
import re
import uuid
from typing import Any, Dict, List, Tuple

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.core.logging import logger
from backend.models.document import Document, DocumentStatus
from backend.services.s3.client import s3_service
from backend.services.vector.chroma import get_vector_service


# ── Text Extraction ──────────────────────────────────────────────────────────

def _extract_text_pdfplumber(pdf_bytes: bytes) -> Tuple[List[str], int]:
    """Returns (pages_text_list, page_count). Falls back to PyPDF2."""
    import pdfplumber

    pages: List[str] = []
    with pdfplumber.open(io.BytesIO(pdf_bytes)) as pdf:
        for page in pdf.pages:
            text = page.extract_text() or ""
            pages.append(text)
    return pages, len(pages)


def _is_scanned(pages_text: List[str]) -> bool:
    total = sum(len(p) for p in pages_text)
    return total < 100  # very little extractable text → likely scanned


def _ocr_page(image_bytes: bytes) -> str:
    try:
        import pytesseract
        from PIL import Image

        img = Image.open(io.BytesIO(image_bytes))
        return pytesseract.image_to_string(img)
    except Exception as e:
        logger.warning("ocr_failed", error=str(e))
        return ""


def extract_text(pdf_bytes: bytes) -> Tuple[List[str], int]:
    pages_text, page_count = _extract_text_pdfplumber(pdf_bytes)
    if _is_scanned(pages_text):
        logger.info("pdf_appears_scanned_attempting_ocr")
        try:
            import pdfplumber

            ocr_pages = []
            with pdfplumber.open(io.BytesIO(pdf_bytes)) as pdf:
                for page in pdf.pages:
                    img = page.to_image(resolution=200).original
                    buf = io.BytesIO()
                    img.save(buf, format="PNG")
                    ocr_pages.append(_ocr_page(buf.getvalue()))
            if any(len(p) > 50 for p in ocr_pages):
                return ocr_pages, page_count
        except Exception as e:
            logger.warning("ocr_pipeline_failed", error=str(e))
    return pages_text, page_count


# ── Text Cleaning ────────────────────────────────────────────────────────────

def clean_text(text: str) -> str:
    text = re.sub(r"\n{3,}", "\n\n", text)
    text = re.sub(r" {2,}", " ", text)
    text = text.strip()
    return text


# ── Chunking ─────────────────────────────────────────────────────────────────

def chunk_pages(
    pages: List[str],
    chunk_size: int = 900,
    overlap: int = 150,
    document_id: str = "",
    filename: str = "",
) -> List[Dict[str, Any]]:
    """
    Splits pages into overlapping token-approximate chunks.
    Returns list of dicts with 'text', 'metadata', 'id'.
    """
    chunks: List[Dict[str, Any]] = []
    chunk_index = 0

    for page_num, page_text in enumerate(pages, 1):
        page_text = clean_text(page_text)
        if not page_text:
            continue

        # Simple word-based splitting as approximation for tokens
        words = page_text.split()
        start = 0
        while start < len(words):
            end = min(start + chunk_size, len(words))
            chunk_words = words[start:end]
            chunk_text = " ".join(chunk_words)

            chunk_id = f"{document_id}_p{page_num}_c{chunk_index}"
            chunks.append(
                {
                    "id": chunk_id,
                    "text": chunk_text,
                    "metadata": {
                        "document_id": document_id,
                        "page_number": page_num,
                        "chunk_number": chunk_index,
                        "filename": filename,
                    },
                }
            )
            chunk_index += 1
            if end == len(words):
                break
            start += chunk_size - overlap

    return chunks


# ── Main Pipeline ─────────────────────────────────────────────────────────────

async def process_document(document_id: str, db: AsyncSession) -> None:
    """Full pipeline: S3 → extract → chunk → embed → ChromaDB → update DB."""
    result = await db.execute(select(Document).where(Document.id == document_id))
    doc = result.scalar_one_or_none()
    if not doc:
        logger.error("document_not_found", document_id=document_id)
        return

    async def _set_status(status: str, error_message: str | None = None):
        doc.status = status
        if error_message:
            doc.error_message = error_message
        await db.commit()

    try:
        await _set_status(DocumentStatus.PROCESSING)

        # 1. Download from S3
        logger.info("processing_download_start", document_id=document_id)
        pdf_bytes = s3_service.download_file(doc.s3_key)

        # 2. Extract text
        logger.info("processing_extract_start", document_id=document_id)
        pages_text, page_count = extract_text(pdf_bytes)
        doc.pages = page_count

        # 3. Chunk
        logger.info("processing_chunk_start", document_id=document_id)
        chunks = chunk_pages(
            pages_text,
            document_id=str(doc.id),
            filename=doc.original_filename,
        )

        if not chunks:
            raise ValueError("No text could be extracted from the document")

        # 4. Embed + store in ChromaDB
        logger.info("processing_embed_start", document_id=document_id, chunks=len(chunks))
        vector_svc = get_vector_service()
        vector_svc.upsert_chunks(
            document_id=str(doc.id),
            chunks=[c["text"] for c in chunks],
            metadatas=[c["metadata"] for c in chunks],
            ids=[c["id"] for c in chunks],
        )

        doc.chunk_count = len(chunks)
        await _set_status(DocumentStatus.READY)
        logger.info("processing_complete", document_id=document_id, chunks=len(chunks))

    except Exception as e:
        logger.error("processing_failed", document_id=document_id, error=str(e))
        await _set_status(DocumentStatus.FAILED, error_message=str(e))
