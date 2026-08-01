import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  FileText,
  MessageSquare,
  MoreVertical,
  Pencil,
  RefreshCw,
  Trash2,
  Upload,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { StatusBadge } from "@/components/documents/StatusBadge";
import { useDeleteDocument, useDocuments, useRenameDocument } from "@/hooks/useDocuments";
import { useCreateChat } from "@/hooks/useChats";
import { toast } from "@/hooks/useToast";
import { formatBytes, formatDate } from "@/lib/utils";
import type { Document } from "@/types";
import { documentService } from "@/services/document.service";

function DocumentMenu({ doc }: { doc: Document }) {
  const [open, setOpen] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [newName, setNewName] = useState(doc.filename);
  const navigate = useNavigate();

  const rename = useRenameDocument();
  const del = useDeleteDocument();
  const createChat = useCreateChat();

  const handleChat = async () => {
    try {
      const chat = await createChat.mutateAsync({ documentId: doc.id });
      navigate(`/chat/${chat.id}`);
    } catch {
      toast({ variant: "destructive", title: "Error", description: "Could not start chat" });
    }
  };

  const handleRename = async () => {
    try {
      await rename.mutateAsync({ id: doc.id, filename: newName });
      toast({ title: "Renamed", description: "Document renamed successfully" });
      setRenameOpen(false);
    } catch {
      toast({ variant: "destructive", title: "Error", description: "Rename failed" });
    }
  };

  const handleDelete = async () => {
    try {
      await del.mutateAsync(doc.id);
      toast({ title: "Deleted", description: "Document deleted" });
      setDeleteOpen(false);
    } catch {
      toast({ variant: "destructive", title: "Error", description: "Delete failed" });
    }
  };

  const handleReprocess = async () => {
    try {
      await documentService.triggerProcessing(doc.id);
      toast({ title: "Reprocessing", description: "Document queued for reprocessing" });
    } catch {
      toast({ variant: "destructive", title: "Error", description: "Failed to trigger reprocessing" });
    }
  };

  return (
    <>
      <div className="flex items-center gap-1">
        {doc.status === "ready" && (
          <Button size="sm" variant="ghost" onClick={handleChat} title="Chat with document">
            <MessageSquare className="h-4 w-4" />
          </Button>
        )}
        {doc.status === "failed" && (
          <Button size="sm" variant="ghost" onClick={handleReprocess} title="Retry processing">
            <RefreshCw className="h-4 w-4" />
          </Button>
        )}
        <div className="relative">
          <Button size="sm" variant="ghost" onClick={() => setOpen(!open)}>
            <MoreVertical className="h-4 w-4" />
          </Button>
          {open && (
            <div
              className="absolute right-0 top-10 z-50 w-40 rounded-md border bg-background shadow-lg"
              onMouseLeave={() => setOpen(false)}
            >
              <button
                className="flex w-full items-center gap-2 px-3 py-2 text-sm hover:bg-accent"
                onClick={() => { setOpen(false); setRenameOpen(true); }}
              >
                <Pencil className="h-3.5 w-3.5" /> Rename
              </button>
              <button
                className="flex w-full items-center gap-2 px-3 py-2 text-sm text-destructive hover:bg-destructive/10"
                onClick={() => { setOpen(false); setDeleteOpen(true); }}
              >
                <Trash2 className="h-3.5 w-3.5" /> Delete
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Rename dialog */}
      <Dialog open={renameOpen} onOpenChange={setRenameOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Rename Document</DialogTitle></DialogHeader>
          <Input value={newName} onChange={(e) => setNewName(e.target.value)} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRenameOpen(false)}>Cancel</Button>
            <Button onClick={handleRename} disabled={rename.isPending}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete confirm */}
      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Delete Document</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">
            This will permanently delete <strong>{doc.filename}</strong> and all its chat history. This action cannot be undone.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteOpen(false)}>Cancel</Button>
            <Button variant="destructive" onClick={handleDelete} disabled={del.isPending}>Delete</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export default function DocumentsPage() {
  const { data, isLoading } = useDocuments();
  const [search, setSearch] = useState("");

  const docs = (data?.documents ?? []).filter((d) =>
    d.filename.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Document Library</h1>
          <p className="text-muted-foreground mt-1">
            {data?.total ?? 0} document{(data?.total ?? 0) !== 1 ? "s" : ""}
          </p>
        </div>
        <Button asChild>
          <Link to="/upload">
            <Upload className="mr-2 h-4 w-4" />
            Upload
          </Link>
        </Button>
      </div>

      <Input
        placeholder="Search documents..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="max-w-sm"
      />

      {isLoading ? (
        <div className="grid gap-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-20 rounded-lg border bg-muted animate-pulse" />
          ))}
        </div>
      ) : docs.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <FileText className="h-12 w-12 text-muted-foreground/40 mb-4" />
          <h3 className="font-semibold">No documents found</h3>
          <p className="text-muted-foreground text-sm mt-1">
            {search ? "Try a different search term." : "Upload your first PDF to get started."}
          </p>
          {!search && (
            <Button className="mt-4" asChild>
              <Link to="/upload">Upload PDF</Link>
            </Button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {docs.map((doc, i) => (
            <motion.div
              key={doc.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.04 }}
            >
              <Card>
                <CardContent className="flex items-center gap-4 py-4">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 shrink-0">
                    <FileText className="h-5 w-5 text-primary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium truncate">{doc.filename}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {formatBytes(doc.file_size)}
                      {doc.pages ? ` · ${doc.pages} pages` : ""}
                      {` · ${doc.chunk_count} chunks`}
                      {` · ${formatDate(doc.created_at)}`}
                    </p>
                  </div>
                  <StatusBadge status={doc.status} />
                  <DocumentMenu doc={doc} />
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}
