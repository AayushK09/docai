# DocAI — AI Document Intelligence Portal

Upload PDF documents and chat with them using a fully local AI stack.  
**100% private** — your documents and queries never leave your machine.

---

## Tech Stack

| Layer        | Technology                                                         |
| ------------ | ------------------------------------------------------------------ |
| Frontend     | React 18, Vite, TypeScript, TailwindCSS, shadcn/ui, TanStack Query |
| Backend      | FastAPI, Python 3.11, SQLAlchemy (async), Pydantic v2              |
| LLM          | Ollama → `gemma3:4b` (local, no API key)                           |
| Embeddings   | Ollama → `nomic-embed-text` (local, 768-dim)                       |
| File Storage | Supabase Storage (private bucket, signed URLs)                     |
| App Database | Supabase PostgreSQL                                                |
| Vector Store | ChromaDB                                                           |
| Auth         | JWT (HS256), bcrypt                                                |
| Container    | Docker Compose                                                     |

---

## Project Structure

```
.
├── backend/
│   ├── api/
│   │   ├── auth/          # Register, login, refresh, profile
│   │   ├── documents/     # Upload, list, rename, delete, presigned URL
│   │   └── chat/          # Create chat, send message (SSE stream), history
│   ├── core/              # Config, security, logging, exceptions
│   ├── db/                # SQLAlchemy engine, session, Base
│   ├── models/            # User, Document, Chat, Message
│   ├── services/
│   │   ├── s3/            # Supabase Storage client
│   │   ├── embeddings/    # Ollama nomic-embed-text
│   │   ├── llm/           # Ollama gemma3:4b (sync + async stream)
│   │   └── vector/        # ChromaDB upsert + similarity search
│   ├── workers/
│   │   └── processor.py   # PDF → extract → OCR → chunk → embed → store
│   ├── main.py
│   └── requirements.txt
├── frontend/
│   └── src/
│       ├── components/    # UI components (shadcn/ui), layout, chat, docs
│       ├── hooks/         # useDocuments, useChats, useToast
│       ├── pages/         # Login, Register, Dashboard, Documents, Upload, Chat
│       ├── services/      # api.ts (axios), auth/document/chat services
│       ├── store/         # Zustand auth store (persisted)
│       └── types/         # Shared TypeScript interfaces
├── docker/
│   ├── Dockerfile.backend
│   ├── Dockerfile.frontend
│   └── nginx.conf
├── docker-compose.yml       # Dev — builds images locally
├── docker-compose.prod.yml  # Prod — pulls images from Docker Hub
├── push.bat                 # Build & push images to Docker Hub (Windows)
└── .env.example
```

---

## Prerequisites

| Tool               | Purpose              | Install                                                       |
| ------------------ | -------------------- | ------------------------------------------------------------- |
| Docker Desktop     | Run all services     | [docker.com](https://www.docker.com/products/docker-desktop/) |
| Supabase account   | Storage + Postgres   | [supabase.com](https://supabase.com) — free tier is enough    |
| Ollama (no Docker) | Local LLM (optional) | [ollama.com](https://ollama.com)                              |

---

## Supabase Setup (required — takes ~5 min)

### 1 — Create a project

1. Go to [supabase.com](https://supabase.com) → **New Project**
2. Choose a region, set a strong database password, wait ~2 min

### 2 — Get API credentials

Go to **Settings → API** and copy:

- **Project URL** → `SUPABASE_URL`
- **service_role** secret → `SUPABASE_SERVICE_ROLE_KEY`

### 3 — Get the database connection string

Go to **Settings → Database → Connection string → Transaction pooler** (port 6543).  
Replace `[YOUR-PASSWORD]` with your project password → use as `DATABASE_URL`.

### 4 — Create the Storage bucket

Run this in **SQL Editor → New query**:

```sql
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('documents', 'documents', false, 52428800, ARRAY['application/pdf'])
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Service role full access"
ON storage.objects FOR ALL TO service_role
USING (bucket_id = 'documents')
WITH CHECK (bucket_id = 'documents');
```

---

## Option A — Run via Docker Hub (easiest, no code needed)

> The maintainer has already built and pushed the images.  
> You only need Docker Desktop + a Supabase account.

### 1 — Get the files

Download or copy these two files:

- `docker-compose.prod.yml`
- `.env.example`

### 2 — Configure environment

```bash
cp .env.example .env
```

Open `.env` and fill in:

```env
DATABASE_URL=postgresql+asyncpg://postgres.[ref]:[password]@aws-0-[region].pooler.supabase.com:6543/postgres
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
JWT_SECRET=any-random-32-character-string
```

### 3 — Start everything

```bash
docker compose -f docker-compose.prod.yml up -d
```

First boot pulls Ollama models (~2.8 GB). Check progress:

```bash
docker compose -f docker-compose.prod.yml logs -f ollama-init
```

**Open the app:** http://localhost

---

## Option B — Run from source (development)

### 1 — Clone & configure

```bash
git clone <repo-url>
cd Docai
cp .env.example .env
# fill in .env as shown above
```

### 2 — Start with Docker Compose

```bash
docker compose up -d
```

This builds the images locally and starts all services.

### 3 — Or run without Docker

**Ollama**

```bash
ollama pull gemma3:4b
ollama pull nomic-embed-text
ollama serve
```

**ChromaDB**

```bash
pip install chromadb
chroma run --host localhost --port 8001 --path ./chroma-data
```

**Backend**

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate        # Windows
# source .venv/bin/activate   # macOS/Linux
pip install -r requirements.txt
uvicorn backend.main:app --reload --port 8000
```

**Frontend**

```bash
cd frontend
npm install
npm run dev   # http://localhost:5173
```

---

## Publishing Images to Docker Hub (for maintainers)

Build and push both images in one command:

```bat
docker login
push.bat aayushdoe
```

Images are pushed to:

- `aayushdoe/docai-backend:latest`
- `aayushdoe/docai-frontend:latest`

Share `docker-compose.prod.yml` + `.env.example` — that's all recipients need.

---

## First Run Checklist

- [ ] `.env` has `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, `JWT_SECRET`
- [ ] Supabase `documents` bucket created (private)
- [ ] Docker containers are running (`docker compose ps`)
- [ ] Ollama models finished downloading (`ollama-init` logs show `Models ready.`)
- [ ] Register at http://localhost/register
- [ ] Upload a PDF, wait for status → **Ready**
- [ ] Start a chat and ask a question

---

## Environment Variables

| Variable                      | Required | Default                  | Description                                 |
| ----------------------------- | -------- | ------------------------ | ------------------------------------------- |
| `DATABASE_URL`                | ✅       | —                        | Supabase Postgres asyncpg connection string |
| `SUPABASE_URL`                | ✅       | —                        | `https://<ref>.supabase.co`                 |
| `SUPABASE_SERVICE_ROLE_KEY`   | ✅       | —                        | Service role secret (server-side only)      |
| `JWT_SECRET`                  | ✅       | —                        | Random secret for signing JWTs              |
| `SUPABASE_STORAGE_BUCKET`     |          | `documents`              | Bucket name                                 |
| `SUPABASE_STORAGE_URL_EXPIRY` |          | `3600`                   | Signed URL TTL in seconds                   |
| `OLLAMA_BASE_URL`             |          | `http://localhost:11434` | Ollama server URL                           |
| `OLLAMA_LLM_MODEL`            |          | `gemma3:4b`              | Chat model                                  |
| `OLLAMA_EMBED_MODEL`          |          | `nomic-embed-text`       | Embedding model                             |
| `OLLAMA_TIMEOUT`              |          | `120`                    | Request timeout in seconds                  |
| `CHROMA_HOST`                 |          | `localhost`              | ChromaDB host                               |
| `CHROMA_PORT`                 |          | `8001`                   | ChromaDB port                               |
| `MAX_FILE_SIZE_MB`            |          | `50`                     | Max PDF upload size                         |
| `CHUNK_SIZE`                  |          | `900`                    | Tokens per chunk                            |
| `CHUNK_OVERLAP`               |          | `150`                    | Token overlap between chunks                |
| `TOP_K_CHUNKS`                |          | `5`                      | Chunks retrieved per query                  |
| `CORS_ORIGINS`                |          | `http://localhost:5173`  | Comma-separated allowed origins             |

---

## API Reference

Interactive docs: http://localhost:8000/docs

### Auth

| Method | Path                 | Description                     |
| ------ | -------------------- | ------------------------------- |
| POST   | `/api/auth/register` | Create account                  |
| POST   | `/api/auth/login`    | Returns access + refresh tokens |
| POST   | `/api/auth/refresh`  | Refresh access token            |
| GET    | `/api/auth/me`       | Current user profile            |
| PATCH  | `/api/auth/me`       | Update name / change password   |

### Documents

| Method | Path                               | Description                         |
| ------ | ---------------------------------- | ----------------------------------- |
| POST   | `/api/documents/upload`            | Upload PDF (multipart)              |
| GET    | `/api/documents`                   | List all user documents             |
| GET    | `/api/documents/{id}`              | Get single document                 |
| PATCH  | `/api/documents/{id}`              | Rename document                     |
| DELETE | `/api/documents/{id}`              | Delete document + storage + vectors |
| GET    | `/api/documents/{id}/download-url` | Get signed download URL             |
| POST   | `/api/documents/{id}/process`      | Re-trigger processing               |

### Chat

| Method | Path                             | Description                  |
| ------ | -------------------------------- | ---------------------------- |
| POST   | `/api/chat`                      | Create chat session          |
| GET    | `/api/chat`                      | List all chats               |
| GET    | `/api/chat/{id}`                 | Get chat with messages       |
| PATCH  | `/api/chat/{id}`                 | Rename chat                  |
| DELETE | `/api/chat/{id}`                 | Delete chat                  |
| POST   | `/api/chat/{id}/messages`        | Send message (blocking)      |
| POST   | `/api/chat/{id}/messages/stream` | Send message (SSE streaming) |

---

## RAG Pipeline

```
User uploads PDF
       │
       ▼
Supabase Storage  ←── original PDF stored here
       │
       ▼
Background Worker
  1. Download PDF from Supabase Storage
  2. Extract text (pdfplumber)
  3. Detect scanned PDF → OCR with Tesseract
  4. Clean & normalise text
  5. Split into chunks (900 tokens, 150 overlap)
  6. Embed each chunk → Ollama nomic-embed-text
  7. Upsert vectors → ChromaDB
  8. Update document status → READY
       │
       ▼
User asks a question
  1. Embed question → Ollama nomic-embed-text
  2. Similarity search → ChromaDB (top-5 chunks)
  3. Build prompt with retrieved context
  4. Stream response → Ollama gemma3:4b
  5. Return answer + source citations
  6. Persist message to Supabase Postgres
```

---

## Ollama Models

| Model              | Purpose                   | Size    | Pull command                   |
| ------------------ | ------------------------- | ------- | ------------------------------ |
| `gemma3:4b`        | Chat / RAG answers        | ~1.3 GB | `ollama pull gemma3:4b`        |
| `nomic-embed-text` | Text embeddings (768-dim) | ~274 MB | `ollama pull nomic-embed-text` |

Minimum hardware: 8 GB RAM (CPU inference). For GPU, uncomment the `deploy` section in `docker-compose.yml`.

---

## Security Notes

- `SUPABASE_SERVICE_ROLE_KEY` bypasses all Row Level Security — **never expose it to the browser**
- Files are stored in a **private bucket** — only accessible via time-limited signed URLs
- Each user can only see their own documents (enforced at the API layer)
- JWT access tokens expire after 60 min; refresh tokens after 7 days
- Passwords are bcrypt-hashed (cost factor 12)

---

## License

MIT
