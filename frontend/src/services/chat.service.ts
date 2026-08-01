import { apiClient } from "./api";
import { useAuthStore } from "@/store/auth";
import type { Chat, ChatAnswerResponse, ChatDetail, Message, StreamEvent } from "@/types";

export const chatService = {
  createChat: async (documentId: string, title?: string): Promise<Chat> => {
    const { data } = await apiClient.post<Chat>("/chat", {
      document_id: documentId,
      title: title ?? "New Chat",
    });
    return data;
  },

  listChats: async (): Promise<Chat[]> => {
    const { data } = await apiClient.get<Chat[]>("/chat");
    return data;
  },

  getChat: async (chatId: string): Promise<ChatDetail> => {
    const { data } = await apiClient.get<ChatDetail>(`/chat/${chatId}`);
    return data;
  },

  renameChat: async (chatId: string, title: string): Promise<Chat> => {
    const { data } = await apiClient.patch<Chat>(`/chat/${chatId}`, { title });
    return data;
  },

  deleteChat: async (chatId: string): Promise<void> => {
    await apiClient.delete(`/chat/${chatId}`);
  },

  listMessages: async (chatId: string): Promise<Message[]> => {
    const { data } = await apiClient.get<Message[]>(`/chat/${chatId}/messages`);
    return data;
  },

  sendMessage: async (
    chatId: string,
    message: string
  ): Promise<ChatAnswerResponse> => {
    const { data } = await apiClient.post<ChatAnswerResponse>(
      `/chat/${chatId}/messages`,
      { message }
    );
    return data;
  },

  /** Server-Sent Events streaming version */
  streamMessage: (
    chatId: string,
    message: string,
    onEvent: (event: StreamEvent) => void,
    onError?: (err: Error) => void
  ): (() => void) => {
    const token = useAuthStore.getState().accessToken;
    const url = `/api/chat/${chatId}/messages/stream`;

    // We POST via fetch + ReadableStream because EventSource only supports GET
    const controller = new AbortController();

    (async () => {
      try {
        const response = await fetch(url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ message }),
          signal: controller.signal,
        });

        if (!response.ok || !response.body) {
          throw new Error(`HTTP ${response.status}`);
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";
          for (const line of lines) {
            if (line.startsWith("data: ")) {
              try {
                const event: StreamEvent = JSON.parse(line.slice(6));
                onEvent(event);
              } catch {
                // ignore malformed lines
              }
            }
          }
        }
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          onError?.(err as Error);
        }
      }
    })();

    return () => controller.abort();
  },
};
