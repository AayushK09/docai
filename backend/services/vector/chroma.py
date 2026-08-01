from typing import Any, Dict, List, Optional

import chromadb
from chromadb.config import Settings as ChromaSettings

from backend.core.config import settings
from backend.core.logging import logger
from backend.services.embeddings.service import get_embedding_service


class VectorService:
    def __init__(self):
        self._client = chromadb.HttpClient(
            host=settings.CHROMA_HOST,
            port=settings.CHROMA_PORT,
            settings=ChromaSettings(
                anonymized_telemetry=False,
                chroma_server_api_default_path="/api/v1",
            ),
        )
        self._prefix = settings.CHROMA_COLLECTION_PREFIX
        self._embedding_svc = get_embedding_service()

    def _collection_name(self, document_id: str) -> str:
        return f"{self._prefix}_{document_id}"

    def _get_or_create_collection(self, document_id: str):
        name = self._collection_name(document_id)
        return self._client.get_or_create_collection(
            name=name,
            metadata={"hnsw:space": "cosine"},
        )

    def upsert_chunks(
        self,
        document_id: str,
        chunks: List[str],
        metadatas: List[Dict[str, Any]],
        ids: List[str],
    ) -> None:
        collection = self._get_or_create_collection(document_id)
        embeddings = self._embedding_svc.embed_texts(chunks)
        collection.upsert(
            documents=chunks,
            embeddings=embeddings,
            metadatas=metadatas,
            ids=ids,
        )
        logger.info("vector_upsert_success", document_id=document_id, chunks=len(chunks))

    def similarity_search(
        self,
        document_id: str,
        query: str,
        k: int | None = None,
    ) -> List[Dict[str, Any]]:
        k = k or settings.TOP_K_CHUNKS
        collection = self._get_or_create_collection(document_id)
        query_embedding = self._embedding_svc.embed_query(query)
        results = collection.query(
            query_embeddings=[query_embedding],
            n_results=k,
            include=["documents", "metadatas", "distances"],
        )
        chunks = []
        if results and results["documents"]:
            for doc, meta, dist in zip(
                results["documents"][0],
                results["metadatas"][0],
                results["distances"][0],
            ):
                chunks.append(
                    {
                        "content": doc,
                        "metadata": meta,
                        "score": 1 - dist,  # cosine similarity
                    }
                )
        return chunks

    def delete_document(self, document_id: str) -> None:
        name = self._collection_name(document_id)
        try:
            self._client.delete_collection(name)
            logger.info("vector_delete_success", document_id=document_id)
        except Exception as e:
            logger.warning("vector_delete_failed", document_id=document_id, error=str(e))

    def document_exists(self, document_id: str) -> bool:
        name = self._collection_name(document_id)
        try:
            self._client.get_collection(name)
            return True
        except Exception:
            return False


_vector_service: Optional[VectorService] = None


def get_vector_service() -> VectorService:
    global _vector_service
    if _vector_service is None:
        _vector_service = VectorService()
    return _vector_service
