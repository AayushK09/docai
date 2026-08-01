// ── Auth ──────────────────────────────────────────────────────────────────────

export interface User {
  id: string;
  email: string;
  full_name: string | null;
  is_active: boolean;
  created_at: string;
}

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
}

// ── Documents ─────────────────────────────────────────────────────────────────

export type DocumentStatus = "pending" | "uploading" | "processing" | "ready" | "failed";

export interface Document {
  id: string;
  filename: string;
  original_filename: string;
  file_size: number;
  pages: number | null;
  status: DocumentStatus;
  error_message: string | null;
  chunk_count: number;
  created_at: string;
  updated_at: string;
}

export interface DocumentListResponse {
  documents: Document[];
  total: number;
}

export interface DocumentUploadResponse {
  document_id: string;
  status: string;
  message: string;
}

// ── Chat ──────────────────────────────────────────────────────────────────────

export interface SourceCitation {
  page_number: number;
  chunk_number: number;
  filename: string;
  content_snippet: string;
  score: number;
}

export interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources: SourceCitation[] | null;
  created_at: string;
}

export interface Chat {
  id: string;
  document_id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface ChatDetail extends Chat {
  messages: Message[];
}

export interface ChatAnswerResponse {
  answer: string;
  sources: SourceCitation[];
  chat_id: string;
  message_id: string;
}

// ── Stream Events ─────────────────────────────────────────────────────────────

export type StreamEvent =
  | { type: "sources"; sources: SourceCitation[] }
  | { type: "token"; content: string }
  | { type: "done"; message_id: string };
