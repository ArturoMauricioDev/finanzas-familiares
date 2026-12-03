import { Check, Tag } from "lucide-react-native";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useI18n } from "../providers/LocaleProvider";
import { useTheme } from "../providers/ThemeProvider";
import { Button, Field } from "../ui";
import { api } from "../../lib/api";
import { readProductsCache, writeProductsCache } from "../../lib/finance/cache";
import { iconSize, shape, spacing, touchTarget } from "../../lib/generated/tokens";
import { getSession } from "../../lib/session";
import type { Product } from "../../lib/types";
import { typeStyle } from "../../lib/ui-styles";

function normalize(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

export interface ProductFieldProps {
  categoryId: string | null;
  value: string;
  onChange: (value: string) => void;
  onPick?: (product: Product) => void;
  disabled?: boolean;
}

/**
 * Optional product input for expenses. Suggests products already used in the
 * chosen category so the same product is reused instead of duplicated.
 */
export function ProductField({
  categoryId,
  value,
  onChange,
  onPick,
  disabled = false,
}: ProductFieldProps) {
  const { t } = useI18n();
  const { colors } = useTheme();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    if (!categoryId) {
      setProducts([]);
      return;
    }
    setLoading(true);
    setFailed(false);
    const session = await getSession();
    const userId = session?.user.id ?? null;
    try {
      const data = await api.listProducts(categoryId);
      setProducts(data.items);
      if (userId) await writeProductsCache(userId, categoryId, data.items);
    } catch {
      const cached = userId ? await readProductsCache(userId, categoryId) : null;
      if (cached && cached.length > 0) {
        setProducts(cached);
      } else {
        setFailed(true);
        setProducts([]);
      }
    } finally {
      setLoading(false);
    }
  }, [categoryId]);

  useEffect(() => {
    void load();
  }, [load]);

  const typed = normalize(value);
  const suggestions = useMemo(() => {
    if (!typed) return products.slice(0, 6);
    return products.filter((product) => normalize(product.nombre).includes(typed)).slice(0, 6);
  }, [products, typed]);

  const exactMatch = useMemo(
    () => products.find((product) => normalize(product.nombre) === typed) ?? null,
    [products, typed],
  );

  return (
    <View style={styles.root}>
      <Field
        label={t("finance.new.product")}
        placeholder={t("finance.new.productPlaceholder")}
        value={value}
        maxLength={80}
        editable={!disabled && Boolean(categoryId)}
        hint={!categoryId ? t("finance.new.chooseCategory") : undefined}
        onChangeText={onChange}
      />

      {exactMatch ? (
        <View
          accessible
          accessibilityLiveRegion="polite"
          style={styles.reuseRow}
        >
          <Check color={colors.success} size={iconSize.sm} />
          <Text style={[typeStyle("bodySmall"), styles.reuseText, { color: colors.onSurfaceVariant }]}>
            {t("finance.new.productReuse")}
          </Text>
        </View>
      ) : null}

      {!exactMatch && suggestions.length > 0 ? (
        <View style={styles.suggestions}>
          <Text style={[typeStyle("labelSmall"), { color: colors.onSurfaceVariant }]}>
            {t("finance.new.productSuggestions")}
          </Text>
          <View style={styles.chips}>
            {suggestions.map((product) => (
              <Pressable
                key={product.id}
                accessibilityRole="button"
                accessibilityLabel={product.nombre}
                disabled={disabled}
                onPress={() => {
                  onChange(product.nombre);
                  onPick?.(product);
                }}
                style={({ pressed }) => [
                  styles.chip,
                  {
                    borderColor: colors.outlineVariant,
                    backgroundColor: pressed ? colors.surfaceContainerHigh : colors.surface,
                    opacity: disabled ? 0.5 : 1,
                  },
                ]}
              >
                <Tag color={colors.onSurfaceVariant} size={iconSize.sm} />
                <Text style={[typeStyle("labelMedium"), { color: colors.onSurface }]}>
                  {product.nombre}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}

      {failed ? (
        <Button title={t("common.retry")} variant="text" onPress={() => void load()} />
      ) : null}

      {loading ? (
        <Text style={[typeStyle("bodySmall"), { color: colors.onSurfaceVariant }]}>
          {t("app.loading")}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: spacing[2],
  },
  reuseRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[1],
  },
  reuseText: {
    flex: 1,
  },
  suggestions: {
    gap: spacing[1],
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing[2],
  },
  chip: {
    minHeight: touchTarget.min,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[1],
    borderWidth: 1,
    borderRadius: shape.full,
    paddingHorizontal: spacing[3],
  },
});