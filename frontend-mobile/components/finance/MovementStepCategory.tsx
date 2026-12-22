import { Plus, Settings } from "lucide-react-native";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useI18n } from "../providers/LocaleProvider";
import { useTheme } from "../providers/ThemeProvider";
import { Button, Card, ErrorMessage, Loading, Tabs } from "../ui";
import { errorDescriptorText, type ErrorDescriptor } from "../../lib/errors";
import { iconSize, shape, spacing, touchTarget } from "../../lib/generated/tokens";
import type { Category, MovementType } from "../../lib/types";
import { typeStyle } from "../../lib/ui-styles";
import { CategoryGrid } from "./CategoryGrid";

function StepActionButton({
  label,
  icon,
  onPress,
}: {
  label: string;
  icon: ReactNode;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.action,
        {
          borderColor: colors.outline,
          backgroundColor: pressed ? colors.surfaceContainerHigh : colors.surface,
          opacity: pressed ? 0.82 : 1,
        },
      ]}
    >
      {icon}
      <Text style={[typeStyle("labelLarge"), { color: colors.primary }]}>{label}</Text>
    </Pressable>
  );
}

export interface MovementStepCategoryProps {
  tipo: MovementType;
  categories: Category[];
  loading: boolean;
  error: ErrorDescriptor | null;
  selectedId: string | null;
  readOnly: boolean;
  showContinue: boolean;
  isAdmin?: boolean;
  onCreateCategory?: () => void;
  onOpenSettings?: () => void;
  onTipoChange: (next: string) => void;
  onSelect: (categoryId: string) => void;
  onRetry: () => void;
  onContinue: () => void;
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
  isAdmin = false,
  onCreateCategory,
  onOpenSettings,
  onTipoChange,
  onSelect,
  onRetry,
  onContinue,
}: MovementStepCategoryProps) {
  const { t } = useI18n();
  const { colors } = useTheme();
  const visibleCategories = categories.filter((category) => category.tipo === tipo);
  const showAdminActions = isAdmin && !readOnly;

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
        <>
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

          {showAdminActions && (onCreateCategory || onOpenSettings) ? (
            <View style={styles.actions}>
              {onCreateCategory ? (
                <StepActionButton
                  label={t("finance.categories.create")}
                  icon={<Plus color={colors.primary} size={iconSize.sm} />}
                  onPress={onCreateCategory}
                />
              ) : null}
              {onOpenSettings ? (
                <StepActionButton
                  label={t("finance.categories.settings")}
                  icon={<Settings color={colors.primary} size={iconSize.sm} />}
                  onPress={onOpenSettings}
                />
              ) : null}
            </View>
          ) : null}
        </>
      ) : null}

      {showContinue ? (
        <Button title={t("finance.new.continue")} onPress={onContinue} disabled={!selectedId} />
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  disabled: {
    opacity: 0.6,
  },
  actions: {
    marginTop: spacing[4],
    flexDirection: "column",
    gap: spacing[2],
  },
  action: {
    alignSelf: "stretch",
    minHeight: touchTarget.min,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing[2],
    borderWidth: 1,
    borderRadius: shape.full,
    paddingHorizontal: spacing[4],
  },
});
