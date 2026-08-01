from contextlib import asynccontextmanager

import uvicorn
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware

from backend.api.auth.router import router as auth_router
from backend.api.chat.router import router as chat_router
from backend.api.documents.router import router as documents_router
from backend.core.config import settings
from backend.core.logging import logger, setup_logging
from backend.db.base import create_tables


@asynccontextmanager
async def lifespan(app: FastAPI):
    setup_logging()
    logger.info("startup_begin", env=settings.APP_ENV)
    await create_tables()
    logger.info("database_tables_ready")
    yield
    logger.info("shutdown")


app = FastAPI(
    title="AI Document Intelligence Portal",
    description="RAG-powered document chat API",
    version="1.0.0",
    docs_url="/docs" if settings.APP_DEBUG else None,
    redoc_url="/redoc" if settings.APP_DEBUG else None,
    lifespan=lifespan,
)

# ── Middleware ─────────────────────────────────────────────────────────────────

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.add_middleware(GZipMiddleware, minimum_size=1000)


# ── Routes ─────────────────────────────────────────────────────────────────────

app.include_router(auth_router, prefix="/api")
app.include_router(documents_router, prefix="/api")
app.include_router(chat_router, prefix="/api")


@app.get("/health", tags=["Health"])
async def health():
    return {"status": "ok", "env": settings.APP_ENV}


if __name__ == "__main__":
    uvicorn.run(
        "backend.main:app",
        host=settings.APP_HOST,
        port=settings.APP_PORT,
        reload=settings.APP_DEBUG,
    )
