"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { MessageSquare, MoreHorizontal, Trash2 } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useConversations } from "@/hooks/use-conversations";
import { cn, formatRelativeTime, truncate } from "@/lib/utils";

export function ConversationList({ onNavigate }: { onNavigate: () => void }) {
  const { conversations, loading, removeConversation } = useConversations();
  const pathname = usePathname();
  const router = useRouter();
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleDelete = async (id: string) => {
    if (!window.confirm("この会話とメッセージを削除します。よろしいですか？")) return;
    setDeletingId(id);
    try {
      await removeConversation(id);
      if (pathname === `/chat/${id}`) router.push("/chat");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="scrollbar-thin flex-1 overflow-y-auto px-2 pb-2">
      <p className="px-2.5 pb-1.5 pt-2 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
        会話
      </p>

      {loading ? (
        <div className="space-y-1 px-1">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-8 animate-pulse rounded-md bg-muted/60" />
          ))}
        </div>
      ) : conversations.length === 0 ? (
        <p className="px-2.5 py-6 text-xs leading-relaxed text-muted-foreground">
          まだ会話がありません。
          <br />
          最初のメッセージから記憶が育ちます。
        </p>
      ) : (
        <ul className="space-y-0.5">
          {conversations.map((conversation) => {
            const active = pathname === `/chat/${conversation.id}`;
            return (
              <li key={conversation.id} className="group relative">
                <Link
                  href={`/chat/${conversation.id}`}
                  onClick={onNavigate}
                  className={cn(
                    "flex items-start gap-2 rounded-md px-2.5 py-2 pr-8 text-sm transition-colors hover:bg-accent hover:text-accent-foreground",
                    active && "bg-accent text-accent-foreground",
                    deletingId === conversation.id && "opacity-50",
                  )}
                >
                  <MessageSquare className="mt-0.5 h-3.5 w-3.5 shrink-0 opacity-60" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">
                      {truncate(conversation.title || "無題の会話", 26)}
                    </span>
                    <span className="mt-0.5 block text-[11px] text-muted-foreground">
                      {formatRelativeTime(conversation.lastMessageAt)} · {conversation.messageCount}件
                    </span>
                  </span>
                </Link>

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      className="absolute right-1 top-1.5 rounded p-1 text-muted-foreground opacity-0 transition-opacity hover:bg-background/60 focus:opacity-100 group-hover:opacity-100"
                      aria-label="会話メニュー"
                    >
                      <MoreHorizontal className="h-4 w-4" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem
                      className="text-destructive focus:text-destructive"
                      onClick={() => void handleDelete(conversation.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                      削除
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
