import { apiClient } from "./api";
import type {
  Document,
  DocumentListResponse,
  DocumentUploadResponse,
} from "@/types";

export const documentService = {
  upload: async (
    file: File,
    onProgress?: (pct: number) => void
  ): Promise<DocumentUploadResponse> => {
    const form = new FormData();
    form.append("file", file);
    const { data } = await apiClient.post<DocumentUploadResponse>(
      "/documents/upload",
      form,
      {
        headers: { "Content-Type": "multipart/form-data" },
        onUploadProgress: (e) => {
          if (onProgress && e.total) {
            onProgress(Math.round((e.loaded / e.total) * 100));
          }
        },
      }
    );
    return data;
  },

  list: async (): Promise<DocumentListResponse> => {
    const { data } = await apiClient.get<DocumentListResponse>("/documents");
    return data;
  },

  get: async (id: string): Promise<Document> => {
    const { data } = await apiClient.get<Document>(`/documents/${id}`);
    return data;
  },

  rename: async (id: string, filename: string): Promise<Document> => {
    const { data } = await apiClient.patch<Document>(`/documents/${id}`, {
      filename,
    });
    return data;
  },

  delete: async (id: string): Promise<void> => {
    await apiClient.delete(`/documents/${id}`);
  },

  getDownloadUrl: async (id: string): Promise<{ url: string; expires_in: number }> => {
    const { data } = await apiClient.get(`/documents/${id}/download-url`);
    return data;
  },

  triggerProcessing: async (id: string): Promise<Document> => {
    const { data } = await apiClient.post<Document>(`/documents/${id}/process`);
    return data;
  },
};
