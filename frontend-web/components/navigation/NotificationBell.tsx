"use client";

import { Bell } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { useI18n } from "@/components/providers/LocaleProvider";
import { api } from "@/lib/api";
import { getSession } from "@/lib/session";
import { useOfflineSync } from "@/hooks/useOfflineSync";

export function NotificationBell() {
  const { t } = useI18n();
  const { pending, orphans } = useOfflineSync();
  const [serverUnread, setServerUnread] = useState(0);
  const unread = serverUnread + pending + orphans;

  const load = useCallback(async () => {
    if (!getSession()?.user.id) return;
    try {
      const data = await api.listNotifications();
      setServerUnread(data.unread_count);
    } catch {
      // A failed badge must not break navigation.
    }
  }, []);

  useEffect(() => {
    void load();
    const onFocus = () => void load();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [load]);

  const label =
    unread > 0
      ? `${t("finance.notifications.title")} · ${t("finance.notifications.unread", { count: unread })}`
      : t("finance.notifications.title");

  return (
    <Link
      href="/notifications"
      aria-label={label}
      className="relative inline-flex min-h-12 min-w-12 items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-on-surface/8 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      <Bell size={22} aria-hidden="true" />
      {unread > 0 ? (
        <span
          aria-hidden="true"
          className="absolute right-1.5 top-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-error px-1 text-label-small font-semibold text-on-error"
        >
          {unread > 9 ? "9+" : unread}
        </span>
      ) : null}
    </Link>
  );
}