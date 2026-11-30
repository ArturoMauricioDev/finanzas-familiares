import * as Network from "expo-network";
import { useCallback, useEffect, useState } from "react";

/** Best-effort connectivity check. Errors are treated as "online" so the app keeps working. */
export async function isOnline(): Promise<boolean> {
  try {
    const state = await Network.getNetworkStateAsync();
    if (state.isConnected === false) return false;
    if (state.isInternetReachable === false) return false;
    return true;
  } catch {
    return true;
  }
}

/** Reactive connectivity state used to block mutations while offline. */
export function useNetworkStatus(): { online: boolean; refresh: () => void } {
  const [online, setOnline] = useState(true);

  const refresh = useCallback(() => {
    void isOnline().then(setOnline);
  }, []);

  useEffect(() => {
    refresh();
    let subscription: { remove: () => void } | null = null;
    try {
      subscription = Network.addNetworkStateListener((state) => {
        setOnline(state.isConnected !== false && state.isInternetReachable !== false);
      });
    } catch {
      subscription = null;
    }
    return () => subscription?.remove();
  }, [refresh]);

  return { online, refresh };
}