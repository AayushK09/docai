"""
Supabase Storage service — drop-in replacement for the old AWS S3 client.

Supabase Storage exposes an S3-compatible API, but we use the official
supabase-py SDK so we get proper error handling and signed-URL support
without needing AWS credentials.

Bucket setup (do this once in the Supabase dashboard or via SQL):
    - Bucket name  : value of SUPABASE_STORAGE_BUCKET  (default: "documents")
    - Public        : NO  (private bucket — access via signed URLs only)
    - Allowed MIME  : application/pdf
    - Max file size : set to MAX_FILE_SIZE_MB in project settings
"""

import uuid
from io import BytesIO
from typing import BinaryIO

from supabase import Client, create_client

from backend.core.config import settings
from backend.core.logging import logger


def _get_client() -> Client:
    """Create a Supabase client using the service-role key (server-side only)."""
    return create_client(settings.SUPABASE_URL, settings.SUPABASE_SERVICE_ROLE_KEY)


class StorageService:
    """Wraps Supabase Storage with the same interface the rest of the app uses."""

    def __init__(self) -> None:
        self._client: Client = _get_client()
        self._bucket: str = settings.SUPABASE_STORAGE_BUCKET

    # ── internal ──────────────────────────────────────────────────────────────

    def _storage(self):
        return self._client.storage.from_(self._bucket)

    @staticmethod
    def _make_path(user_id: str, filename: str) -> str:
        ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else "pdf"
        return f"{user_id}/{uuid.uuid4()}.{ext}"

    # ── public API (mirrors the old S3Service) ────────────────────────────────

    def upload_file(
        self,
        file_obj: BinaryIO,
        user_id: str,
        filename: str,
        content_type: str = "application/pdf",
    ) -> str:
        """Upload bytes to Supabase Storage and return the storage path (key)."""
        path = self._make_path(user_id, filename)
        data = file_obj.read() if hasattr(file_obj, "read") else file_obj
        try:
            self._storage().upload(
                path=path,
                file=data,
                file_options={"content-type": content_type, "upsert": "false"},
            )
            logger.info("supabase_upload_success", path=path)
            return path
        except Exception as exc:
            logger.error("supabase_upload_failed", error=str(exc))
            raise

    def download_file(self, path: str) -> bytes:
        """Download a file from Supabase Storage and return raw bytes."""
        try:
            data: bytes = self._storage().download(path)
            return data
        except Exception as exc:
            logger.error("supabase_download_failed", path=path, error=str(exc))
            raise

    def delete_file(self, path: str) -> None:
        """Delete a file from Supabase Storage."""
        try:
            self._storage().remove([path])
            logger.info("supabase_delete_success", path=path)
        except Exception as exc:
            logger.error("supabase_delete_failed", path=path, error=str(exc))
            raise

    def generate_presigned_url(self, path: str, expiry: int | None = None) -> str:
        """Create a time-limited signed URL for downloading a private file."""
        expiry = expiry or settings.SUPABASE_STORAGE_URL_EXPIRY
        try:
            response = self._storage().create_signed_url(path, expiry)
            # supabase-py returns {"signedURL": "..."} or {"signed_url": "..."}
            url = response.get("signedURL") or response.get("signed_url") or response["data"]["signedUrl"]
            return url
        except Exception as exc:
            logger.error("supabase_presign_failed", path=path, error=str(exc))
            raise

    def file_exists(self, path: str) -> bool:
        """Return True if the path exists in the bucket."""
        try:
            # list() with a search prefix; if the exact file is found it exists
            folder = "/".join(path.split("/")[:-1])
            name = path.split("/")[-1]
            files = self._storage().list(folder)
            return any(f.get("name") == name for f in (files or []))
        except Exception:
            return False


# ── module-level singleton (same name the rest of the code imports) ────────────
s3_service = StorageService()
