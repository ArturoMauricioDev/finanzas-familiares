import { StyleSheet, Text, View } from "react-native";

import { useI18n } from "../providers/LocaleProvider";
import { useTheme } from "../providers/ThemeProvider";
import { Button, Card, ErrorMessage, Loading, Tabs } from "../ui";
import { errorDescriptorText, type ErrorDescriptor } from "../../lib/errors";
import type { Category, MovementType } from "../../lib/types";
import { typeStyle } from "../../lib/ui-styles";
import { CategoryGrid } from "./CategoryGrid";

export interface MovementStepCategoryProps {
  tipo: MovementType;
  categories: Category[];
  loading: boolean;
  error: ErrorDescriptor | null;
  selectedId: string | null;
  readOnly: boolean;
  showContinue: boolean;
  onTipoChange: (next: string) => void;
  onSelect: (categoryId: string) => void;
  onRetry: () => void;
  onContinue: () => void;
  onCancel?: () => void;
}

/**
 * Step 1 of the movement wizard: type tabs above the category grid. Picking a
 * category selects it and advances to the details step.
 */
export function MovementStepCategory({
  tipo,
  categories,
  loading,
  error,
  selectedId,
  readOnly,
  showContinue,
  onTipoChange,
  onSelect,
  onRetry,
  onContinue,
  onCancel,
}: MovementStepCategoryProps) {
  const { t } = useI18n();
  const { colors } = useTheme();
  const visibleCategories = categories.filter((category) => category.tipo === tipo);

  return (
    <Card>
      <Text
        accessibilityRole="header"
        style={[typeStyle("titleLarge"), { color: colors.onSurface }]}
      >
        {t("finance.new.steps.category")}
      </Text>

      <Tabs
        items={[
          { id: "expense", label: t("finance.tabs.expense") },
          { id: "income", label: t("finance.tabs.income") },
        ]}
        value={tipo}
        onChange={readOnly ? undefined : onTipoChange}
      >
        <Text style={[typeStyle("bodyMedium"), { color: colors.onSurfaceVariant }]}>
          {t("finance.tabs.label")}
        </Text>
      </Tabs>

      {loading ? <Loading message={t("app.loading")} /> : null}

      {error ? (
        <ErrorMessage
          message={errorDescriptorText(error, t, t("errors.status.0"))}
          action={
            <Button title={t("common.retry")} variant="text" onPress={onRetry} />
          }
        />
      ) : null}

      {!loading && !error ? (
        <View
          pointerEvents={readOnly ? "none" : "auto"}
          style={readOnly ? styles.disabled : undefined}
        >
          <CategoryGrid
            categories={visibleCategories}
            selectedId={selectedId}
            onSelect={onSelect}
            label={t("finance.new.chooseCategory")}
            emptyLabel={t("finance.categories.empty")}
          />
        </View>
      ) : null}

      {showContinue ? (
        <Button title={t("finance.new.continue")} onPress={onContinue} disabled={!selectedId} />
      ) : null}

      {onCancel ? <Button title={t("common.cancel")} variant="text" onPress={onCancel} /> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  disabled: {
    opacity: 0.6,
  },
});