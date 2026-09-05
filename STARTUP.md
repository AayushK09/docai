# DocAI — Collaborator Startup Guide

> You only need **Docker Desktop** + a **Supabase account**. No code, no Node, no Python.

---

## What You Need

- [ ] Docker Desktop → [docker.com](https://www.docker.com/products/docker-desktop/)
- [ ] Supabase account → [supabase.com](https://supabase.com) (free tier)
- [ ] `docker-compose.prod.yml` ← shared by maintainer
- [ ] `.env.example` ← shared by maintainer

---

## Step 1 — Install Docker Desktop

1. Download and install from [docker.com](https://www.docker.com/products/docker-desktop/)
2. Launch it and wait until the bottom-left shows **"Engine running"**

---

## Step 2 — Create a Supabase Project (~5 min)

1. Go to [supabase.com](https://supabase.com) → sign up → **New Project**
2. Pick a region, set a strong database password, wait ~2 min

### Get your credentials

Go to **Settings → API** and copy:
- **Project URL** → this is your `SUPABASE_URL`
- **service_role** secret → this is your `SUPABASE_SERVICE_ROLE_KEY`

Go to **Settings → Database → Connection string → Transaction pooler** (port 6543):
- Copy the URI and replace `[YOUR-PASSWORD]` with your actual password → this is your `DATABASE_URL`

---

## Step 3 — Create the Storage Bucket

In Supabase → **SQL Editor → New query**, paste and run:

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

## Step 4 — Configure Environment

Rename `.env.example` to `.env` and fill in your values:

```env
DATABASE_URL=postgresql+asyncpg://postgres.[ref]:[password]@aws-0-[region].pooler.supabase.com:6543/postgres
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
JWT_SECRET=any-random-32-character-string
```

> Leave all other values as-is.

---

## Step 5 — Start the App

Open a terminal in the folder containing both files and run:

```bash
docker compose -f docker-compose.prod.yml up -d
```

First boot downloads Ollama models (~1.6 GB). Watch progress:

```bash
docker compose -f docker-compose.prod.yml logs -f ollama-init
```

Wait until you see `Models ready.` — then open **http://localhost** ✅

---

## Step 6 — Register & Use

1. Go to **http://localhost/register** → create your account
2. Upload a PDF → wait for status to show **Ready**
3. Open a chat and ask questions about your document

---

## Daily Usage

| Action        | Command                                               |
| ------------- | ----------------------------------------------------- |
| Start app     | `docker compose -f docker-compose.prod.yml up -d`     |
| Stop app      | `docker compose -f docker-compose.prod.yml down`      |
| View logs     | `docker compose -f docker-compose.prod.yml logs -f`   |
| Pull updates  | `docker compose -f docker-compose.prod.yml pull`      |

> After pulling updates, run `up -d` again to restart with the new images.

---

## Troubleshooting

**App not loading at http://localhost**
```bash
docker compose -f docker-compose.prod.yml ps
```
All services should show `running`. If any are `exited`, check logs:
```bash
docker compose -f docker-compose.prod.yml logs backend
```

**Models still downloading**
```bash
docker compose -f docker-compose.prod.yml logs -f ollama-init
```
Wait for `Models ready.` before using the app.

**PDF stuck on "Processing"**
- Check backend logs: `docker compose -f docker-compose.prod.yml logs backend`
- Make sure your Supabase `documents` bucket was created (Step 3)

---

## Services & Ports

| Service  | URL                        | Description          |
| -------- | -------------------------- | -------------------- |
| App      | http://localhost           | Main UI              |
| API docs | http://localhost:8000/docs | FastAPI Swagger UI   |
| Ollama   | http://localhost:11434     | Local LLM server     |
| ChromaDB | http://localhost:8001      | Vector store         |
