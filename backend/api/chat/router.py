import json
import uuid
from typing import AsyncIterator

from fastapi import APIRouter, Depends, status
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from backend.api.auth.dependencies import get_current_user
from backend.api.chat.schemas import (
    ChatAnswerResponse,
    ChatDetailResponse,
    ChatResponse,
    CreateChatRequest,
    MessageResponse,
    RenameChatRequest,
    SendMessageRequest,
    SourceCitation,
)
from backend.core.exceptions import ForbiddenError, NotFoundError, ValidationError
from backend.core.logging import logger
from backend.db.base import get_db
from backend.models.chat import Chat, Message
from backend.models.document import Document, DocumentStatus
from backend.models.user import User
from backend.services.llm.service import get_llm_service
from backend.services.vector.chroma import get_vector_service

router = APIRouter(prefix="/chat", tags=["Chat"])


# ── Create Chat Session ────────────────────────────────────────────────────────

@router.post("", response_model=ChatResponse, status_code=status.HTTP_201_CREATED)
async def create_chat(
    payload: CreateChatRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    doc = await _get_user_document(payload.document_id, current_user, db)
    if doc.status != DocumentStatus.READY:
        raise ValidationError("Document is not ready for chat yet")

    chat = Chat(
        user_id=current_user.id,
        document_id=doc.id,
        title=payload.title,
    )
    db.add(chat)
    await db.flush()
    return chat


# ── List Chats ─────────────────────────────────────────────────────────────────

@router.get("", response_model=list[ChatResponse])
async def list_chats(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(Chat)
        .where(Chat.user_id == current_user.id)
        .order_by(Chat.updated_at.desc())
    )
    return result.scalars().all()


# ── Get Chat with Messages ─────────────────────────────────────────────────────

@router.get("/{chat_id}", response_model=ChatDetailResponse)
async def get_chat(
    chat_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(Chat)
        .options(selectinload(Chat.messages))
        .where(Chat.id == chat_id)
    )
    chat = result.scalar_one_or_none()
    if not chat:
        raise NotFoundError("Chat not found")
    if chat.user_id != current_user.id:
        raise ForbiddenError("Access denied")
    return chat


# ── Rename Chat ────────────────────────────────────────────────────────────────

@router.patch("/{chat_id}", response_model=ChatResponse)
async def rename_chat(
    chat_id: uuid.UUID,
    payload: RenameChatRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    chat = await _get_user_chat(chat_id, current_user, db)
    chat.title = payload.title
    await db.flush()
    return chat


# ── Delete Chat ────────────────────────────────────────────────────────────────

@router.delete("/{chat_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_chat(
    chat_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    chat = await _get_user_chat(chat_id, current_user, db)
    await db.delete(chat)


# ── Send Message (non-streaming) ───────────────────────────────────────────────

@router.post("/{chat_id}/messages", response_model=ChatAnswerResponse)
async def send_message(
    chat_id: uuid.UUID,
    payload: SendMessageRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    chat = await _get_user_chat(chat_id, current_user, db)
    doc = await _get_user_document(chat.document_id, current_user, db)

    if doc.status != DocumentStatus.READY:
        raise ValidationError("Document is not ready for chat yet")

    # Save user message
    user_msg = Message(chat_id=chat.id, role="user", content=payload.message)
    db.add(user_msg)
    await db.flush()

    # RAG pipeline
    chunks = get_vector_service().similarity_search(
        document_id=str(doc.id), query=payload.message
    )
    answer = get_llm_service().answer(payload.message, chunks)
    sources = _build_sources(chunks)

    # Save assistant message
    asst_msg = Message(
        chat_id=chat.id,
        role="assistant",
        content=answer,
        sources=[s.model_dump() for s in sources],
    )
    db.add(asst_msg)

    # Auto-title chat from first question
    if chat.title == "New Chat":
        chat.title = payload.message[:80] + ("..." if len(payload.message) > 80 else "")

    await db.flush()

    return ChatAnswerResponse(
        answer=answer,
        sources=sources,
        chat_id=chat.id,
        message_id=asst_msg.id,
    )


# ── Send Message (streaming) ───────────────────────────────────────────────────

@router.post("/{chat_id}/messages/stream")
async def send_message_stream(
    chat_id: uuid.UUID,
    payload: SendMessageRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    chat = await _get_user_chat(chat_id, current_user, db)
    doc = await _get_user_document(chat.document_id, current_user, db)

    if doc.status != DocumentStatus.READY:
        raise ValidationError("Document is not ready for chat yet")

    # Save user message
    user_msg = Message(chat_id=chat.id, role="user", content=payload.message)
    db.add(user_msg)
    await db.flush()

    # Retrieve chunks
    chunks = get_vector_service().similarity_search(
        document_id=str(doc.id), query=payload.message
    )
    sources = _build_sources(chunks)

    async def event_stream() -> AsyncIterator[str]:
        full_answer = []
        # Stream sources first as metadata event
        yield f"data: {json.dumps({'type': 'sources', 'sources': [s.model_dump() for s in sources]})}\n\n"

        async for token in get_llm_service().astream(payload.message, chunks):
            full_answer.append(token)
            yield f"data: {json.dumps({'type': 'token', 'content': token})}\n\n"

        # Persist the full answer
        answer_text = "".join(full_answer)
        async with _get_db_session() as save_db:
            asst_msg = Message(
                chat_id=chat.id,
                role="assistant",
                content=answer_text,
                sources=[s.model_dump() for s in sources],
            )
            save_db.add(asst_msg)
            if chat.title == "New Chat":
                result = await save_db.execute(select(Chat).where(Chat.id == chat.id))
                c = result.scalar_one_or_none()
                if c:
                    c.title = payload.message[:80]
            await save_db.commit()

        yield f"data: {json.dumps({'type': 'done', 'message_id': str(asst_msg.id)})}\n\n"

    return StreamingResponse(event_stream(), media_type="text/event-stream")


# ── List Messages ──────────────────────────────────────────────────────────────

@router.get("/{chat_id}/messages", response_model=list[MessageResponse])
async def list_messages(
    chat_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    chat = await _get_user_chat(chat_id, current_user, db)
    result = await db.execute(
        select(Message)
        .where(Message.chat_id == chat.id)
        .order_by(Message.created_at.asc())
    )
    return result.scalars().all()


# ── Helpers ────────────────────────────────────────────────────────────────────

def _build_sources(chunks: list) -> list[SourceCitation]:
    sources = []
    for chunk in chunks:
        meta = chunk.get("metadata", {})
        sources.append(
            SourceCitation(
                page_number=meta.get("page_number", 0),
                chunk_number=meta.get("chunk_number", 0),
                filename=meta.get("filename", ""),
                content_snippet=chunk["content"][:300],
                score=round(chunk.get("score", 0.0), 4),
            )
        )
    return sources


async def _get_user_document(document_id, user: User, db: AsyncSession) -> Document:
    result = await db.execute(select(Document).where(Document.id == document_id))
    doc = result.scalar_one_or_none()
    if not doc:
        raise NotFoundError("Document not found")
    if doc.user_id != user.id:
        raise ForbiddenError("Access denied")
    return doc


async def _get_user_chat(chat_id: uuid.UUID, user: User, db: AsyncSession) -> Chat:
    result = await db.execute(select(Chat).where(Chat.id == chat_id))
    chat = result.scalar_one_or_none()
    if not chat:
        raise NotFoundError("Chat not found")
    if chat.user_id != user.id:
        raise ForbiddenError("Access denied")
    return chat


def _get_db_session():
    from backend.db.base import AsyncSessionLocal
    return AsyncSessionLocal()
