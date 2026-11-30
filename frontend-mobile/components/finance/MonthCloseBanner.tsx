import { CalendarClock } from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { useI18n } from "../providers/LocaleProvider";
import { useTheme } from "../providers/ThemeProvider";
import { Button, Dialog, InlineBanner } from "../ui";
import { api } from "../../lib/api";
import {
  errorDescriptorText,
  toErrorDescriptor,
  type ErrorDescriptor,
} from "../../lib/errors";
import { formatDate } from "../../lib/format";
import { currentPeriod, formatPeriodLabel } from "../../lib/finance/dates";
import { iconSize, spacing } from "../../lib/generated/tokens";
import type { MonthStatus } from "../../lib/types";
import { typeStyle } from "../../lib/ui-styles";

/**
 * Admin-only nudge during the grace window: the previous, still-editable month
 * can be closed. The confirmation names the month and the banner hides after
 * closing.
 */
export function MonthCloseBanner({
  isAdmin,
  onClosed,
}: {
  isAdmin: boolean;
  onClosed?: (period: string) => void;
}) {
  const { t, formatLocale } = useI18n();
  const { colors } = useTheme();
  const [pending, setPending] = useState<MonthStatus | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [closing, setClosing] = useState(false);
  const [error, setError] = useState<ErrorDescriptor | null>(null);

  const load = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const { items } = await api.listMonths(2);
      const current = currentPeriod();
      const grace =
        items.find(
          (item) => item.period !== current && item.editable && !item.closed && item.can_close,
        ) ?? null;
      setPending(grace);
    } catch {
      // The banner is an aid; failures stay silent so the page keeps working.
      setPending(null);
    }
  }, [isAdmin]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!isAdmin || !pending) return null;

  const periodLabel = formatPeriodLabel(pending.period, formatLocale);
  const graceLabel = pending.grace_ends_on
    ? formatDate(`${pending.grace_ends_on}T00:00:00`, formatLocale, {
        day: "numeric",
        month: "long",
      })
    : "";

  const close = async () => {
    setClosing(true);
    setError(null);
    try {
      await api.closeMonth(pending.period);
      setConfirming(false);
      setPending(null);
      onClosed?.(pending.period);
    } catch (err) {
      setError(toErrorDescriptor(err));
    } finally {
      setClosing(false);
    }
  };

  return (
    <View style={styles.root}>
      <InlineBanner
        message={`${t("finance.months.bannerTitle", { period: periodLabel })}\n${t(
          "finance.months.bannerBody",
          { date: graceLabel },
        )}`}
        action={
          <Button
            title={t("finance.months.close")}
            variant="tonal"
            onPress={() => setConfirming(true)}
          />
        }
      />

      <View style={styles.hint}>
        <CalendarClock color={colors.onSurfaceVariant} size={iconSize.sm} />
        <Text style={[typeStyle("bodySmall"), styles.hintText, { color: colors.onSurfaceVariant }]}>
          {t("finance.months.adminOnly")}
        </Text>
      </View>

      {error ? <InlineBanner tone="error" message={errorDescriptorText(error, t, "")} /> : null}

      <Dialog
        open={confirming}
        title={t("finance.months.closeTitle", { period: periodLabel })}
        onClose={() => setConfirming(false)}
        closeLabel={t("common.cancel")}
      >
        <Text style={[typeStyle("bodyMedium"), { color: colors.onSurfaceVariant }]}>
          {t("finance.months.closeBody")}
        </Text>
        <Button
          title={t("finance.months.closeConfirm")}
          variant="danger"
          loading={closing}
          disabled={closing}
          onPress={() => void close()}
        />
      </Dialog>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: spacing[2],
  },
  hint: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[1],
  },
  hintText: {
    flex: 1,
  },
});