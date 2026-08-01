"""
LLM service backed by Ollama — gemma3:4b for chat, streaming via the
Ollama Python SDK.

Make sure Ollama is running and the model is pulled:
    ollama pull gemma3:4b

The service intentionally avoids LangChain abstractions for the streaming
path so token delivery stays as low-latency as possible.
"""

from typing import Any, AsyncIterator, Dict, List

import ollama

from backend.core.config import settings
from backend.core.logging import logger


# ── Prompt templates ─────────────────────────────────────────────────────────

RAG_SYSTEM_PROMPT = """You are a precise document analysis assistant.
Your ONLY job is to answer questions using the document context provided below.

Rules you MUST follow without exception:
1. NEVER draw on your own training knowledge to answer.
2. If the answer cannot be found in the context, respond EXACTLY with:
   "I couldn't find this information in the uploaded document."
3. Cite every claim with [Page X, Chunk Y] inline.
4. Format your response in Markdown.
5. Preserve tables exactly as they appear in the source.
6. Be concise but complete — do not pad answers.

Document Context:
{context}
"""

RAG_USER_TEMPLATE = "Question: {question}"


# ── Service class ─────────────────────────────────────────────────────────────

class LLMService:
    def __init__(self) -> None:
        self._model: str = settings.OLLAMA_LLM_MODEL   # "gemma3:4b"
        self._client = ollama.Client(host=settings.OLLAMA_BASE_URL)
        self._async_client = ollama.AsyncClient(host=settings.OLLAMA_BASE_URL)
        logger.info("llm_service_init", model=self._model, host=settings.OLLAMA_BASE_URL)

    # ── helpers ───────────────────────────────────────────────────────────────

    def _build_messages(
        self, question: str, chunks: List[Dict[str, Any]]
    ) -> List[Dict[str, str]]:
        context = self._build_context_string(chunks)
        return [
            {"role": "system", "content": RAG_SYSTEM_PROMPT.format(context=context)},
            {"role": "user",   "content": RAG_USER_TEMPLATE.format(question=question)},
        ]

    @staticmethod
    def _build_context_string(chunks: List[Dict[str, Any]]) -> str:
        parts: List[str] = []
        for i, chunk in enumerate(chunks, 1):
            meta = chunk.get("metadata", {})
            page = meta.get("page_number", "?")
            chunk_num = meta.get("chunk_number", i)
            parts.append(f"[Page {page}, Chunk {chunk_num}]\n{chunk['content']}")
        return "\n\n---\n\n".join(parts)

    # ── public API ────────────────────────────────────────────────────────────

    def answer(self, question: str, chunks: List[Dict[str, Any]]) -> str:
        """Blocking call — returns the full answer string."""
        messages = self._build_messages(question, chunks)
        logger.debug("ollama_chat_sync", model=self._model)
        response = self._client.chat(
            model=self._model,
            messages=messages,
            options={"temperature": 0.1},
        )
        return response["message"]["content"]

    async def astream(
        self, question: str, chunks: List[Dict[str, Any]]
    ) -> AsyncIterator[str]:
        """Async generator that yields tokens as they arrive from Ollama."""
        messages = self._build_messages(question, chunks)
        logger.debug("ollama_chat_stream_start", model=self._model)
        async for part in await self._async_client.chat(
            model=self._model,
            messages=messages,
            stream=True,
            options={"temperature": 0.1},
        ):
            token: str = part["message"]["content"]
            if token:
                yield token


# ── singleton ─────────────────────────────────────────────────────────────────

_llm_service: LLMService | None = None


def get_llm_service() -> LLMService:
    global _llm_service
    if _llm_service is None:
        _llm_service = LLMService()
    return _llm_service
