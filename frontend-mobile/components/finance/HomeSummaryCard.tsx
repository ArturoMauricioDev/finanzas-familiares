import { StyleSheet, Text, View } from "react-native";

import { useI18n } from "../providers/LocaleProvider";
import { useTheme } from "../providers/ThemeProvider";
import { Button, Card, EmptyState, ErrorMessage, Loading } from "../ui";
import { iconSize, shape, spacing } from "../../lib/generated/tokens";
import { getCategoryIcon } from "../../lib/finance/categories";
import { formatShortDate } from "../../lib/finance/dates";
import { formatMoney } from "../../lib/finance/money";
import { errorDescriptorText, type ErrorDescriptor } from "../../lib/errors";
import type { MovementSummaryResponse } from "../../lib/types";
import { typeStyle } from "../../lib/ui-styles";

export function HomeSummaryCard({
  summary,
  currency,
  locale,
  loading,
  error,
  onRetry,
  onSeeAll,
}: {
  summary: MovementSummaryResponse | null;
  currency: string;
  locale: string;
  loading: boolean;
  error: ErrorDescriptor | null;
  onRetry: () => void;
  onSeeAll: () => void;
}) {
  const { t } = useI18n();
  const { colors } = useTheme();
  const balance = summary ? Number.parseFloat(summary.totals.balance) : 0;
  const hasMovements = Boolean(
    summary && (summary.last_movement || summary.by_category.length > 0),
  );

  return (
    <Card>
      <View style={styles.headingRow}>
        <Text style={[typeStyle("titleLarge"), { color: colors.onSurface }]}>
          {t("finance.home.summaryTitle")}
        </Text>
      </View>

      {loading ? <Loading message={t("app.loading")} /> : null}

      {error ? (
        <ErrorMessage
          message={errorDescriptorText(error, t, t("errors.status.0"))}
          action={<Button title={t("common.retry")} variant="text" onPress={onRetry} />}
        />
      ) : null}

      {!loading && !error && summary ? (
        hasMovements ? (
          <>
            <View
              accessible
              accessibilityLiveRegion="polite"
              style={[
                styles.balance,
                {
                  backgroundColor: colors.surfaceContainerHigh,
                  borderColor: colors.outlineVariant,
                },
              ]}
            >
              <Text style={[typeStyle("labelMedium"), { color: colors.onSurfaceVariant }]}>
                {t("finance.home.balance")}
              </Text>
              <Text
                style={[
                  typeStyle("headlineMedium"),
                  { color: balance < 0 ? colors.error : colors.onSurface },
                ]}
              >
                {formatMoney(summary.totals.balance, currency, locale)}
              </Text>
            </View>

            <View style={styles.totalsRow}>
              <View style={[styles.totalPill, { backgroundColor: colors.successContainer }]}>
                <Text style={[typeStyle("labelMedium"), { color: colors.onSuccessContainer }]}>
                  {t("finance.home.income")}
                </Text>
                <Text style={[typeStyle("titleSmall"), { color: colors.onSuccessContainer }]}>
                  {formatMoney(summary.totals.income, currency, locale)}
                </Text>
              </View>
              <View style={[styles.totalPill, { backgroundColor: colors.errorContainer }]}>
                <Text style={[typeStyle("labelMedium"), { color: colors.onErrorContainer }]}>
                  {t("finance.home.expense")}
                </Text>
                <Text style={[typeStyle("titleSmall"), { color: colors.onErrorContainer }]}>
                  {formatMoney(summary.totals.expense, currency, locale)}
                </Text>
              </View>
            </View>

            {summary.scope === "self" ? (
              <View style={[styles.familyBlock, { borderColor: colors.outlineVariant }]}>
                <Text style={[typeStyle("labelLarge"), { color: colors.onSurfaceVariant }]}>
                  {t("finance.home.familyTotals")}
                </Text>
                <View style={styles.familyRow}>
                  <Text style={[typeStyle("bodySmall"), { color: colors.onSurfaceVariant }]}>
                    {t("finance.home.income")}
                  </Text>
                  <Text style={[typeStyle("titleSmall"), { color: colors.success }]}>
                    {formatMoney(summary.family_totals.income, currency, locale)}
                  </Text>
                </View>
                <View style={styles.familyRow}>
                  <Text style={[typeStyle("bodySmall"), { color: colors.onSurfaceVariant }]}>
                    {t("finance.home.expense")}
                  </Text>
                  <Text style={[typeStyle("titleSmall"), { color: colors.error }]}>
                    {formatMoney(summary.family_totals.expense, currency, locale)}
                  </Text>
                </View>
                <View style={styles.familyRow}>
                  <Text style={[typeStyle("bodySmall"), { color: colors.onSurfaceVariant }]}>
                    {t("finance.home.balance")}
                  </Text>
                  <Text style={[typeStyle("titleSmall"), { color: colors.onSurface }]}>
                    {formatMoney(summary.family_totals.balance, currency, locale)}
                  </Text>
                </View>
              </View>
            ) : null}

            <View style={styles.section}>
              <Text style={[typeStyle("titleSmall"), { color: colors.onSurface }]}>
                {t("finance.home.byCategory")}
              </Text>
              {summary.by_category.slice(0, 5).map((item) => {
                const Icon = getCategoryIcon(item.category.icono);
                const total = Number.parseFloat(item.total);
                return (
                  <View key={item.category.id} style={styles.categoryRow}>
                    <View
                      style={[
                        styles.iconWrap,
                        { backgroundColor: colors.surfaceContainerHigh },
                      ]}
                    >
                      <Icon color={colors.onSurfaceVariant} size={iconSize.sm} />
                    </View>
                    <Text
                      numberOfLines={1}
                      style={[typeStyle("bodyMedium"), styles.categoryName, { color: colors.onSurface }]}
                    >
                      {item.category.nombre}
                    </Text>
                    <Text
                      style={[
                        typeStyle("labelLarge"),
                        { color: total < 0 ? colors.error : colors.success },
                      ]}
                    >
                      {formatMoney(item.total, currency, locale)}
                    </Text>
                  </View>
                );
              })}
            </View>

            {summary.last_movement ? (
              <View style={[styles.section, styles.lastMovement, { borderColor: colors.outlineVariant }]}>
                <Text style={[typeStyle("labelMedium"), { color: colors.onSurfaceVariant }]}>
                  {t("finance.home.lastMovement")}
                </Text>
                <View style={styles.categoryRow}>
                  <Text
                    style={[typeStyle("bodyMedium"), styles.categoryName, { color: colors.onSurface }]}
                  >
                    {summary.last_movement.category.nombre}
                  </Text>
                  <Text
                    style={[
                      typeStyle("labelLarge"),
                      {
                        color:
                          summary.last_movement.tipo === "income" ? colors.success : colors.error,
                      },
                    ]}
                  >
                    {formatMoney(summary.last_movement.monto, currency, locale)}
                  </Text>
                </View>
                <Text style={[typeStyle("bodySmall"), { color: colors.onSurfaceVariant }]}>
                  {formatShortDate(summary.last_movement.fecha, locale)}
                </Text>
              </View>
            ) : null}

            <Button title={t("finance.home.seeAll")} variant="tonal" onPress={onSeeAll} />
          </>
        ) : (
          <EmptyState
            title={t("finance.home.summaryTitle")}
            description={t("finance.home.empty")}
            action={<Button title={t("finance.home.seeAll")} variant="tonal" onPress={onSeeAll} />}
          />
        )
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  headingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing[2],
  },
  balance: {
    borderWidth: 1,
    borderRadius: shape.md,
    padding: spacing[4],
    gap: spacing[1],
  },
  totalsRow: {
    flexDirection: "row",
    gap: spacing[2],
  },
  totalPill: {
    flex: 1,
    borderRadius: shape.sm,
    padding: spacing[3],
    gap: spacing[1],
  },
  familyBlock: {
    borderWidth: 1,
    borderRadius: shape.sm,
    padding: spacing[3],
    gap: spacing[1],
  },
  familyRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing[2],
  },
  section: {
    gap: spacing[2],
  },
  categoryRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[2],
  },
  iconWrap: {
    width: spacing[8],
    height: spacing[8],
    borderRadius: shape.full,
    alignItems: "center",
    justifyContent: "center",
  },
  categoryName: {
    flex: 1,
  },
  lastMovement: {
    borderWidth: 1,
    borderRadius: shape.sm,
    padding: spacing[3],
  },
});