import { useCallback, useEffect, useState } from "react";

import { api } from "../lib/api";
import { subscribeNotificationsChanged } from "../lib/finance/notification-events";
import { useOfflineSync } from "./useOfflineSync";

/** Server unread notices plus local pending/orphan movements (FR-046). */
export function useNotificationUnread(): number {
  const { pending, orphans } = useOfflineSync();
  const [serverUnread, setServerUnread] = useState(0);

  const load = useCallback(async () => {
    try {
      const data = await api.listNotifications();
      setServerUnread(data?.unread_count ?? 0);
    } catch {
      // The badge is an aid; a failed request must not break navigation.
    }
  }, []);

  useEffect(() => {
    void load();
    return subscribeNotificationsChanged(() => void load());
  }, [load]);

  return serverUnread + pending + orphans;
}
