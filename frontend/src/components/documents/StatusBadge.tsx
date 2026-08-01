import { Badge } from "@/components/ui/badge";
import type { DocumentStatus } from "@/types";

const config: Record<DocumentStatus, { label: string; variant: "default" | "secondary" | "destructive" | "outline" | "success" | "warning" | "processing" }> = {
  pending: { label: "Pending", variant: "secondary" },
  uploading: { label: "Uploading", variant: "processing" },
  processing: { label: "Processing", variant: "processing" },
  ready: { label: "Ready", variant: "success" },
  failed: { label: "Failed", variant: "destructive" },
};

export function StatusBadge({ status }: { status: DocumentStatus }) {
  const { label, variant } = config[status] ?? { label: status, variant: "outline" };
  return <Badge variant={variant}>{label}</Badge>;
}
