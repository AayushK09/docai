import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { FileText, Database, Cpu, Globe, HardDrive } from "lucide-react";

const SETTINGS = [
  {
    section: "AI — LLM",
    icon: Cpu,
    items: [
      {
        label: "Chat Model",
        value: "gemma3:4b",
        hint: "Set OLLAMA_LLM_MODEL in .env — runs locally via Ollama",
      },
      {
        label: "Ollama Host",
        value: "http://localhost:11434",
        hint: "Set OLLAMA_BASE_URL in .env",
      },
      {
        label: "Request Timeout",
        value: "120 s",
        hint: "Set OLLAMA_TIMEOUT in .env",
      },
    ],
  },
  {
    section: "AI — Embeddings",
    icon: Cpu,
    items: [
      {
        label: "Embedding Model",
        value: "nomic-embed-text",
        hint: "Set OLLAMA_EMBED_MODEL in .env — 768-dimensional, runs locally",
      },
      {
        label: "Embedding Provider",
        value: "Ollama (local)",
        hint: "No API key required",
      },
    ],
  },
  {
    section: "File Storage",
    icon: HardDrive,
    items: [
      {
        label: "Provider",
        value: "Supabase Storage",
        hint: "Set SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY in .env",
      },
      {
        label: "Bucket",
        value: "documents",
        hint: "Set SUPABASE_STORAGE_BUCKET in .env — must be created as private",
      },
      {
        label: "Download URLs",
        value: "Signed (1 h)",
        hint: "Set SUPABASE_STORAGE_URL_EXPIRY in .env (seconds)",
      },
    ],
  },
  {
    section: "Document Processing",
    icon: FileText,
    items: [
      { label: "Max File Size", value: "50 MB", hint: "Set MAX_FILE_SIZE_MB in .env" },
      { label: "Chunk Size", value: "900 tokens", hint: "Set CHUNK_SIZE in .env" },
      { label: "Chunk Overlap", value: "150 tokens", hint: "Set CHUNK_OVERLAP in .env" },
      { label: "Top-K Retrieval", value: "5 chunks", hint: "Set TOP_K_CHUNKS in .env" },
    ],
  },
  {
    section: "Databases",
    icon: Database,
    items: [
      {
        label: "App Database",
        value: "PostgreSQL (Supabase)",
        hint: "Set DATABASE_URL in .env — use Supabase connection string",
      },
      {
        label: "Vector Database",
        value: "ChromaDB",
        hint: "Set CHROMA_HOST / CHROMA_PORT in .env",
      },
    ],
  },
  {
    section: "Security",
    icon: Globe,
    items: [
      {
        label: "Authentication",
        value: "JWT (HS256)",
        hint: "Set JWT_SECRET in .env — use a long random string in production",
      },
      {
        label: "Storage Access",
        value: "Supabase Signed URLs",
        hint: "Files are in a private bucket — never publicly accessible",
      },
      {
        label: "Service Role Key",
        value: "Server-side only",
        hint: "SUPABASE_SERVICE_ROLE_KEY is never sent to the browser",
      },
    ],
  },
];

export default function SettingsPage() {
  return (
    <div className="p-6 space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold">Settings</h1>
        <p className="text-muted-foreground mt-1">
          All settings are configured via environment variables. Copy{" "}
          <code className="text-xs bg-muted px-1.5 py-0.5 rounded">.env.example</code>{" "}
          to{" "}
          <code className="text-xs bg-muted px-1.5 py-0.5 rounded">.env</code>{" "}
          and fill in your values.
        </p>
      </div>

      {SETTINGS.map(({ section, icon: Icon, items }) => (
        <Card key={section}>
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <Icon className="h-4 w-4 text-primary" />
              <CardTitle className="text-base">{section}</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <div className="divide-y">
              {items.map((item) => (
                <div key={item.label} className="flex items-start justify-between gap-4 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{item.label}</p>
                    {item.hint && (
                      <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                        {item.hint}
                      </p>
                    )}
                  </div>
                  <Badge variant="secondary" className="text-xs font-mono shrink-0">
                    {item.value}
                  </Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
