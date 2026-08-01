import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams, Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  FileText,
  Loader2,
  MessageSquare,
  Plus,
  Send,
  Trash2,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { MessageBubble } from "@/components/chat/MessageBubble";
import { StatusBadge } from "@/components/documents/StatusBadge";
import { useChats, useDeleteChat, useCreateChat } from "@/hooks/useChats";
import { useDocuments } from "@/hooks/useDocuments";
import { chatService } from "@/services/chat.service";
import { toast } from "@/hooks/useToast";
import { cn, formatDate } from "@/lib/utils";
import type { Message, SourceCitation } from "@/types";

export default function ChatPage() {
  const { chatId } = useParams<{ chatId?: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamContent, setStreamContent] = useState("");
  const [streamSources, setStreamSources] = useState<SourceCitation[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | undefined>(chatId);
  const bottomRef = useRef<HTMLDivElement>(null);
  const stopStreamRef = useRef<(() => void) | null>(null);

  const { data: chats, refetch: refetchChats } = useChats();
  const { data: docData } = useDocuments();
  const createChat = useCreateChat();
  const deleteChat = useDeleteChat();

  const docs = docData?.documents ?? [];
  const readyDocs = docs.filter((d) => d.status === "ready");
  const activeChat = chats?.find((c) => c.id === activeChatId);
  const activeDocument = activeChat
    ? docs.find((d) => d.id === activeChat.document_id)
    : null;

  // Load messages when chatId changes
  useEffect(() => {
    if (activeChatId) {
      chatService.getChat(activeChatId).then((detail) => {
        setMessages(detail.messages);
      });
    } else {
      setMessages([]);
    }
  }, [activeChatId]);

  // Auto-create chat if documentId is in URL
  useEffect(() => {
    const docId = searchParams.get("documentId");
    if (docId && !chatId) {
      createChat.mutateAsync({ documentId: docId }).then((chat) => {
        setActiveChatId(chat.id);
        navigate(`/chat/${chat.id}`, { replace: true });
      });
    }
  }, [searchParams]);

  // Scroll to bottom on new messages
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streamContent]);

  const sendMessage = useCallback(async () => {
    if (!input.trim() || !activeChatId || isStreaming) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      role: "user",
      content: input.trim(),
      sources: null,
      created_at: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setIsStreaming(true);
    setStreamContent("");
    setStreamSources([]);

    let fullContent = "";
    let sources: SourceCitation[] = [];

    const stop = chatService.streamMessage(
      activeChatId,
      userMessage.content,
      (event) => {
        if (event.type === "sources") {
          sources = event.sources;
          setStreamSources(event.sources);
        } else if (event.type === "token") {
          fullContent += event.content;
          setStreamContent(fullContent);
        } else if (event.type === "done") {
          const assistantMsg: Message = {
            id: event.message_id,
            role: "assistant",
            content: fullContent,
            sources: sources,
            created_at: new Date().toISOString(),
          };
          setMessages((prev) => [...prev, assistantMsg]);
          setIsStreaming(false);
          setStreamContent("");
          refetchChats();
        }
      },
      (err) => {
        toast({ variant: "destructive", title: "Error", description: err.message });
        setIsStreaming(false);
      }
    );
    stopStreamRef.current = stop;
  }, [input, activeChatId, isStreaming]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const handleNewChat = async (documentId: string) => {
    try {
      const chat = await createChat.mutateAsync({ documentId });
      setActiveChatId(chat.id);
      setMessages([]);
      navigate(`/chat/${chat.id}`);
    } catch {
      toast({ variant: "destructive", title: "Error", description: "Could not create chat" });
    }
  };

  const handleDeleteChat = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    await deleteChat.mutateAsync(id);
    if (activeChatId === id) {
      setActiveChatId(undefined);
      setMessages([]);
      navigate("/chat");
    }
  };

  return (
    <div className="flex h-full">
      {/* Left sidebar — chat history */}
      <aside className="w-64 border-r flex flex-col bg-card">
        <div className="flex items-center justify-between p-4 border-b">
          <h2 className="font-semibold text-sm">Chats</h2>
        </div>

        {/* Start new chat */}
        <div className="p-3 border-b">
          <p className="text-xs text-muted-foreground mb-2 px-1">New chat with</p>
          {readyDocs.length === 0 ? (
            <p className="text-xs text-muted-foreground px-1">No ready documents yet.</p>
          ) : (
            <div className="space-y-1 max-h-40 overflow-y-auto">
              {readyDocs.map((doc) => (
                <button
                  key={doc.id}
                  className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs hover:bg-accent transition-colors text-left"
                  onClick={() => handleNewChat(doc.id)}
                >
                  <FileText className="h-3.5 w-3.5 shrink-0 text-primary" />
                  <span className="truncate">{doc.filename}</span>
                  <Plus className="h-3 w-3 shrink-0 ml-auto text-muted-foreground" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Chat list */}
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {(chats ?? []).map((chat) => (
            <button
              key={chat.id}
              onClick={() => {
                setActiveChatId(chat.id);
                navigate(`/chat/${chat.id}`);
              }}
              className={cn(
                "flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm text-left transition-colors group",
                activeChatId === chat.id
                  ? "bg-primary text-primary-foreground"
                  : "hover:bg-accent text-muted-foreground"
              )}
            >
              <MessageSquare className="h-4 w-4 shrink-0" />
              <span className="flex-1 truncate text-xs">{chat.title}</span>
              <button
                className="opacity-0 group-hover:opacity-100 transition-opacity"
                onClick={(e) => handleDeleteChat(chat.id, e)}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </button>
          ))}
        </div>
      </aside>

      {/* Main chat area */}
      <div className="flex flex-1 flex-col">
        {/* Header */}
        <div className="flex items-center gap-3 border-b px-6 py-3 bg-card">
          {activeDocument ? (
            <>
              <FileText className="h-5 w-5 text-primary" />
              <div>
                <p className="font-semibold text-sm">{activeDocument.filename}</p>
                <p className="text-xs text-muted-foreground">
                  {activeDocument.pages ? `${activeDocument.pages} pages · ` : ""}
                  {activeDocument.chunk_count} chunks
                </p>
              </div>
              <StatusBadge status={activeDocument.status} />
            </>
          ) : (
            <p className="text-muted-foreground text-sm">Select a chat or start a new one</p>
          )}
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {!activeChatId ? (
            <div className="flex flex-col items-center justify-center h-full text-center gap-4">
              <MessageSquare className="h-16 w-16 text-muted-foreground/30" />
              <div>
                <h3 className="font-semibold text-lg">Start a conversation</h3>
                <p className="text-muted-foreground text-sm mt-1 max-w-xs">
                  Select a ready document from the sidebar to begin chatting with it.
                </p>
              </div>
              {readyDocs.length === 0 && (
                <Button variant="outline" asChild>
                  <Link to="/upload">Upload a document first</Link>
                </Button>
              )}
            </div>
          ) : (
            <>
              {messages.length === 0 && !isStreaming && (
                <div className="flex flex-col items-center justify-center h-full text-center gap-2 py-10">
                  <MessageSquare className="h-10 w-10 text-muted-foreground/30" />
                  <p className="text-sm text-muted-foreground">
                    Ask anything about <strong>{activeDocument?.filename}</strong>
                  </p>
                </div>
              )}
              {messages.map((msg) => (
                <MessageBubble key={msg.id} message={msg} />
              ))}
              {isStreaming && (
                <MessageBubble
                  message={{
                    id: "__streaming__",
                    role: "assistant",
                    content: "",
                    sources: streamSources,
                    created_at: new Date().toISOString(),
                  }}
                  isStreaming
                  streamContent={streamContent}
                />
              )}
              <div ref={bottomRef} />
            </>
          )}
        </div>

        {/* Input */}
        {activeChatId && (
          <div className="border-t bg-card px-6 py-4">
            <div className="flex items-end gap-3 max-w-3xl mx-auto">
              <div className="flex-1 relative">
                <Input
                  placeholder="Ask a question about the document..."
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  disabled={isStreaming}
                  className="pr-12 py-3 h-auto resize-none text-sm"
                />
              </div>
              <Button
                onClick={sendMessage}
                disabled={!input.trim() || isStreaming}
                size="icon"
                className="h-10 w-10 shrink-0"
              >
                {isStreaming ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
              </Button>
            </div>
            <p className="text-center text-xs text-muted-foreground mt-2">
              Answers are grounded in the uploaded document only.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
