import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { chatService } from "@/services/chat.service";

export const CHATS_KEY = ["chats"] as const;

export function useChats() {
  return useQuery({
    queryKey: CHATS_KEY,
    queryFn: () => chatService.listChats(),
  });
}

export function useChat(chatId: string) {
  return useQuery({
    queryKey: [...CHATS_KEY, chatId],
    queryFn: () => chatService.getChat(chatId),
    enabled: !!chatId,
  });
}

export function useCreateChat() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      documentId,
      title,
    }: {
      documentId: string;
      title?: string;
    }) => chatService.createChat(documentId, title),
    onSuccess: () => qc.invalidateQueries({ queryKey: CHATS_KEY }),
  });
}

export function useDeleteChat() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (chatId: string) => chatService.deleteChat(chatId),
    onSuccess: () => qc.invalidateQueries({ queryKey: CHATS_KEY }),
  });
}

export function useRenameChat() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ chatId, title }: { chatId: string; title: string }) =>
      chatService.renameChat(chatId, title),
    onSuccess: () => qc.invalidateQueries({ queryKey: CHATS_KEY }),
  });
}
