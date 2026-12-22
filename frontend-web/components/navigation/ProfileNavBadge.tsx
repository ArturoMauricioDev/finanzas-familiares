"use client";

import { useI18n } from "@/components/providers/LocaleProvider";
import { useNotificationUnread } from "@/hooks/useNotificationUnread";
import { cn } from "@/lib/cn";

export function ProfileNavBadge({ className }: { className?: string }) {
  const { t } = useI18n();
  const unread = useNotificationUnread();
  if (unread <= 0) return null;

  return (
    <>
      <span
        aria-hidden="true"
        className={cn(
          "inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-error px-1 text-label-small font-semibold text-on-error",
          className,
        )}
      >
        {unread > 9 ? "9+" : unread}
      </span>
      <span className="sr-only">{t("finance.notifications.badge", { count: unread })}</span>
    </>
  );
}
