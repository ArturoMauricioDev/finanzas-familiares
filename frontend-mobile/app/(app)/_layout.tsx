import { Stack, useRouter } from "expo-router";
import { useEffect } from "react";

import { Loading } from "../../components/ui";
import { useAuthGuard } from "../../hooks/useAuthGuard";
import {
  addNotificationTapListener,
  configureForegroundNotifications,
  registerForPushNotifications,
} from "../../lib/finance/push";

export default function AppLayout() {
  const { session, ready } = useAuthGuard(true);
  const router = useRouter();

  useEffect(() => {
    if (!ready || !session) return;
    configureForegroundNotifications();
    void registerForPushNotifications();
    return addNotificationTapListener((movementId) => {
      router.push(movementId ? `/movements/${movementId}` : "/notifications");
    });
  }, [ready, session, router]);

  if (!ready || !session) return <Loading />;

  return <Stack screenOptions={{ headerShown: false }} />;
}