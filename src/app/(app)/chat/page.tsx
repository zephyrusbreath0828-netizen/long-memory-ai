import type { Metadata } from "next";

import { ChatWorkspace } from "@/components/chat/chat-workspace";

export const metadata: Metadata = { title: "新しい会話" };

export default function ChatIndexPage() {
  return <ChatWorkspace />;
}
