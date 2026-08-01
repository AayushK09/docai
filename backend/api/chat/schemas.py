import uuid
from datetime import datetime
from typing import Any, List, Optional

from pydantic import BaseModel, Field


class SourceCitation(BaseModel):
    page_number: int
    chunk_number: int
    filename: str
    content_snippet: str
    score: float


class MessageResponse(BaseModel):
    id: uuid.UUID
    role: str
    content: str
    sources: Optional[List[Any]]
    created_at: datetime

    model_config = {"from_attributes": True}


class ChatResponse(BaseModel):
    id: uuid.UUID
    document_id: uuid.UUID
    title: str
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class ChatDetailResponse(ChatResponse):
    messages: List[MessageResponse]


class CreateChatRequest(BaseModel):
    document_id: uuid.UUID
    title: str = "New Chat"


class SendMessageRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=8000)


class ChatAnswerResponse(BaseModel):
    answer: str
    sources: List[SourceCitation]
    chat_id: uuid.UUID
    message_id: uuid.UUID


class RenameChatRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=512)
