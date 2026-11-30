import { Calendar, ChevronLeft, ChevronRight } from "lucide-react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useI18n } from "../providers/LocaleProvider";
import { useTheme } from "../providers/ThemeProvider";
import {
  Button,
  Card,
  Dialog,
  ErrorMessage,
  Field,
  IconButton,
  Loading,
  SuccessMessage,
  Tabs,
} from "../ui";
import { ApiError, api } from "../../lib/api";
import { track } from "../../lib/analytics";
import {
  errorDescriptorText,
  toErrorDescriptor,
  type ErrorDescriptor,
} from "../../lib/errors";
import {
  buildMonthMatrix,
  formatFullDate,
  formatShortDate,
  isFutureDate,
  parseISODate,
  todayISO,
  weekdayLabels,
  type CalendarCell,
} from "../../lib/finance/dates";
import { isOnline } from "../../lib/finance/connectivity";
import { enqueue } from "../../lib/finance/offline-queue";
import {
  evaluateExpression,
  hasPendingOperation,
  isAmountValid,
  toApiAmount,
} from "../../lib/finance/money";
import { iconSize, shape, spacing, touchTarget } from "../../lib/generated/tokens";
import { getSession } from "../../lib/session";
import type { Category, Movement, MovementInput, MovementType } from "../../lib/types";
import { typeStyle } from "../../lib/ui-styles";
import { AmountKeypad } from "./AmountKeypad";
import { CategoryGrid } from "./CategoryGrid";
import { ProductField } from "./ProductField";

export interface MovementFormProps {
  currency: string;
  locale?: string;
  initial?: Movement | null;
  readOnly?: boolean;
  onSaved?: (movement: Movement) => void;
  onDone?: () => void;
  onCancel?: () => void;
}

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

export function MovementForm({ currency, locale, onSaved, onDone }: MovementFormProps) {
  const { t, formatLocale } = useI18n();
  const { colors } = useTheme();
  const resolvedLocale = locale ?? formatLocale;

  const [tipo, setTipo] = useState<MovementType>("expense");
  const [categories, setCategories] = useState<Category[]>([]);
  const [loadingCategories, setLoadingCategories] = useState(true);
  const [categoriesError, setCategoriesError] = useState<ErrorDescriptor | null>(null);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [expression, setExpression] = useState("");
  const [fecha, setFecha] = useState(todayISO());
  const [dateOpen, setDateOpen] = useState(false);
  const [product, setProduct] = useState("");
  const [note, setNote] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [duplicateOpen, setDuplicateOpen] = useState(false);

  const loadCategories = useCallback(async (nextTipo: MovementType) => {
    setLoadingCategories(true);
    setCategoriesError(null);
    try {
      const response = await api.listCategories({ tipo: nextTipo });
      setCategories(response.items);
    } catch (err) {
      setCategoriesError(toErrorDescriptor(err));
      setCategories([]);
    } finally {
      setLoadingCategories(false);
    }
  }, []);

  useEffect(() => {
    void loadCategories(tipo);
  }, [loadCategories, tipo]);

  const selectedCategory = categories.find((category) => category.id === selectedCategoryId);
  const amountValue = evaluateExpression(expression);
  const amountValid = isAmountValid(amountValue);
  const pendingOperation = hasPendingOperation(expression);
  const isToday = fecha === todayISO();
  const dateLabel = isToday
    ? t("finance.new.today")
    : formatShortDate(fecha, resolvedLocale);

  const validate = (): string | null => {
    if (!selectedCategoryId) return t("finance.new.validation.category");
    if (isFutureDate(fecha)) return t("finance.new.validation.future");
    if (!amountValid) return t("finance.new.validation.positive");
    return null;
  };

  const handleConfirmAmount = () => {
    if (pendingOperation) return;
    if (!amountValid) {
      setFieldError(t("finance.new.validation.positive"));
      return;
    }
    setFieldError(null);
  };

  const save = async (allowDuplicate: boolean) => {
    const validation = validate();
    if (validation) {
      setFieldError(validation);
      return;
    }

    setFieldError(null);
    setSaveError(null);
    setSavedMessage(null);
    setSaving(true);
    try {
      let productId: string | null = null;
      const trimmedProduct = product.trim();
      if (tipo === "expense" && trimmedProduct && selectedCategoryId) {
        const created = await api.createProduct(selectedCategoryId, trimmedProduct);
        productId = created.id;
      }

      const movement = await api.createMovement({
        tipo,
        monto: toApiAmount(amountValue),
        category_id: selectedCategoryId as string,
        product_id: productId,
        fecha,
        nota: note.trim() || null,
        allow_duplicate: allowDuplicate || undefined,
      });

      setDuplicateOpen(false);
      setSavedMessage(t("finance.new.saved"));
      onSaved?.(movement);
    } catch (err) {
      const duplicate =
        err instanceof ApiError &&
        (err.code === "duplicate_movement" ||
          err.messageKey === "errors.details.duplicateMovement");
      if (duplicate) {
        setDuplicateOpen(true);
      } else {
        setSaveError(
          errorDescriptorText(toErrorDescriptor(err), t, t("errors.status.0")),
        );
      }
    } finally {
      setSaving(false);
    }
  };

  const changeTipo = (next: string) => {
    const nextTipo = next as MovementType;
    if (nextTipo === tipo) return;
    setTipo(nextTipo);
    setSelectedCategoryId(null);
    setExpression("");
    setFieldError(null);
    setSaveError(null);
    setSavedMessage(null);
    if (nextTipo === "income") setProduct("");
  };

  return (
    <View style={styles.root}>
      <Tabs
        items={[
          { id: "expense", label: t("finance.tabs.expense") },
          { id: "income", label: t("finance.tabs.income") },
        ]}
        value={tipo}
        onChange={changeTipo}
      >
        <Text style={[typeStyle("bodyMedium"), { color: colors.onSurfaceVariant }]}>
          {t("finance.tabs.label")}
        </Text>
      </Tabs>

      <View style={styles.section}>
        <Text style={[typeStyle("titleMedium"), { color: colors.onSurface }]}>
          {t("finance.new.chooseCategory")}
        </Text>

        {loadingCategories ? <Loading message={t("app.loading")} /> : null}

        {categoriesError ? (
          <ErrorMessage
            message={errorDescriptorText(categoriesError, t, t("errors.status.0"))}
            action={
              <Button
                title={t("common.retry")}
                variant="text"
                onPress={() => void loadCategories(tipo)}
              />
            }
          />
        ) : null}

        {!loadingCategories && !categoriesError ? (
          <CategoryGrid
            categories={categories}
            selectedId={selectedCategoryId}
            onSelect={setSelectedCategoryId}
            label={t("finance.new.chooseCategory")}
            emptyLabel={t("finance.categories.empty")}
          />
        ) : null}
      </View>

      {selectedCategory ? (
        <Card>
          <View style={styles.amountHeader}>
            <Text style={[typeStyle("titleMedium"), { color: colors.onSurface }]}>
              {t("finance.new.amount")}
            </Text>
            <Text style={[typeStyle("bodySmall"), { color: colors.onSurfaceVariant }]}>
              {selectedCategory.nombre}
            </Text>
          </View>

          <AmountKeypad
            expression={expression}
            onChange={setExpression}
            onConfirm={handleConfirmAmount}
            currency={currency}
            locale={resolvedLocale}
            label={t("finance.new.calculator.label")}
            equalsLabel={t("finance.new.calculator.equals")}
            confirmLabel={t("finance.new.calculator.confirm")}
            clearLabel={t("finance.new.calculator.clear")}
            disabled={saving}
            confirmDisabled={!amountValid}
          />

          {fieldError ? <ErrorMessage message={fieldError} /> : null}

          <Button
            title={`${t("finance.new.date")}: ${dateLabel}`}
            variant="secondary"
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
            <Field
              label={t("finance.new.product")}
              placeholder={t("finance.new.productPlaceholder")}
              value={product}
              maxLength={80}
              onChangeText={setProduct}
            />
          ) : null}

          <Field
            label={t("finance.new.note")}
            placeholder={t("finance.new.notePlaceholder")}
            value={note}
            maxLength={280}
            onChangeText={setNote}
          />

          {saveError ? <ErrorMessage message={saveError} /> : null}
          {savedMessage ? <SuccessMessage message={savedMessage} /> : null}

          <Button
            title={t("finance.new.save")}
            loading={saving}
            disabled={saving}
            onPress={() => void save(false)}
          />

          {savedMessage && onDone ? (
            <Button
              title={t("finance.home.seeAll")}
              variant="secondary"
              onPress={onDone}
            />
          ) : null}
        </Card>
      ) : null}

      <DatePickerDialog
        open={dateOpen}
        fecha={fecha}
        locale={resolvedLocale}
        onSelect={setFecha}
        onClose={() => setDateOpen(false)}
      />

      <Dialog
        open={duplicateOpen}
        title={t("finance.new.duplicate.title")}
        onClose={() => setDuplicateOpen(false)}
        closeLabel={t("finance.new.duplicate.cancel")}
      >
        <Text style={[typeStyle("bodyMedium"), { color: colors.onSurfaceVariant }]}>
          {t("finance.new.duplicate.body")}
        </Text>
        <Button
          title={t("finance.new.duplicate.continue")}
          loading={saving}
          disabled={saving}
          onPress={() => void save(true)}
        />
      </Dialog>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: spacing[4],
  },
  section: {
    gap: spacing[3],
  },
  amountHeader: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing[2],
  },
  dateHint: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[1],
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