"use client";

import { useEffect, useMemo, useState } from "react";
import {
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  limit,
  onSnapshot,
  orderBy,
  query,
  updateDoc,
  where,
} from "firebase/firestore";

import { useAuth } from "@/hooks/use-auth";
import { getDb } from "@/lib/firebase/client";
import type { LongTermMemory, MemoryCategory } from "@/lib/types";

export function useMemories(max = 300) {
  const { user } = useAuth();
  const [memories, setMemories] = useState<LongTermMemory[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setMemories([]);
      setLoading(false);
      return;
    }
    const db = getDb();
    const q = query(
      collection(db, "longTermMemories"),
      where("userId", "==", user.uid),
      orderBy("createdAt", "desc"),
      limit(max),
    );
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        setMemories(
          snapshot.docs.map((d) => ({ id: d.id, ...d.data() }) as unknown as LongTermMemory),
        );
        setLoading(false);
      },
      (e) => {
        console.error("[memories] snapshot error", e);
        setLoading(false);
      },
    );
    return () => unsubscribe();
  }, [user, max]);

  return { memories, loading };
}

export interface Counts {
  memories: number;
  activeMemories: number;
  events: number;
  summaries: number;
}

export function useMemoryCounts() {
  const { user } = useAuth();
  const [counts, setCounts] = useState<Counts>({
    memories: 0,
    activeMemories: 0,
    events: 0,
    summaries: 0,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    const db = getDb();

    (async () => {
      try {
        const [memories, active, events, summaries] = await Promise.all([
          getCountFromServer(
            query(collection(db, "longTermMemories"), where("userId", "==", user.uid)),
          ),
          getCountFromServer(
            query(
              collection(db, "longTermMemories"),
              where("userId", "==", user.uid),
              where("active", "==", true),
            ),
          ),
          getCountFromServer(query(collection(db, "events"), where("userId", "==", user.uid))),
          getCountFromServer(
            query(collection(db, "sessionSummaries"), where("userId", "==", user.uid)),
          ),
        ]);
        if (!cancelled) {
          setCounts({
            memories: memories.data().count,
            activeMemories: active.data().count,
            events: events.data().count,
            summaries: summaries.data().count,
          });
        }
      } catch (e) {
        console.warn("[memories] count query failed", e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user]);

  return { counts, loading };
}

export function useRecentMemories(count = 5) {
  const { user } = useAuth();
  const [memories, setMemories] = useState<LongTermMemory[]>([]);

  useEffect(() => {
    if (!user) return;
    const db = getDb();
    const q = query(
      collection(db, "longTermMemories"),
      where("userId", "==", user.uid),
      where("active", "==", true),
      orderBy("importance", "desc"),
      limit(count),
    );
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setMemories(
        snapshot.docs.map((d) => ({ id: d.id, ...d.data() }) as unknown as LongTermMemory),
      );
    });
    return () => unsubscribe();
  }, [user, count]);

  return memories;
}

/* -------------------------------------------------------------------------- */
/*  更新系                                                                     */
/* -------------------------------------------------------------------------- */

export async function updateMemory(
  memoryId: string,
  patch: {
    fact?: string;
    category?: MemoryCategory;
    importance?: number;
    active?: boolean;
  },
): Promise<void> {
  const db = getDb();
  await updateDoc(doc(db, "longTermMemories", memoryId), patch);
}

export async function setMemoryActive(memoryId: string, active: boolean): Promise<void> {
  const db = getDb();
  await updateDoc(doc(db, "longTermMemories", memoryId), { active });
}

export async function deleteMemory(memoryId: string): Promise<void> {
  const db = getDb();
  await deleteDoc(doc(db, "longTermMemories", memoryId));
}

export function filterMemories(
  memories: LongTermMemory[],
  params: { query: string; category: MemoryCategory | "all"; onlyActive: boolean },
): LongTermMemory[] {
  const q = params.query.trim().toLowerCase();
  return memories.filter((m) => {
    if (params.onlyActive && !m.active) return false;
    if (params.category !== "all" && m.category !== params.category) return false;
    if (!q) return true;
    return (
      m.fact.toLowerCase().includes(q) ||
      m.keywords.some((k) => k.includes(q)) ||
      m.category.includes(q)
    );
  });
}

export function useMemorySearch(memories: LongTermMemory[], query: string) {
  return useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return memories;
    return memories.filter(
      (m) => m.fact.toLowerCase().includes(q) || m.keywords.some((k) => k.includes(q)),
    );
  }, [memories, query]);
}
