import type { Metadata } from "next";

import { MemoriesView } from "@/components/memory/memories-view";

export const metadata: Metadata = { title: "記憶" };

export default function MemoriesPage() {
  return <MemoriesView />;
}
