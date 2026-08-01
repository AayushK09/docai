"""
Embedding service backed by Ollama's nomic-embed-text model.

nomic-embed-text produces 768-dimensional embeddings and runs entirely
on-device — no API key, no external calls.

Make sure Ollama is running and the model is pulled:
    ollama pull nomic-embed-text
"""

from functools import lru_cache
from typing import List

import ollama

from backend.core.config import settings
from backend.core.logging import logger


class EmbeddingService:
    def __init__(self) -> None:
        self._model: str = settings.OLLAMA_EMBED_MODEL   # "nomic-embed-text"
        self._base_url: str = settings.OLLAMA_BASE_URL
        # Use a custom host if Ollama isn't on localhost
        self._client = ollama.Client(host=self._base_url)

    def _embed_single(self, text: str) -> List[float]:
        response = self._client.embeddings(model=self._model, prompt=text)
        return response["embedding"]

    def embed_texts(self, texts: List[str]) -> List[List[float]]:
        """Embed a batch of document chunks."""
        logger.debug("ollama_embed_texts", model=self._model, count=len(texts))
        embeddings: List[List[float]] = []
        for text in texts:
            embeddings.append(self._embed_single(text))
        return embeddings

    def embed_query(self, query: str) -> List[float]:
        """Embed a single user query."""
        logger.debug("ollama_embed_query", model=self._model)
        return self._embed_single(query)


@lru_cache
def get_embedding_service() -> EmbeddingService:
    return EmbeddingService()
