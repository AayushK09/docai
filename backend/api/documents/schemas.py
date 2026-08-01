import uuid
from datetime import datetime
from typing import Optional

from pydantic import BaseModel, Field


class DocumentResponse(BaseModel):
    id: uuid.UUID
    filename: str
    original_filename: str
    file_size: int
    pages: Optional[int]
    status: str
    error_message: Optional[str]
    chunk_count: int
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class DocumentListResponse(BaseModel):
    documents: list[DocumentResponse]
    total: int


class RenameRequest(BaseModel):
    filename: str = Field(..., min_length=1, max_length=512)


class DocumentUploadResponse(BaseModel):
    document_id: uuid.UUID
    status: str
    message: str


class PresignedUrlResponse(BaseModel):
    url: str
    expires_in: int
