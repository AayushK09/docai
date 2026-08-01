import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Check, ChevronDown, ChevronUp, Copy, FileText } from "lucide-react";
import { motion } from "framer-motion";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Message, SourceCitation } from "@/types";

interface Props {
  message: Message;
  isStreaming?: boolean;
  streamContent?: string;
}

function SourcesPanel({ sources }: { sources: SourceCitation[] }) {
  const [open, setOpen] = useState(false);
  if (!sources.length) return null;

  return (
    <div className="mt-3 border rounded-lg overflow-hidden text-sm">
      <button
        className="flex w-full items-center gap-2 px-3 py-2 text-xs font-medium text-muted-foreground hover:bg-muted/50 transition-colors"
        onClick={() => setOpen(!open)}
      >
        <FileText className="h-3.5 w-3.5" />
        {sources.length} source{sources.length !== 1 ? "s" : ""}
        {open ? <ChevronUp className="ml-auto h-3.5 w-3.5" /> : <ChevronDown className="ml-auto h-3.5 w-3.5" />}
      </button>
      {open && (
        <div className="divide-y border-t">
          {sources.map((s, i) => (
            <div key={i} className="px-3 py-2 text-xs">
              <div className="flex items-center gap-2 font-medium text-foreground">
                <span className="text-primary">Page {s.page_number}</span>
                <span className="text-muted-foreground">·</span>
                <span className="text-muted-foreground truncate">{s.filename}</span>
                <span className="ml-auto text-muted-foreground">
                  {Math.round(s.score * 100)}% match
                </span>
              </div>
              <p className="mt-1 text-muted-foreground line-clamp-3 leading-relaxed">
                {s.content_snippet}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function MessageBubble({ message, isStreaming, streamContent }: Props) {
  const [copied, setCopied] = useState(false);
  const isUser = message.role === "user";
  const content = isStreaming ? (streamContent ?? "") : message.content;

  const copyToClipboard = () => {
    navigator.clipboard.writeText(content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className={cn("flex gap-3", isUser ? "justify-end" : "justify-start")}
    >
      {/* Avatar */}
      {!isUser && (
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground mt-1">
          AI
        </div>
      )}

      <div className={cn("max-w-[80%] space-y-1", isUser && "items-end flex flex-col")}>
        {/* Bubble */}
        <div
          className={cn(
            "rounded-2xl px-4 py-3 text-sm",
            isUser
              ? "bg-primary text-primary-foreground rounded-tr-sm"
              : "bg-muted rounded-tl-sm"
          )}
        >
          {isUser ? (
            <p className="whitespace-pre-wrap leading-relaxed">{content}</p>
          ) : (
            <div className="prose-chat">
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                components={{
                  code({ className, children, ...props }) {
                    const match = /language-(\w+)/.exec(className || "");
                    return match ? (
                      <pre className="bg-background/50 rounded p-3 overflow-x-auto">
                        <code className={className} {...props}>
                          {children}
                        </code>
                      </pre>
                    ) : (
                      <code className="bg-background/50 px-1 py-0.5 rounded text-xs" {...props}>
                        {children}
                      </code>
                    );
                  },
                }}
              >
                {content}
              </ReactMarkdown>
              {isStreaming && (
                <span className="inline-block h-4 w-0.5 bg-foreground animate-pulse ml-0.5" />
              )}
            </div>
          )}
        </div>

        {/* Sources */}
        {!isUser && !isStreaming && message.sources && message.sources.length > 0 && (
          <SourcesPanel sources={message.sources as SourceCitation[]} />
        )}

        {/* Copy button */}
        {!isUser && !isStreaming && (
          <Button
            variant="ghost"
            size="sm"
            className="h-6 px-2 text-xs text-muted-foreground"
            onClick={copyToClipboard}
          >
            {copied ? <Check className="h-3 w-3 mr-1" /> : <Copy className="h-3 w-3 mr-1" />}
            {copied ? "Copied" : "Copy"}
          </Button>
        )}
      </div>

      {/* User avatar */}
      {isUser && (
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-bold mt-1">
          You
        </div>
      )}
    </motion.div>
  );
}
