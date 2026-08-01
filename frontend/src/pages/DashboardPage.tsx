import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { FileText, MessageSquare, Upload, CheckCircle, Clock } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useDocuments } from "@/hooks/useDocuments";
import { useChats } from "@/hooks/useChats";
import { useAuthStore } from "@/store/auth";
import { StatusBadge } from "@/components/documents/StatusBadge";
import { formatBytes, formatDate } from "@/lib/utils";

export default function DashboardPage() {
  const { user } = useAuthStore();
  const { data: docData } = useDocuments();
  const { data: chats } = useChats();

  const docs = docData?.documents ?? [];
  const readyDocs = docs.filter((d) => d.status === "ready").length;
  const recentDocs = docs.slice(0, 5);

  const stats = [
    { label: "Total Documents", value: docs.length, icon: FileText, color: "text-blue-500" },
    { label: "Ready", value: readyDocs, icon: CheckCircle, color: "text-green-500" },
    { label: "Chats", value: chats?.length ?? 0, icon: MessageSquare, color: "text-purple-500" },
    { label: "Processing", value: docs.filter((d) => d.status === "processing" || d.status === "uploading").length, icon: Clock, color: "text-orange-500" },
  ];

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
        <h1 className="text-2xl font-bold">
          Good day, {user?.full_name?.split(" ")[0] ?? "there"} 👋
        </h1>
        <p className="text-muted-foreground mt-1">Here's an overview of your document workspace.</p>
      </motion.div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((s, i) => (
          <motion.div
            key={s.label}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05 }}
          >
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">{s.label}</p>
                    <p className="text-3xl font-bold mt-1">{s.value}</p>
                  </div>
                  <s.icon className={`h-8 w-8 ${s.color}`} />
                </div>
              </CardContent>
            </Card>
          </motion.div>
        ))}
      </div>

      {/* Quick actions */}
      <div className="flex gap-3">
        <Button asChild>
          <Link to="/upload">
            <Upload className="mr-2 h-4 w-4" />
            Upload Document
          </Link>
        </Button>
        <Button variant="outline" asChild>
          <Link to="/documents">
            <FileText className="mr-2 h-4 w-4" />
            View Library
          </Link>
        </Button>
      </div>

      {/* Recent documents */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Recent Documents</CardTitle>
        </CardHeader>
        <CardContent>
          {recentDocs.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <FileText className="mx-auto h-8 w-8 mb-2 opacity-40" />
              <p className="text-sm">No documents yet. Upload your first PDF.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {recentDocs.map((doc) => (
                <div key={doc.id} className="flex items-center justify-between rounded-lg border p-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <FileText className="h-5 w-5 text-muted-foreground shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{doc.filename}</p>
                      <p className="text-xs text-muted-foreground">
                        {formatBytes(doc.file_size)} · {formatDate(doc.created_at)}
                        {doc.pages ? ` · ${doc.pages} pages` : ""}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <StatusBadge status={doc.status} />
                    {doc.status === "ready" && (
                      <Button size="sm" variant="ghost" asChild>
                        <Link to={`/chat?documentId=${doc.id}`}>
                          <MessageSquare className="h-4 w-4" />
                        </Link>
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
