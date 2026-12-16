import * as Network from "expo-network";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";

import { api } from "../lib/api";
import { track } from "../lib/analytics";
import { getSession } from "../lib/session";
import {
  listEntries,
  syncQueue,
  type QueueEntry,
} from "../lib/finance/offline-queue";

/**
 * Mobile offline sync. Same behaviour as the web hook but driven by
 * `expo-network` connectivity events plus app foregrounding instead of
 * `window` online/focus events.
 */
export function useOfflineSync(onSynced?: () => void) {
  const [userId, setUserId] = useState<string | null>(null);
  const [pending, setPending] = useState(0);
  const [orphans, setOrphans] = useState(0);
  const [entries, setEntries] = useState<QueueEntry[]>([]);
  const [syncing, setSyncing] = useState(false);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flushRef = useRef<() => void>(() => {});

  const onSyncedRef = useRef(onSynced);
  useEffect(() => {
    onSyncedRef.current = onSynced;
  }, [onSynced]);

  useEffect(() => {
    let active = true;
    void getSession().then((session) => {
      if (active) setUserId(session?.user.id ?? null);
    });
    return () => {
      active = false;
    };
  }, []);

  const refresh = useCallback(async () => {
    if (!userId) {
      setEntries([]);
      setPending(0);
      setOrphans(0);
      return;
    }
    const list = await listEntries(userId);
    setEntries(list);
    setPending(list.filter((entry) => entry.status === "pending").length);
    setOrphans(list.filter((entry) => entry.status === "orphan").length);
  }, [userId]);

  const flush = useCallback(async () => {
    if (!userId) return;
    setSyncing(true);
    try {
      const result = await syncQueue(userId, api);
      if (result.synced.length > 0) {
        track("offline_sync_success", { platform: "mobile", count: result.synced.length });
      }
      if (result.orphaned.length > 0) {
        track("offline_sync_orphan", { platform: "mobile", count: result.orphaned.length });
      }
    } finally {
      await refresh();
      setSyncing(false);
      onSyncedRef.current?.();
      if (retryTimerRef.current !== null) {
        clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
      if (userId) {
        const list = await listEntries(userId);
        const next = list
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
  }, [userId, refresh]);

  useEffect(() => {
    flushRef.current = () => void flush();
  }, [flush]);

  useEffect(() => {
    if (!userId) return;
    void refresh();
    void flush();

    let networkSubscription: { remove: () => void } | null = null;
    try {
      networkSubscription = Network.addNetworkStateListener((state) => {
        if (state.isConnected !== false) void flush();
      });
    } catch {
      networkSubscription = null;
    }

    const appSubscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void flush();
    });

    return () => {
      networkSubscription?.remove();
      appSubscription.remove();
      if (retryTimerRef.current !== null) {
        clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
    };
  }, [userId, refresh, flush]);

  return { pending, orphans, entries, syncing, refresh, flush, userId };
}