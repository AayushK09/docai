# DocPortal — AI Document Intelligence Portal

> Upload PDF documents and chat with them using a fully local AI stack.  
> **100% private** — your documents and queries never leave your machine.

---

## Tech Stack

| Layer        | Technology                                                         |
| ------------ | ------------------------------------------------------------------ |
| Frontend     | React 18, Vite, TypeScript, TailwindCSS, shadcn/ui, TanStack Query |
| Backend      | FastAPI, Python 3.11, SQLAlchemy (async), Pydantic v2              |
| LLM          | **Ollama → gemma3:4b** (local, no API key)                         |
| Embeddings   | **Ollama → nomic-embed-text** (local, 768-dim)                     |
| File Storage | **Supabase Storage** (private bucket, signed URLs)                 |
| App Database | **Supabase PostgreSQL** (or local Postgres)                        |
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
│       ├── pages/         # Login, Register, Dashboard, Documents, Upload, Chat, Settings, Profile
│       ├── services/      # api.ts (axios), auth/document/chat services
│       ├── store/         # Zustand auth store (persisted)
│       └── types/         # Shared TypeScript interfaces
├── docker/
│   ├── Dockerfile.backend
│   ├── Dockerfile.frontend
│   └── nginx.conf
├── docker-compose.yml
├── .env.example
└── README.md
```

---

## Prerequisites

| Tool             | Purpose                                  | Install                                                       |
| ---------------- | ---------------------------------------- | ------------------------------------------------------------- |
| Docker Desktop   | Run all services                         | [docker.com](https://www.docker.com/products/docker-desktop/) |
| Ollama           | Local LLM server (alternative to Docker) | [ollama.com](https://ollama.com)                              |
| Node.js ≥ 20     | Frontend dev server                      | [nodejs.org](https://nodejs.org)                              |
| Python 3.11      | Backend dev server                       | [python.org](https://python.org)                              |
| Supabase account | Storage + Postgres                       | [supabase.com](https://supabase.com) — free tier is enough    |

---

## Supabase Setup

### 1 — Create a Supabase project

1. Go to [supabase.com](https://supabase.com) → **New Project**
2. Choose a region close to you and set a strong database password
3. Wait for provisioning (~2 min)

### 2 — Get your API credentials

1. Go to **Settings → API** in your project dashboard
2. Copy:
   - **Project URL** → `SUPABASE_URL`
   - **service_role** secret → `SUPABASE_SERVICE_ROLE_KEY` _(keep this server-side only)_

### 3 — Get the database connection string

1. Go to **Settings → Database → Connection string**
2. Select **Transaction pooler** (port 6543) for best compatibility
3. Replace `[YOUR-PASSWORD]` with your project password
4. Use this as `DATABASE_URL` (prefix with `postgresql+asyncpg://`)

### 4 — Create the Storage bucket

ddvI9qGhJODNNDzb
You can do this via the Supabase dashboard **or** via SQL.

#### Option A — Dashboard

1. Go to **Storage** in the left sidebar
2. Click **New bucket**
3. Name: `documents`
4. Toggle **Public bucket** → **OFF** (must be private)
5. Click **Create bucket**
6. Go to **Policies** tab on the bucket and add a policy:
   - **Allowed operations**: SELECT, INSERT, DELETE
   - **Policy definition**: `(auth.role() = 'service_role')`  
     _(The backend uses the service_role key, so this grants it full access)_

#### Option B — SQL Editor

Run this in **SQL Editor → New query**:

```sql
-- Create private bucket
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'documents',
  'documents',
  false,
  52428800,           -- 50 MB
  ARRAY['application/pdf']
)
ON CONFLICT (id) DO NOTHING;

-- Allow service_role to upload, download and delete
CREATE POLICY "Service role full access"
ON storage.objects
FOR ALL
TO service_role
USING (bucket_id = 'documents')
WITH CHECK (bucket_id = 'documents');
```

### 5 — Configure CORS for signed URLs (optional)

If your frontend is on a custom domain, add it to **Settings → API → CORS allowed origins**.

---

## Local Setup

### 1 — Clone & configure environment

```bash
git clone <your-repo-url>
cd "New folder"

# Copy example env and fill in your values
cp .env.example .env
```

Open `.env` and set at minimum:

```env
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
DATABASE_URL=postgresql+asyncpg://postgres.[ref]:[pass]@aws-0-[region].pooler.supabase.com:6543/postgres
```

Everything else has sensible defaults for local development.

---

### 2 — Run with Docker Compose (recommended)

```bash
docker compose up -d
```

This starts:

- `postgres` — local Postgres on port 5432 (optional if using Supabase Postgres)
- `chromadb` — vector store on port 8001
- `ollama` — LLM server on port 11434
- `ollama-init` — pulls `gemma3:4b` and `nomic-embed-text` automatically
- `backend` — FastAPI on port 8000
- `frontend` — Nginx serving the React app on port 80

First boot takes a few minutes while the Ollama models download (~3 GB total).

**Check model download progress:**

```bash
docker compose logs -f ollama-init
```

**Open the app:** http://localhost

---

### 3 — Run without Docker (development mode)

#### Start Ollama

```bash
# macOS / Linux — install from ollama.com, then:
ollama pull gemma3:4b
ollama pull nomic-embed-text
ollama serve          # runs on http://localhost:11434

# Windows — download the installer from ollama.com
```

#### Start ChromaDB

```bash
pip install chromadb
chroma run --host localhost --port 8001 --path ./chroma-data
```

#### Start the backend

```bash
cd backend
python -m venv .venv
# Windows:
.venv\Scripts\activate
# macOS/Linux:
source .venv/bin/activate

pip install -r requirements.txt
uvicorn backend.main:app --reload --port 8000
```

The backend auto-creates all database tables on first run.

#### Start the frontend

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173
```

---

## First Run Checklist

- [ ] `.env` has `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`
- [ ] `.env` has `DATABASE_URL` pointing to Supabase Postgres
- [ ] Supabase `documents` bucket created (private)
- [ ] Ollama is running with `gemma3:4b` and `nomic-embed-text` pulled
- [ ] ChromaDB is running
- [ ] Backend starts cleanly (`uvicorn` logs show `database_tables_ready`)
- [ ] Register an account at http://localhost:5173/register
- [ ] Upload a PDF, wait for status to turn **Ready**
- [ ] Start a chat and ask a question

---

## API Reference

All endpoints are prefixed `/api`. Interactive docs available at `http://localhost:8000/docs` in development.

### Auth

| Method | Path                 | Description                     |
| ------ | -------------------- | ------------------------------- |
| POST   | `/api/auth/register` | Create account                  |
| POST   | `/api/auth/login`    | Returns access + refresh tokens |
| POST   | `/api/auth/refresh`  | Refresh access token            |
| GET    | `/api/auth/me`       | Current user profile            |
| PATCH  | `/api/auth/me`       | Update name / change password   |

### Documents

| Method | Path                               | Description                    |
| ------ | ---------------------------------- | ------------------------------ |
| POST   | `/api/documents/upload`            | Upload PDF (multipart)         |
| GET    | `/api/documents`                   | List all user documents        |
| GET    | `/api/documents/{id}`              | Get single document            |
| PATCH  | `/api/documents/{id}`              | Rename document                |
| DELETE | `/api/documents/{id}`              | Delete document + S3 + vectors |
| GET    | `/api/documents/{id}/download-url` | Get signed download URL        |
| POST   | `/api/documents/{id}/process`      | Re-trigger processing          |

### Chat

| Method | Path                             | Description                  |
| ------ | -------------------------------- | ---------------------------- |
| POST   | `/api/chat`                      | Create chat session          |
| GET    | `/api/chat`                      | List all chats               |
| GET    | `/api/chat/{id}`                 | Get chat with messages       |
| PATCH  | `/api/chat/{id}`                 | Rename chat                  |
| DELETE | `/api/chat/{id}`                 | Delete chat                  |
| GET    | `/api/chat/{id}/messages`        | List messages                |
| POST   | `/api/chat/{id}/messages`        | Send message (blocking)      |
| POST   | `/api/chat/{id}/messages/stream` | Send message (SSE streaming) |

---

## RAG Pipeline

```
User uploads PDF
       │
       ▼
Supabase Storage  ←──── original PDF stored here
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
| `gemma3:4b`        | Chat / RAG answers        | ~2.5 GB | `ollama pull gemma3:4b`        |
| `nomic-embed-text` | Text embeddings (768-dim) | ~274 MB | `ollama pull nomic-embed-text` |

**Minimum hardware:** 8 GB RAM (CPU inference). For better speed, use a machine with a dedicated GPU and uncomment the `deploy` section in `docker-compose.yml`.

To swap models, just change `OLLAMA_LLM_MODEL` and/or `OLLAMA_EMBED_MODEL` in `.env` and restart the backend. If you change the embedding model you must reprocess all documents (vectors are model-specific).

---

## Environment Variables

| Variable                      | Required | Default                  | Description                                 |
| ----------------------------- | -------- | ------------------------ | ------------------------------------------- |
| `DATABASE_URL`                | ✅       | —                        | Supabase Postgres asyncpg connection string |
| `SUPABASE_URL`                | ✅       | —                        | `https://<ref>.supabase.co`                 |
| `SUPABASE_SERVICE_ROLE_KEY`   | ✅       | —                        | Service role secret (server-side only)      |
| `SUPABASE_STORAGE_BUCKET`     |          | `documents`              | Bucket name                                 |
| `SUPABASE_STORAGE_URL_EXPIRY` |          | `3600`                   | Signed URL TTL in seconds                   |
| `JWT_SECRET`                  | ✅       | —                        | Random secret for signing JWTs              |
| `OLLAMA_BASE_URL`             |          | `http://localhost:11434` | Ollama server URL                           |
| `OLLAMA_LLM_MODEL`            |          | `gemma3:4b`              | Chat model                                  |
| `OLLAMA_EMBED_MODEL`          |          | `nomic-embed-text`       | Embedding model                             |
| `OLLAMA_TIMEOUT`              |          | `120`                    | Request timeout in seconds                  |
| `CHROMA_HOST`                 |          | `localhost`              | ChromaDB host                               |
| `CHROMA_PORT`                 |          | `8001`                   | ChromaDB port                               |
| `MAX_FILE_SIZE_MB`            |          | `50`                     | Max PDF upload size                         |
| `CHUNK_SIZE`                  |          | `900`                    | Approximate tokens per chunk                |
| `CHUNK_OVERLAP`               |          | `150`                    | Token overlap between chunks                |
| `TOP_K_CHUNKS`                |          | `5`                      | Chunks retrieved per query                  |
| `CORS_ORIGINS`                |          | `http://localhost:5173`  | Comma-separated allowed origins             |

---

## Development Notes

### Backend hot-reload

```bash
uvicorn backend.main:app --reload
```

### Frontend hot-reload

```bash
cd frontend && npm run dev
```

The Vite dev server proxies `/api/*` to `http://localhost:8000` automatically.

### Database migrations

Tables are created automatically on startup via SQLAlchemy `create_all`. For schema changes in production, use Alembic:

```bash
alembic revision --autogenerate -m "description"
alembic upgrade head
```

### Re-processing a document

If you change the embedding model, re-trigger processing from the Documents page (click the refresh icon on a document), or via the API:

```bash
curl -X POST http://localhost:8000/api/documents/{id}/process \
  -H "Authorization: Bearer <token>"
```

---

## Security Notes

- `SUPABASE_SERVICE_ROLE_KEY` bypasses all Row Level Security — **never expose it to the browser**
- Files are stored in a **private Supabase bucket** — only accessible via time-limited signed URLs
- Each user can only see their own documents (enforced at the API layer)
- JWT tokens expire after 60 minutes; refresh tokens after 7 days
- Passwords are bcrypt-hashed with a cost factor of 12

---

## License

MIT
