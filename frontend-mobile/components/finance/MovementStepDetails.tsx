import { Calendar, ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useI18n } from "../providers/LocaleProvider";
import { useTheme } from "../providers/ThemeProvider";
import { Button, Card, Dialog, Field, IconButton } from "../ui";
import {
  buildMonthMatrix,
  formatFullDate,
  formatShortDate,
  parseISODate,
  todayISO,
  weekdayLabels,
  type CalendarCell,
} from "../../lib/finance/dates";
import { iconSize, shape, spacing, touchTarget } from "../../lib/generated/tokens";
import type { MovementType, Product } from "../../lib/types";
import { typeStyle } from "../../lib/ui-styles";
import { ProductField } from "./ProductField";

function DatePickerDialog({
  open,
  fecha,
  locale,
  onSelect,
  onClose,
}: {
  open: boolean;
  fecha: string;
  locale: string;
  onSelect: (fecha: string) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const { colors } = useTheme();
  const today = todayISO();
  const todayDate = parseISODate(today);
  const [cursor, setCursor] = useState(() => {
    const date = parseISODate(fecha);
    return { year: date.getFullYear(), month: date.getMonth() };
  });

  useEffect(() => {
    if (!open) return;
    const date = parseISODate(fecha);
    setCursor({ year: date.getFullYear(), month: date.getMonth() });
  }, [open, fecha]);

  const weeks = useMemo(() => {
    const cells = buildMonthMatrix(cursor.year, cursor.month);
    const rows: CalendarCell[][] = [];
    for (let index = 0; index < cells.length; index += 7) {
      const row = cells.slice(index, index + 7);
      while (row.length < 7) row.push({ iso: null, day: null });
      rows.push(row);
    }
    return rows;
  }, [cursor.month, cursor.year]);

  const headers = useMemo(() => weekdayLabels(locale), [locale]);
  const monthLabel = useMemo(
    () =>
      new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }).format(
        new Date(cursor.year, cursor.month, 1),
      ),
    [cursor.month, cursor.year, locale],
  );

  const currentIndex = todayDate.getFullYear() * 12 + todayDate.getMonth();
  const cursorIndex = cursor.year * 12 + cursor.month;
  const canGoNext = cursorIndex < currentIndex;

  const shiftMonth = (delta: number) => {
    setCursor((prev) => {
      const index = prev.year * 12 + prev.month + delta;
      return { year: Math.floor(index / 12), month: index % 12 };
    });
  };

  return (
    <Dialog
      open={open}
      title={t("finance.new.date")}
      onClose={onClose}
      closeLabel={t("common.cancel")}
    >
      <View style={styles.calendarHeader}>
        <IconButton
          label={t("finance.new.previousMonth")}
          onPress={() => shiftMonth(-1)}
          tone="primary"
        >
          <ChevronLeft color={colors.primary} size={iconSize.md} />
        </IconButton>
        <Text style={[typeStyle("titleMedium"), styles.monthLabel, { color: colors.onSurface }]}>
          {monthLabel}
        </Text>
        <IconButton
          label={t("finance.new.nextMonth")}
          onPress={() => shiftMonth(1)}
          disabled={!canGoNext}
          tone="primary"
        >
          <ChevronRight color={colors.primary} size={iconSize.md} />
        </IconButton>
      </View>

      <View style={styles.weekRow} accessible={false}>
        {headers.map((header, index) => (
          <Text
            key={`${header}-${index}`}
            style={[typeStyle("labelSmall"), styles.weekday, { color: colors.onSurfaceVariant }]}
          >
            {header}
          </Text>
        ))}
      </View>

      {weeks.map((week, weekIndex) => (
        <View key={`week-${weekIndex}`} style={styles.weekRow}>
          {week.map((cell, cellIndex) => {
            if (!cell.iso) {
              return <View key={`blank-${weekIndex}-${cellIndex}`} style={styles.dayCell} />;
            }
            const disabled = cell.iso > today;
            const selected = cell.iso === fecha;
            return (
              <Pressable
                key={cell.iso}
                accessibilityRole="button"
                accessibilityLabel={formatFullDate(cell.iso, locale)}
                accessibilityState={{ selected, disabled }}
                disabled={disabled}
                onPress={() => {
                  onSelect(cell.iso as string);
                  onClose();
                }}
                style={[
                  styles.dayCell,
                  {
                    backgroundColor: selected ? colors.primaryContainer : "transparent",
                    borderColor: selected ? colors.primary : "transparent",
                    opacity: disabled ? 0.35 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    typeStyle("bodyMedium"),
                    { color: selected ? colors.onPrimaryContainer : colors.onSurface },
                  ]}
                >
                  {cell.day}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ))}
    </Dialog>
  );
}

export interface MovementStepDetailsProps {
  tipo: MovementType;
  categoryId: string | null;
  fecha: string;
  productName: string;
  nota: string;
  locale: string;
  readOnly: boolean;
  error: string | null;
  onFechaChange: (value: string) => void;
  onProductChange: (value: string) => void;
  onPickProduct: (product: Product | null) => void;
  onNotaChange: (value: string) => void;
  onBack: () => void;
  onContinue: () => void;
}

/**
 * Step 2 of the movement wizard: date, optional product (expenses only) and a
 * multiline description that starts collapsed and keeps its text when folded.
 */
export function MovementStepDetails({
  tipo,
  categoryId,
  fecha,
  productName,
  nota,
  locale,
  readOnly,
  error,
  onFechaChange,
  onProductChange,
  onPickProduct,
  onNotaChange,
  onBack,
  onContinue,
}: MovementStepDetailsProps) {
  const { t } = useI18n();
  const { colors } = useTheme();
  const [dateOpen, setDateOpen] = useState(false);
  const [descriptionOpen, setDescriptionOpen] = useState(false);
  const isToday = fecha === todayISO();
  const dateLabel = isToday ? t("finance.new.today") : formatShortDate(fecha, locale);

  return (
    <Card>
      <Text
        accessibilityRole="header"
        style={[typeStyle("titleLarge"), { color: colors.onSurface }]}
      >
        {t("finance.new.steps.details")}
      </Text>

      <Button
        title={`${t("finance.new.date")}: ${dateLabel}`}
        variant="secondary"
        disabled={readOnly}
        onPress={() => setDateOpen(true)}
        accessibilityLabel={`${t("finance.new.date")}: ${dateLabel}`}
      />
      <View style={styles.dateHint}>
        <Calendar color={colors.onSurfaceVariant} size={iconSize.sm} />
        <Text style={[typeStyle("bodySmall"), { color: colors.onSurfaceVariant }]}>
          {t("finance.new.chooseDate")}
        </Text>
      </View>

      {tipo === "expense" ? (
        <ProductField
          categoryId={categoryId}
          value={productName}
          disabled={readOnly}
          onChange={onProductChange}
          onPick={onPickProduct}
        />
      ) : null}

      {descriptionOpen ? (
        <View style={styles.description}>
          <View style={styles.descriptionHeader}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("finance.new.description.collapse")}
              accessibilityState={{ expanded: true }}
              onPress={() => setDescriptionOpen(false)}
              style={styles.chevronButton}
            >
              <ChevronUp color={colors.onSurfaceVariant} size={iconSize.md} />
            </Pressable>
          </View>
          <Field
            label={t("finance.new.note")}
            placeholder={t("finance.new.notePlaceholder")}
            value={nota}
            maxLength={280}
            multiline
            numberOfLines={3}
            editable={!readOnly}
            onChangeText={onNotaChange}
          />
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("finance.new.description.expand")}
          accessibilityState={{ expanded: false }}
          onPress={() => setDescriptionOpen(true)}
          style={[styles.collapsedDescription, { borderColor: colors.outline }]}
        >
          <Text style={[typeStyle("labelLarge"), styles.collapsedLabel, { color: colors.onSurface }]}>
            {t("finance.new.note")}
          </Text>
          <ChevronDown color={colors.onSurfaceVariant} size={iconSize.md} />
        </Pressable>
      )}

      {error ? (
        <Text accessibilityRole="alert" style={[typeStyle("bodySmall"), { color: colors.error }]}>
          {error}
        </Text>
      ) : null}

      <Button title={t("finance.new.continue")} onPress={onContinue} />
      <Button title={t("finance.new.back")} variant="text" onPress={onBack} />

      <DatePickerDialog
        open={dateOpen}
        fecha={fecha}
        locale={locale}
        onSelect={onFechaChange}
        onClose={() => setDateOpen(false)}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  dateHint: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[1],
  },
  description: {
    gap: spacing[2],
  },
  descriptionHeader: {
    flexDirection: "row",
    justifyContent: "flex-end",
  },
  chevronButton: {
    minHeight: touchTarget.min,
    minWidth: touchTarget.min,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: shape.full,
  },
  collapsedDescription: {
    minHeight: touchTarget.min,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing[2],
    borderWidth: 1,
    borderRadius: shape.sm,
    paddingHorizontal: spacing[3],
  },
  collapsedLabel: {
    flex: 1,
  },
  calendarHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing[2],
  },
  monthLabel: {
    flex: 1,
    textAlign: "center",
    textTransform: "capitalize",
  },
  weekRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  weekday: {
    flex: 1,
    textAlign: "center",
  },
  dayCell: {
    flex: 1,
    minHeight: touchTarget.min,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: shape.full,
    borderWidth: 1,
  },
});