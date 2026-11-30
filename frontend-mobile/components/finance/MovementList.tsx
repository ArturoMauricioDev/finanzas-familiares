import { createElement, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useI18n } from "../providers/LocaleProvider";
import { useTheme } from "../providers/ThemeProvider";
import { EmptyState } from "../ui";
import { iconSize, shape, spacing } from "../../lib/generated/tokens";
import { getCategoryIcon } from "../../lib/finance/categories";
import { formatDayHeading } from "../../lib/finance/dates";
import { formatMoney } from "../../lib/finance/money";
import type { Movement, MovementDay } from "../../lib/types";
import { typeStyle } from "../../lib/ui-styles";

function MovementRow({
  movement,
  currency,
  locale,
  showAuthor,
  onSelect,
}: {
  movement: Movement;
  currency: string;
  locale: string;
  showAuthor: boolean;
  onSelect?: (movement: Movement) => void;
}) {
  const { t } = useI18n();
  const { colors } = useTheme();
  const isIncome = movement.tipo === "income";
  const secondary = movement.product?.nombre ?? movement.nota;
  const author = movement.author?.nombre_visualizacion ?? t("common.noName");

  return (
    <Pressable
      accessible
      accessibilityRole={onSelect ? "button" : undefined}
      accessibilityLabel={[
        movement.category.nombre,
        movement.product?.nombre,
        movement.nota,
        showAuthor ? author : null,
        formatMoney(movement.monto, currency, locale),
      ]
        .filter(Boolean)
        .join(", ")}
      onPress={onSelect ? () => onSelect(movement) : undefined}
      style={styles.row}
    >
      <View style={[styles.iconWrap, { backgroundColor: colors.surfaceContainerHigh }]}>
        {createElement(getCategoryIcon(movement.category.icono), {
          color: colors.onSurfaceVariant,
          size: iconSize.sm,
        })}
      </View>
      <View style={styles.copy}>
        <Text style={[typeStyle("bodyLarge"), { color: colors.onSurface }]}>
          {movement.category.nombre}
        </Text>
        {secondary ? (
          <Text
            numberOfLines={1}
            style={[typeStyle("bodySmall"), { color: colors.onSurfaceVariant }]}
          >
            {secondary}
          </Text>
        ) : null}
        {showAuthor ? (
          <Text style={[typeStyle("labelSmall"), { color: colors.onSurfaceVariant }]}>
            {author}
          </Text>
        ) : null}
      </View>
      <Text
        style={[
          typeStyle("titleSmall"),
          { color: isIncome ? colors.success : colors.error },
        ]}
      >
        {isIncome ? "+" : "−"}
        {formatMoney(movement.monto, currency, locale)}
      </Text>
    </Pressable>
  );
}

export function MovementList({
  days,
  currency,
  locale,
  showAuthor = false,
  onSelect,
  emptyTitle,
  emptyDescription,
  emptyAction,
}: {
  days: MovementDay[];
  currency: string;
  locale: string;
  showAuthor?: boolean;
  onSelect?: (movement: Movement) => void;
  emptyTitle: string;
  emptyDescription: string;
  emptyAction?: ReactNode;
}) {
  const { t } = useI18n();
  const { colors } = useTheme();

  if (days.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} action={emptyAction} />;
  }

  return (
    <View accessibilityRole="list" style={styles.root}>
      {days.map((day) => (
        <View key={day.fecha} style={styles.day}>
          <View style={[styles.dayHeader, { borderBottomColor: colors.outlineVariant }]}>
            <Text style={[typeStyle("titleSmall"), { color: colors.onSurface }]}>
              {formatDayHeading(day.fecha, locale)}
            </Text>
            <Text style={[typeStyle("labelMedium"), { color: colors.onSurfaceVariant }]}>
              {t("finance.history.dayTotal")}:{" "}
              {formatMoney(day.totals.balance, currency, locale)}
            </Text>
          </View>
          {day.movements.map((movement) => (
            <MovementRow
              key={movement.id}
              movement={movement}
              currency={currency}
              locale={locale}
              showAuthor={showAuthor}
              onSelect={onSelect}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: spacing[4],
  },
  day: {
    gap: spacing[2],
  },
  dayHeader: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing[2],
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingBottom: spacing[1],
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[3],
    paddingVertical: spacing[2],
  },
  iconWrap: {
    width: spacing[8],
    height: spacing[8],
    borderRadius: shape.full,
    alignItems: "center",
    justifyContent: "center",
  },
  copy: {
    flex: 1,
    gap: spacing[0],
  },
});