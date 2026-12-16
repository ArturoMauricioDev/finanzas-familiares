"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { api } from "@/lib/api";
import { track } from "@/lib/analytics";
import { getSession } from "@/lib/session";
import {
  listEntries,
  orphanCount,
  pendingCount,
  syncQueue,
} from "@/lib/finance/offline-queue";

export function useOfflineSync(onSynced?: () => void) {
  const [pending, setPending] = useState(0);
  const [orphans, setOrphans] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flushRef = useRef<() => void>(() => {});

  const userId = getSession()?.user.id ?? null;

  const refresh = useCallback(() => {
    if (!userId) return;
    setPending(pendingCount(userId));
    setOrphans(orphanCount(userId));
  }, [userId]);

  const flush = useCallback(async () => {
    if (!userId) return;
    setSyncing(true);
    try {
      const result = await syncQueue(userId, api);
      if (result.synced.length > 0) {
        track("offline_sync_success", { platform: "web", count: result.synced.length });
      }
      if (result.orphaned.length > 0) {
        track("offline_sync_orphan", { platform: "web", count: result.orphaned.length });
      }
    } finally {
      refresh();
      setSyncing(false);
      onSynced?.();
      if (retryTimerRef.current !== null) {
        clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
      if (userId && (typeof navigator === "undefined" || navigator.onLine !== false)) {
        const next = listEntries(userId)
          .filter((entry) => entry.status === "pending")
          .map((entry) => entry.next_attempt_at)
          .sort((a, b) => a - b)[0];
        if (next !== undefined) {
          retryTimerRef.current = setTimeout(() => {
            retryTimerRef.current = null;
            flushRef.current();
          }, Math.max(1_000, next - Date.now()));
        }
      }
    }
  }, [userId, refresh, onSynced]);

  useEffect(() => {
    flushRef.current = () => void flush();
  }, [flush]);

  useEffect(() => {
    if (!userId) return;
    refresh();
    void flush();
    const onOnline = () => void flush();
    window.addEventListener("online", onOnline);
    return () => {
      window.removeEventListener("online", onOnline);
      if (retryTimerRef.current !== null) {
        clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
    };
  }, [userId, refresh, flush]);

  return { pending, orphans, syncing, refresh, flush };
}