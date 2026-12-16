import { useEffect, useState } from "react";

import { api } from "../lib/api";
import { useOfflineSync } from "./useOfflineSync";

/** Server unread notices plus local pending/orphan movements (FR-046). */
export function useNotificationUnread(): number {
  const { pending, orphans } = useOfflineSync();
  const [serverUnread, setServerUnread] = useState(0);

  useEffect(() => {
    let active = true;
    void api
      .listNotifications()
      .then((data) => {
        if (active) setServerUnread(data.unread_count);
      })
      .catch(() => {
        // The badge is an aid; a failed request must not break Home.
      });
    return () => {
      active = false;
    };
  }, []);

  return serverUnread + pending + orphans;
}