import { useRouter } from "expo-router";
import { useEffect } from "react";

import { Loading } from "../../components/ui";

export default function NotificationsScreen() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/profile?tab=notifications");
  }, [router]);

  return <Loading />;
}
