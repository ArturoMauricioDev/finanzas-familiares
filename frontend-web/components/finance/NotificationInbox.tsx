"use client";

import { Bell, CheckCheck, RefreshCw, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";

import { useI18n } from "@/components/providers/LocaleProvider";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorMessage,
  Loading,
} from "@/components/ui";
import { useOfflineSync } from "@/hooks/useOfflineSync";
import { api } from "@/lib/api";
import { errorText } from "@/lib/errors";
import { notifyNotificationsChanged } from "@/lib/finance/notification-events";
import {
  allowDuplicate,
  listEntries,
  removeEntry,
  type QueueEntry,
} from "@/lib/finance/offline-queue";
import { formatDate } from "@/lib/format";
import { getSession } from "@/lib/session";
import type { NotificationListResponse } from "@/lib/types";

export function NotificationInbox({ onChanged }: { onChanged?: () => void } = {}) {
  const router = useRouter();
  const { t, formatLocale } = useI18n();
  const [data, setData] = useState<NotificationListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const userId = getSession()?.user.id ?? null;
  const { pending, orphans, flush } = useOfflineSync();
  const [localVersion, setLocalVersion] = useState(0);

  const localEntries = useMemo<QueueEntry[]>(() => {
    if (!userId) return [];
    void localVersion;
    return listEntries(userId).filter((entry) => entry.status !== "syncing");
  }, [userId, localVersion]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await api.listNotifications());
    } catch (err) {
      setError(errorText(err, t, t("common.errorUnexpected")));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  const markRead = async (id: string) => {
    try {
      const updated = await api.markNotificationRead(id);
      setData((current) =>
        current
          ? {
              items: current.items.map((item) => (item.id === id ? updated : item)),
              unread_count: Math.max(0, current.unread_count - (updated.read_at ? 1 : 0)),
            }
          : current,
      );
      notifyNotificationsChanged();
      onChanged?.();
    } catch (err) {
      setError(errorText(err, t, t("common.errorUnexpected")));
    }
  };

  const markAll = async () => {
    setBusy(true);
    try {
      setData(await api.markAllNotificationsRead());
      notifyNotificationsChanged();
      onChanged?.();
    } catch (err) {
      setError(errorText(err, t, t("common.errorUnexpected")));
    } finally {
      setBusy(false);
    }
  };

  const discard = (entry: QueueEntry) => {
    if (!userId) return;
    removeEntry(userId, entry.client_id);
    setLocalVersion((value) => value + 1);
    notifyNotificationsChanged();
    onChanged?.();
  };

  const isEmpty = localEntries.length === 0 && (data?.items.length ?? 0) === 0;
  const totalUnread = (data?.unread_count ?? 0) + localEntries.length;

  return (
    <>
      <ErrorMessage
        message={error}
        action={
          <Button size="sm" variant="text" onClick={() => void load()}>
            {t("common.retry")}
          </Button>
        }
      />

      {data && totalUnread > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Badge tone="primary">{t("finance.notifications.unread", { count: totalUnread })}</Badge>
          <Button size="sm" variant="tonal" loading={busy} onClick={() => void markAll()}>
            <CheckCheck aria-hidden="true" className="h-4 w-4" />
            {t("finance.notifications.markAll")}
          </Button>
        </div>
      ) : null}

      {loading && !data ? <Loading message={t("app.loading")} /> : null}

      {isEmpty ? (
        <EmptyState
          title={t("finance.notifications.title")}
          description={t("finance.notifications.empty")}
          icon={<Bell aria-hidden="true" className="h-6 w-6" />}
        />
      ) : null}

      {localEntries.length > 0 ? (
        <Card>
          <h2 className="mb-2 text-title-medium text-on-surface">
            {t("finance.offline.pending")}
          </h2>
          <ul className="divide-y divide-outline-variant">
            {localEntries.map((entry) => {
              const orphan = entry.status === "orphan";
              const periodClosed = orphan && entry.orphan_reason === "period_closed";
              const duplicate = orphan && entry.orphan_reason === "duplicate";
              const needsReview = orphan && entry.orphan_reason === "needs_review";
              const title = duplicate
                ? t("finance.offline.duplicateTitle")
                : needsReview
                  ? t("finance.offline.reviewTitle")
                  : orphan
                    ? periodClosed
                      ? t("finance.offline.periodClosed")
                      : t("finance.offline.orphanTitle")
                    : t("finance.notifications.pending");
              const body = duplicate
                ? t("finance.offline.duplicateBody")
                : needsReview
                  ? t("finance.offline.reviewBody")
                  : orphan
                    ? periodClosed
                      ? [entry.payload.category_nombre, entry.payload.monto, entry.payload.fecha]
                          .filter(Boolean)
                          .join(" · ")
                      : t("finance.offline.orphanBody")
                    : `${entry.payload.monto} · ${entry.payload.fecha}`;
              return (
                <li key={entry.client_id} className="flex flex-wrap items-center gap-3 py-3">
                  <span className="min-w-0 flex-1">
                    <span className="block text-body-medium text-on-surface">{title}</span>
                    <span className="block text-body-small text-on-surface-variant">{body}</span>
                  </span>
                  {duplicate ? (
                    <>
                      <Button
                        size="sm"
                        variant="tonal"
                        onClick={() => {
                          if (!userId) return;
                          allowDuplicate(userId, entry.client_id);
                          void flush();
                        }}
                      >
                        {t("finance.offline.saveAnyway")}
                      </Button>
                      <Button size="sm" variant="text" onClick={() => discard(entry)}>
                        <Trash2 aria-hidden="true" className="h-4 w-4" />
                        {t("finance.offline.discard")}
                      </Button>
                    </>
                  ) : orphan ? (
                    <>
                      <Button
                        size="sm"
                        variant="tonal"
                        onClick={() => router.push(`/movements/new?orphan=${entry.client_id}`)}
                      >
                        {t("finance.notifications.open")}
                      </Button>
                      <Button size="sm" variant="text" onClick={() => discard(entry)}>
                        <Trash2 aria-hidden="true" className="h-4 w-4" />
                        {t("finance.offline.discard")}
                      </Button>
                    </>
                  ) : (
                    <Button size="sm" variant="text" onClick={() => void flush()}>
                      <RefreshCw aria-hidden="true" className="h-4 w-4" />
                      {t("common.retry")}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
          {pending > 0 || orphans > 0 ? (
            <p role="status" className="mt-2 text-body-small text-on-surface-variant">
              {t("finance.offline.pending")}: {pending}
              {orphans > 0 ? ` · ${t("finance.offline.orphanTitle")}: ${orphans}` : ""}
            </p>
          ) : null}
        </Card>
      ) : null}

      {data && data.items.length > 0 ? (
        <Card>
          <ul className="divide-y divide-outline-variant">
            {data.items.map((item) => {
              const unread = !item.read_at;
              const movementId =
                typeof item.payload.movement_id === "string" ? item.payload.movement_id : null;
              return (
                <li key={item.id} className="flex flex-wrap items-center gap-3 py-3">
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      {unread ? (
                        <span
                          aria-hidden="true"
                          className="inline-block h-2 w-2 shrink-0 rounded-full bg-primary"
                        />
                      ) : null}
                      <span className="text-body-medium text-on-surface">
                        {item.type === "month_close"
                          ? t("finance.notifications.monthClose")
                          : t("finance.notifications.orphan")}
                        {item.period ? ` · ${item.period}` : ""}
                      </span>
                      {unread ? (
                        <Badge tone="primary">
                          {t("finance.notifications.unread", { count: 1 })}
                        </Badge>
                      ) : null}
                    </span>
                    <span className="block text-body-small text-on-surface-variant">
                      {formatDate(item.created_at, formatLocale, {
                        day: "numeric",
                        month: "long",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </span>
                  {movementId ? (
                    <Button
                      size="sm"
                      variant="tonal"
                      onClick={() => {
                        if (unread) void markRead(item.id);
                        router.push(`/movements/${movementId}`);
                      }}
                    >
                      {t("finance.notifications.open")}
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="tonal"
                      onClick={() => {
                        if (unread) void markRead(item.id);
                        router.push("/movements");
                      }}
                    >
                      {t("finance.home.seeAll")}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
      ) : null}
    </>
  );
}
