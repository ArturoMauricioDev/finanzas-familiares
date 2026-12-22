"use client";

import { useCallback, useEffect, useState } from "react";

import { useOfflineSync } from "@/hooks/useOfflineSync";
import { api } from "@/lib/api";
import { subscribeNotificationsChanged } from "@/lib/finance/notification-events";
import { getSession } from "@/lib/session";

/** Server unread notices plus local pending/orphan movements (FR-046). */
export function useNotificationUnread(): number {
  const { pending, orphans } = useOfflineSync();
  const [serverUnread, setServerUnread] = useState(0);

  const load = useCallback(async () => {
    if (!getSession()?.user.id) return;
    try {
      const data = await api.listNotifications();
      setServerUnread(data?.unread_count ?? 0);
    } catch {
      // The badge is an aid; a failed request must not break navigation.
    }
  }, []);

  useEffect(() => {
    void load();
    const unsubscribe = subscribeNotificationsChanged(() => void load());
    const onFocus = () => void load();
    window.addEventListener("focus", onFocus);
    return () => {
      unsubscribe();
      window.removeEventListener("focus", onFocus);
    };
  }, [load]);

  return serverUnread + pending + orphans;
}
