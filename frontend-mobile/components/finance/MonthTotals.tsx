import { StyleSheet, Text, View } from "react-native";

import { useI18n } from "../providers/LocaleProvider";
import { useTheme } from "../providers/ThemeProvider";
import { shape, spacing } from "../../lib/generated/tokens";
import { formatMoney } from "../../lib/finance/money";
import type { MovementTotals } from "../../lib/types";
import { typeStyle } from "../../lib/ui-styles";

export function MonthTotals({
  totals,
  familyTotals,
  scope,
  currency,
  locale,
}: {
  totals: MovementTotals;
  familyTotals?: MovementTotals | null;
  scope: "family" | "self";
  currency: string;
  locale: string;
}) {
  const { t } = useI18n();
  const { colors } = useTheme();
  const balance = Number.parseFloat(totals.balance);
  const showFamily = scope === "self" && familyTotals;

  return (
    <View style={styles.root}>
      <View
        accessible
        accessibilityLiveRegion="polite"
        style={[
          styles.balance,
          { backgroundColor: colors.surfaceContainerHigh, borderColor: colors.outlineVariant },
        ]}
      >
        <Text style={[typeStyle("labelMedium"), { color: colors.onSurfaceVariant }]}>
          {t("finance.history.balance")}
        </Text>
        <Text
          style={[
            typeStyle("headlineMedium"),
            { color: balance < 0 ? colors.error : colors.onSurface },
          ]}
        >
          {formatMoney(totals.balance, currency, locale)}
        </Text>
      </View>

      <View style={styles.row}>
        <View
          accessible
          accessibilityLiveRegion="polite"
          style={[styles.pill, { backgroundColor: colors.successContainer }]}
        >
          <Text style={[typeStyle("labelMedium"), { color: colors.onSuccessContainer }]}>
            {t("finance.history.income")}
          </Text>
          <Text style={[typeStyle("titleMedium"), { color: colors.onSuccessContainer }]}>
            {formatMoney(totals.income, currency, locale)}
          </Text>
        </View>

        <View
          accessible
          accessibilityLiveRegion="polite"
          style={[styles.pill, { backgroundColor: colors.errorContainer }]}
        >
          <Text style={[typeStyle("labelMedium"), { color: colors.onErrorContainer }]}>
            {t("finance.history.expense")}
          </Text>
          <Text style={[typeStyle("titleMedium"), { color: colors.onErrorContainer }]}>
            {formatMoney(totals.expense, currency, locale)}
          </Text>
        </View>
      </View>

      {showFamily ? (
        <View style={styles.familyRows}>
          <View style={styles.familyRow}>
            <Text style={[typeStyle("bodySmall"), { color: colors.onSurfaceVariant }]}>
              {t("finance.history.ownTotals")}
            </Text>
            <Text style={[typeStyle("titleSmall"), { color: colors.onSurface }]}>
              {formatMoney(totals.balance, currency, locale)}
            </Text>
          </View>
          <Text style={[typeStyle("labelLarge"), { color: colors.onSurfaceVariant }]}>
            {t("finance.history.familyTotals")}
          </Text>
          <View style={styles.familyRow}>
            <Text style={[typeStyle("bodySmall"), { color: colors.onSurfaceVariant }]}>
              {t("finance.history.income")}
            </Text>
            <Text style={[typeStyle("titleSmall"), { color: colors.success }]}>
              {formatMoney(familyTotals.income, currency, locale)}
            </Text>
          </View>
          <View style={styles.familyRow}>
            <Text style={[typeStyle("bodySmall"), { color: colors.onSurfaceVariant }]}>
              {t("finance.history.expense")}
            </Text>
            <Text style={[typeStyle("titleSmall"), { color: colors.error }]}>
              {formatMoney(familyTotals.expense, currency, locale)}
            </Text>
          </View>
          <View style={styles.familyRow}>
            <Text style={[typeStyle("bodySmall"), { color: colors.onSurfaceVariant }]}>
              {t("finance.history.balance")}
            </Text>
            <Text style={[typeStyle("titleSmall"), { color: colors.onSurface }]}>
              {formatMoney(familyTotals.balance, currency, locale)}
            </Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: spacing[3],
  },
  balance: {
    borderWidth: 1,
    borderRadius: shape.md,
    padding: spacing[4],
    gap: spacing[1],
  },
  row: {
    flexDirection: "row",
    gap: spacing[2],
  },
  pill: {
    flex: 1,
    borderRadius: shape.sm,
    padding: spacing[3],
    gap: spacing[1],
  },
  familyRows: {
    gap: spacing[1],
  },
  familyRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing[2],
  },
});