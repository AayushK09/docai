import { useCallback, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useDropzone, FileRejection } from "react-dropzone";
import { motion, AnimatePresence } from "framer-motion";
import { CheckCircle, FileText, Loader2, Upload, X, XCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Card, CardContent } from "@/components/ui/card";
import { useUploadDocument } from "@/hooks/useDocuments";
import { toast } from "@/hooks/useToast";
import { formatBytes, cn } from "@/lib/utils";

const MAX_SIZE_MB = 50;
const MAX_SIZE = MAX_SIZE_MB * 1024 * 1024;

interface UploadFile {
  file: File;
  id: string;
  status: "queued" | "uploading" | "done" | "error";
  progress: number;
  error?: string;
  documentId?: string;
}

export default function UploadPage() {
  const navigate = useNavigate();
  const [files, setFiles] = useState<UploadFile[]>([]);
  const uploadMutation = useUploadDocument();

  const onDrop = useCallback(
    (accepted: File[], rejected: FileRejection[]) => {
      const newFiles: UploadFile[] = accepted.map((f) => ({
        file: f,
        id: Math.random().toString(36).slice(2),
        status: "queued",
        progress: 0,
      }));
      setFiles((prev) => [...prev, ...newFiles]);

      rejected.forEach(({ file, errors }) => {
        toast({
          variant: "destructive",
          title: `Rejected: ${file.name}`,
          description: errors[0]?.message ?? "Invalid file",
        });
      });
    },
    []
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { "application/pdf": [".pdf"] },
    maxSize: MAX_SIZE,
    multiple: true,
  });

  const removeFile = (id: string) => {
    setFiles((prev) => prev.filter((f) => f.id !== id));
  };

  const uploadAll = async () => {
    const queued = files.filter((f) => f.status === "queued");
    for (const item of queued) {
      setFiles((prev) =>
        prev.map((f) => (f.id === item.id ? { ...f, status: "uploading" } : f))
      );
      try {
        const result = await uploadMutation.mutateAsync({
          file: item.file,
          onProgress: (pct) => {
            setFiles((prev) =>
              prev.map((f) => (f.id === item.id ? { ...f, progress: pct } : f))
            );
          },
        });
        setFiles((prev) =>
          prev.map((f) =>
            f.id === item.id
              ? { ...f, status: "done", progress: 100, documentId: result.document_id }
              : f
          )
        );
      } catch (err: unknown) {
        const msg =
          (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ??
          "Upload failed";
        setFiles((prev) =>
          prev.map((f) =>
            f.id === item.id ? { ...f, status: "error", error: msg } : f
          )
        );
      }
    }
    toast({ title: "Uploads complete", description: "Documents are being processed." });
  };

  const hasQueued = files.some((f) => f.status === "queued");
  const allDone = files.length > 0 && files.every((f) => f.status === "done");

  return (
    <div className="p-6 max-w-2xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Upload Documents</h1>
        <p className="text-muted-foreground mt-1">
          Upload PDF files to process and chat with them using AI.
        </p>
      </div>

      {/* Drop zone */}
      <div
        {...getRootProps()}
        className={cn(
          "flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-12 cursor-pointer transition-colors",
          isDragActive
            ? "border-primary bg-primary/5"
            : "border-muted-foreground/25 hover:border-primary/50 hover:bg-accent/50"
        )}
      >
        <input {...getInputProps()} />
        <motion.div
          animate={{ scale: isDragActive ? 1.1 : 1 }}
          className="flex flex-col items-center gap-3 text-center"
        >
          <Upload
            className={cn(
              "h-12 w-12 transition-colors",
              isDragActive ? "text-primary" : "text-muted-foreground"
            )}
          />
          <div>
            <p className="font-semibold">
              {isDragActive ? "Drop files here" : "Drag & drop PDFs here"}
            </p>
            <p className="text-sm text-muted-foreground mt-1">
              or click to browse · PDF only · max {MAX_SIZE_MB} MB per file
            </p>
          </div>
        </motion.div>
      </div>

      {/* File list */}
      <AnimatePresence>
        {files.map((item) => (
          <motion.div
            key={item.id}
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
          >
            <Card>
              <CardContent className="py-3 px-4">
                <div className="flex items-center gap-3">
                  {item.status === "done" ? (
                    <CheckCircle className="h-5 w-5 text-green-500 shrink-0" />
                  ) : item.status === "error" ? (
                    <XCircle className="h-5 w-5 text-destructive shrink-0" />
                  ) : item.status === "uploading" ? (
                    <Loader2 className="h-5 w-5 animate-spin text-primary shrink-0" />
                  ) : (
                    <FileText className="h-5 w-5 text-muted-foreground shrink-0" />
                  )}

                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{item.file.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatBytes(item.file.size)}
                      {item.error && (
                        <span className="text-destructive"> · {item.error}</span>
                      )}
                    </p>
                    {item.status === "uploading" && (
                      <Progress value={item.progress} className="h-1.5 mt-1.5" />
                    )}
                  </div>

                  {(item.status === "queued" || item.status === "error") && (
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 shrink-0"
                      onClick={() => removeFile(item.id)}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          </motion.div>
        ))}
      </AnimatePresence>

      {/* Actions */}
      {files.length > 0 && (
        <div className="flex gap-3">
          {hasQueued && (
            <Button onClick={uploadAll} disabled={uploadMutation.isPending}>
              {uploadMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Upload {files.filter((f) => f.status === "queued").length} file
              {files.filter((f) => f.status === "queued").length !== 1 ? "s" : ""}
            </Button>
          )}
          {allDone && (
            <Button onClick={() => navigate("/documents")}>
              View Documents
            </Button>
          )}
          <Button
            variant="outline"
            onClick={() => setFiles([])}
            disabled={uploadMutation.isPending}
          >
            Clear
          </Button>
        </div>
      )}
    </div>
  );
}
