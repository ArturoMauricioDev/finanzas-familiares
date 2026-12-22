import { useRouter } from "expo-router";
import { Bell } from "lucide-react-native";
import { useCallback, useEffect, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { useI18n } from "../../components/providers/LocaleProvider";
import { useTheme } from "../../components/providers/ThemeProvider";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorMessage,
  InlineBanner,
  Loading,
} from "../../components/ui";
import { useOfflineSync } from "../../hooks/useOfflineSync";
import { api } from "../../lib/api";
import {
  errorDescriptorText,
  toErrorDescriptor,
  type ErrorDescriptor,
} from "../../lib/errors";
import { notifyNotificationsChanged } from "../../lib/finance/notification-events";
import {
  allowDuplicate,
  removeEntry,
  type QueueEntry,
} from "../../lib/finance/offline-queue";
import { formatDate } from "../../lib/format";
import { iconSize, spacing } from "../../lib/generated/tokens";
import type { NotificationListResponse } from "../../lib/types";
import { typeStyle } from "../../lib/ui-styles";

export function NotificationInbox({ onChanged }: { onChanged?: () => void } = {}) {
  const router = useRouter();
  const { t, formatLocale } = useI18n();
  const { colors } = useTheme();
  const { pending, orphans, entries, flush, refresh, userId } = useOfflineSync();

  const [data, setData] = useState<NotificationListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ErrorDescriptor | null>(null);
  const [busy, setBusy] = useState(false);

  const localEntries = useMemo(
    () => entries.filter((entry) => entry.status !== "syncing"),
    [entries],
  );
  const totalUnread = (data?.unread_count ?? 0) + localEntries.length;

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await api.listNotifications());
    } catch (err) {
      setError(toErrorDescriptor(err));
    } finally {
      setLoading(false);
    }
  }, []);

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
      setError(toErrorDescriptor(err));
    }
  };

  const markAll = async () => {
    setBusy(true);
    try {
      setData(await api.markAllNotificationsRead());
      notifyNotificationsChanged();
      onChanged?.();
    } catch (err) {
      setError(toErrorDescriptor(err));
    } finally {
      setBusy(false);
    }
  };

  const discard = async (entry: QueueEntry) => {
    if (!userId) return;
    await removeEntry(userId, entry.client_id);
    await refresh();
    notifyNotificationsChanged();
    onChanged?.();
  };

  const isEmpty = localEntries.length === 0 && (data?.items.length ?? 0) === 0;

  return (
    <>
      <ErrorMessage
        message={error ? errorDescriptorText(error, t, t("errors.status.0")) : null}
        action={<Button title={t("common.retry")} variant="text" onPress={() => void load()} />}
      />

      {data && totalUnread > 0 ? (
        <View style={styles.headerRow}>
          <Badge label={t("finance.notifications.unread", { count: totalUnread })} tone="primary" />
          <Button
            title={t("finance.notifications.markAll")}
            variant="tonal"
            loading={busy}
            disabled={busy}
            onPress={() => void markAll()}
          />
        </View>
      ) : null}

      {loading && !data ? <Loading message={t("app.loading")} /> : null}

      {isEmpty ? (
        <EmptyState
          title={t("finance.notifications.title")}
          description={t("finance.notifications.empty")}
          icon={<Bell color={colors.onSurfaceVariant} size={iconSize.md} />}
        />
      ) : null}

      {localEntries.length > 0 ? (
        <Card>
          <Text style={[typeStyle("titleMedium"), { color: colors.onSurface }]}>
            {t("finance.offline.pending")}
          </Text>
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
              <View key={entry.client_id} style={[styles.row, { borderColor: colors.outlineVariant }]}>
                <View style={styles.copy}>
                  <Text style={[typeStyle("bodyMedium"), { color: colors.onSurface }]}>
                    {title}
                  </Text>
                  <Text style={[typeStyle("bodySmall"), { color: colors.onSurfaceVariant }]}>
                    {body}
                  </Text>
                </View>
                {duplicate ? (
                  <View style={styles.actions}>
                    <Button
                      title={t("finance.offline.saveAnyway")}
                      variant="tonal"
                      onPress={() => {
                        if (!userId) return;
                        void allowDuplicate(userId, entry.client_id).then(() => flush());
                      }}
                    />
                    <Button
                      title={t("finance.offline.discard")}
                      variant="text"
                      onPress={() => void discard(entry)}
                    />
                  </View>
                ) : orphan ? (
                  <View style={styles.actions}>
                    <Button
                      title={t("finance.notifications.open")}
                      variant="tonal"
                      onPress={() => router.push(`/movements/new?orphan=${entry.client_id}`)}
                    />
                    <Button
                      title={t("finance.offline.discard")}
                      variant="text"
                      onPress={() => void discard(entry)}
                    />
                  </View>
                ) : (
                  <Button
                    title={t("common.retry")}
                    variant="text"
                    onPress={() => void flush()}
                  />
                )}
              </View>
            );
          })}
          {pending > 0 || orphans > 0 ? (
            <Text
              accessibilityLiveRegion="polite"
              style={[typeStyle("bodySmall"), { color: colors.onSurfaceVariant }]}
            >
              {t("finance.offline.pending")}: {pending}
              {orphans > 0 ? ` · ${t("finance.offline.orphanTitle")}: ${orphans}` : ""}
            </Text>
          ) : null}
        </Card>
      ) : null}

      {data && data.items.length > 0 ? (
        <Card>
          {data.items.map((item) => {
            const unread = !item.read_at;
            const movementId =
              typeof item.payload.movement_id === "string" ? item.payload.movement_id : null;
            return (
              <View key={item.id} style={[styles.row, { borderColor: colors.outlineVariant }]}>
                <View style={styles.copy}>
                  <View style={styles.titleRow}>
                    {unread ? (
                      <View
                        accessibilityElementsHidden
                        style={[styles.dot, { backgroundColor: colors.primary }]}
                      />
                    ) : null}
                    <Text style={[typeStyle("bodyMedium"), { color: colors.onSurface }]}>
                      {item.type === "month_close"
                        ? t("finance.notifications.monthClose")
                        : t("finance.notifications.orphan")}
                      {item.period ? ` · ${item.period}` : ""}
                    </Text>
                  </View>
                  <Text style={[typeStyle("bodySmall"), { color: colors.onSurfaceVariant }]}>
                    {formatDate(item.created_at, formatLocale, {
                      day: "numeric",
                      month: "long",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </Text>
                </View>
                <Button
                  title={
                    movementId
                      ? t("finance.notifications.open")
                      : t("finance.home.seeAll")
                  }
                  variant="tonal"
                  onPress={() => {
                    if (unread) void markRead(item.id);
                    router.push(movementId ? `/movements/${movementId}` : "/movements");
                  }}
                />
              </View>
            );
          })}
        </Card>
      ) : null}

      {pending > 0 || orphans > 0 ? (
        <InlineBanner
          message={t("finance.offline.pending")}
          action={
            <Button title={t("common.retry")} variant="text" onPress={() => void flush()} />
          }
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing[2],
  },
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: spacing[3],
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: spacing[3],
  },
  copy: {
    flex: 1,
    minWidth: "50%",
    gap: spacing[0],
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[2],
  },
  dot: {
    width: spacing[2],
    height: spacing[2],
    borderRadius: 9999,
  },
  actions: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[1],
  },
});
