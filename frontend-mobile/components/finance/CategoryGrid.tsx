import { Pressable, StyleSheet, Text, View } from "react-native";

import { useTheme } from "../providers/ThemeProvider";
import { iconSize, shape, spacing, touchTarget } from "../../lib/generated/tokens";
import { getCategoryIcon, getColorRoleTokens } from "../../lib/finance/categories";
import type { Category } from "../../lib/types";
import { typeStyle } from "../../lib/ui-styles";

export function CategoryGrid({
  categories,
  selectedId,
  onSelect,
  label,
  emptyLabel,
}: {
  categories: Category[];
  selectedId: string | null;
  onSelect: (categoryId: string) => void;
  label: string;
  emptyLabel?: string;
}) {
  const { colors } = useTheme();
  const isEmpty = categories.length === 0;

  if (isEmpty && emptyLabel) {
    return (
      <Text style={[typeStyle("bodyMedium"), styles.empty, { color: colors.onSurfaceVariant }]}>
        {emptyLabel}
      </Text>
    );
  }

  return (
    <View style={styles.container}>
      <View accessibilityRole="group" accessibilityLabel={label} style={styles.grid}>
        {categories.map((category) => {
          const Icon = getCategoryIcon(category.icono);
          const role = getColorRoleTokens(category.color_rol);
          const selected = category.id === selectedId;
          return (
            <Pressable
              key={category.id}
              accessibilityRole="button"
              accessibilityLabel={category.nombre}
              accessibilityState={{ selected }}
              onPress={() => onSelect(category.id)}
              style={({ pressed }) => [
                styles.item,
                {
                  borderColor: selected ? colors.primary : colors.outlineVariant,
                  backgroundColor: selected
                    ? colors.primaryContainer
                    : pressed
                      ? colors.surfaceContainerHigh
                      : colors.surface,
                },
              ]}
            >
              <View
                style={[
                  styles.iconWrap,
                  {
                    backgroundColor: selected
                      ? colors.surface
                      : colors[role.background],
                  },
                ]}
              >
                <Icon
                  color={selected ? colors.onPrimaryContainer : colors[role.foreground]}
                  size={iconSize.md}
                />
              </View>
              <Text
                numberOfLines={1}
                ellipsizeMode="tail"
                accessibilityLabel={category.nombre}
                style={[
                  typeStyle("labelLarge"),
                  styles.name,
                  { color: selected ? colors.onPrimaryContainer : colors.onSurface },
                ]}
              >
                {category.nombre}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[2],
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing[2],
  },
  item: {
    flexBasis: "47%",
    flexGrow: 1,
    minHeight: touchTarget.min,
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing[2],
    borderWidth: 1,
    borderRadius: shape.md,
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
  },
  iconWrap: {
    width: touchTarget.min,
    height: touchTarget.min,
    borderRadius: shape.full,
    alignItems: "center",
    justifyContent: "center",
  },
  name: {
    width: "100%",
    textAlign: "center",
  },
  empty: {
    textAlign: "center",
    paddingVertical: spacing[4],
  },
});
