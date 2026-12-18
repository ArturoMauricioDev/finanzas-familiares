import { Check, Plus } from "lucide-react-native";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useI18n } from "../providers/LocaleProvider";
import { useTheme } from "../providers/ThemeProvider";
import {
  Badge,
  Button,
  Card,
  Dialog,
  ErrorMessage,
  Field,
  Loading,
  SuccessMessage,
  Tabs,
} from "../ui";
import { api } from "../../lib/api";
import {
  errorDescriptorText,
  toErrorDescriptor,
  type ErrorDescriptor,
} from "../../lib/errors";
import { invalidateCategories } from "../../lib/finance/context";
import { getSession } from "../../lib/session";
import {
  categoryIcons,
  colorRoleTokens,
  getCategoryIcon,
  getColorRoleTokens,
} from "../../lib/finance/categories";
import { iconSize, shape, spacing, touchTarget } from "../../lib/generated/tokens";
import type { Category, MovementType } from "../../lib/types";
import { typeStyle } from "../../lib/ui-styles";

const ICON_KEYS = Object.keys(categoryIcons);
const COLOR_KEYS = Object.keys(colorRoleTokens);

function IconPicker({
  value,
  onChange,
  label,
  labels,
  disabled,
}: {
  value: string;
  onChange: (icon: string) => void;
  label: string;
  labels: Record<string, string>;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.picker}>
      <Text style={[typeStyle("labelLarge"), { color: colors.onSurface }]}>{label}</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.pickerGrid}>
        {ICON_KEYS.map((icon) => {
          const Icon = getCategoryIcon(icon);
          const selected = icon === value;
          return (
            <Pressable
              key={icon}
              accessibilityRole="button"
              accessibilityLabel={labels[icon] ?? icon}
              accessibilityState={{ selected, disabled: Boolean(disabled) }}
              disabled={disabled}
              onPress={() => onChange(icon)}
              style={[
                styles.iconCell,
                {
                  borderColor: selected ? colors.primary : colors.outlineVariant,
                  backgroundColor: selected ? colors.primaryContainer : colors.surface,
                },
              ]}
            >
              <Icon
                color={selected ? colors.onPrimaryContainer : colors.onSurfaceVariant}
                size={iconSize.md}
              />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function ColorPicker({
  value,
  onChange,
  label,
  labels,
  disabled,
}: {
  value: string;
  onChange: (color: string) => void;
  label: string;
  labels: Record<string, string>;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.picker}>
      <Text style={[typeStyle("labelLarge"), { color: colors.onSurface }]}>{label}</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.colorGrid}>
        {COLOR_KEYS.map((color) => {
          const selected = color === value;
          const role = getColorRoleTokens(color);
          return (
            <Pressable
              key={color}
              accessibilityRole="button"
              accessibilityLabel={labels[color] ?? color}
              accessibilityState={{ selected, disabled: Boolean(disabled) }}
              disabled={disabled}
              onPress={() => onChange(color)}
              style={[
                styles.colorCell,
                { borderColor: selected ? colors.primary : colors.outlineVariant },
              ]}
            >
              <View style={[styles.swatch, { backgroundColor: colors[role.background] }]} />
              <Text style={[typeStyle("labelMedium"), { color: colors.onSurface }]}>
                {labels[color] ?? color}
              </Text>
              {selected ? <Check color={colors.primary} size={iconSize.sm} /> : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function CategoryManager() {
  const { t } = useI18n();
  const { colors } = useTheme();

  const [tipo, setTipo] = useState<MovementType>("expense");
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ErrorDescriptor | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newIcon, setNewIcon] = useState("tag");
  const [newColor, setNewColor] = useState("primary");
  const [formError, setFormError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const [renameTarget, setRenameTarget] = useState<Category | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [savingRename, setSavingRename] = useState(false);

  const [archiveTarget, setArchiveTarget] = useState<Category | null>(null);
  const [archiving, setArchiving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.listCategories({ includeArchived: true });
      setCategories(data.items);
    } catch (err) {
      setError(toErrorDescriptor(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const iconLabels = useMemo(
    () =>
      Object.fromEntries(ICON_KEYS.map((icon) => [icon, t(`finance.categories.icons.${icon}`)])) as
        Record<string, string>,
    [t],
  );

  const colorLabels = useMemo(
    () =>
      Object.fromEntries(
        COLOR_KEYS.map((color) => [color, t(`finance.categories.colors.${color}`)]),
      ) as Record<string, string>,
    [t],
  );

  const visible = useMemo(
    () =>
      categories
        .filter((category) => category.tipo === tipo)
        .sort((a, b) => Number(Boolean(a.archived_at)) - Number(Boolean(b.archived_at))),
    [categories, tipo],
  );

  const resetCreate = () => {
    setNewName("");
    setNewIcon("tag");
    setNewColor("primary");
    setFormError(null);
  };

  const create = async () => {
    setFormError(null);
    if (!newName.trim()) {
      setFormError(t("finance.new.validation.category"));
      return;
    }
    setCreating(true);
    try {
      const created = await api.createCategory({
        tipo,
        nombre: newName.trim(),
        icono: newIcon,
        color_rol: newColor,
      });
      const userId = (await getSession())?.user.id ?? null;
      await invalidateCategories(userId);
      setCategories((current) => [...current, created]);
      setCreateOpen(false);
      resetCreate();
      setMessage(t("finance.categories.created"));
    } catch (err) {
      setFormError(errorDescriptorText(toErrorDescriptor(err), t, ""));
    } finally {
      setCreating(false);
    }
  };

  const rename = async () => {
    if (!renameTarget || !renameValue.trim()) return;
    setSavingRename(true);
    setError(null);
    try {
      const updated = await api.updateCategory(renameTarget.id, { nombre: renameValue.trim() });
      const userId = (await getSession())?.user.id ?? null;
      await invalidateCategories(userId);
      setCategories((current) =>
        current.map((item) => (item.id === renameTarget.id ? { ...item, ...updated } : item)),
      );
      setRenameTarget(null);
      setMessage(t("finance.categories.updated"));
    } catch (err) {
      setError(toErrorDescriptor(err));
    } finally {
      setSavingRename(false);
    }
  };

  const archive = async () => {
    if (!archiveTarget) return;
    setArchiving(true);
    setError(null);
    try {
      const updated = await api.archiveCategory(archiveTarget.id);
      const userId = (await getSession())?.user.id ?? null;
      await invalidateCategories(userId);
      setCategories((current) =>
        current.map((item) => (item.id === archiveTarget.id ? { ...item, ...updated } : item)),
      );
      setArchiveTarget(null);
    } catch (err) {
      setError(toErrorDescriptor(err));
    } finally {
      setArchiving(false);
    }
  };

  return (
    <View style={styles.root}>
      <Card>
        <View style={styles.toolbar}>
          <Tabs
            items={[
              { id: "expense", label: t("finance.categories.expense") },
              { id: "income", label: t("finance.categories.income") },
            ]}
            value={tipo}
            onChange={(id) => setTipo(id === "income" ? "income" : "expense")}
          >
            <Text style={[typeStyle("bodySmall"), { color: colors.onSurfaceVariant }]}>
              {t("finance.tabs.label")}
            </Text>
          </Tabs>
          <Button
            title={t("finance.categories.create")}
            variant="tonal"
            onPress={() => setCreateOpen(true)}
          />
        </View>
      </Card>

      {error ? (
        <ErrorMessage
          message={errorDescriptorText(error, t, "")}
          action={<Button title={t("common.retry")} variant="text" onPress={() => void load()} />}
        />
      ) : null}

      <SuccessMessage message={message} />

      {loading ? <Loading message={t("app.loading")} /> : null}

      {!loading && visible.length === 0 ? (
        <Text style={[typeStyle("bodyMedium"), styles.empty, { color: colors.onSurfaceVariant }]}>
          {t("finance.categories.empty")}
        </Text>
      ) : null}

      {visible.length > 0 ? (
        <Card>
          <View style={styles.list}>
            {visible.map((category) => {
              const Icon = getCategoryIcon(category.icono);
              const role = getColorRoleTokens(category.color_rol);
              const archived = Boolean(category.archived_at);
              return (
                <View key={category.id} style={[styles.row, { borderColor: colors.outlineVariant }]}>
                  <View style={[styles.iconWrap, { backgroundColor: colors[role.background] }]}>
                    <Icon color={colors[role.foreground]} size={iconSize.sm} />
                  </View>
                  <View style={styles.rowCopy}>
                    <Text style={[typeStyle("bodyLarge"), { color: colors.onSurface }]}>
                      {category.nombre}
                    </Text>
                    <Text style={[typeStyle("bodySmall"), { color: colors.onSurfaceVariant }]}>
                      {t("finance.categories.products")}: {category.product_count}
                    </Text>
                    <View style={styles.badges}>
                      {category.seed_key ? (
                        <Badge label={t("finance.categories.seedBadge")} />
                      ) : null}
                      {archived ? (
                        <Badge label={t("finance.categories.archived")} tone="warning" />
                      ) : null}
                    </View>
                  </View>
                  {!archived ? (
                    <View style={styles.rowActions}>
                      <Button
                        title={t("finance.categories.rename")}
                        variant="text"
                        onPress={() => {
                          setRenameTarget(category);
                          setRenameValue(category.nombre);
                        }}
                      />
                      <Button
                        title={t("finance.categories.archive")}
                        variant="text"
                        onPress={() => setArchiveTarget(category)}
                      />
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        </Card>
      ) : null}

      <Dialog
        open={createOpen}
        title={t("finance.categories.create")}
        onClose={() => {
          setCreateOpen(false);
          resetCreate();
        }}
        closeLabel={t("common.cancel")}
      >
        <Field
          label={t("finance.categories.name")}
          value={newName}
          maxLength={40}
          error={formError ?? undefined}
          onChangeText={setNewName}
        />
        <IconPicker
          value={newIcon}
          onChange={setNewIcon}
          label={t("finance.categories.icon")}
          labels={iconLabels}
          disabled={creating}
        />
        <ColorPicker
          value={newColor}
          onChange={setNewColor}
          label={t("finance.categories.color")}
          labels={colorLabels}
          disabled={creating}
        />
        <Button
          title={t("finance.categories.save")}
          loading={creating}
          disabled={creating}
          onPress={() => void create()}
        />
      </Dialog>

      <Dialog
        open={Boolean(renameTarget)}
        title={t("finance.categories.rename")}
        onClose={() => setRenameTarget(null)}
        closeLabel={t("common.cancel")}
      >
        <Field
          label={t("finance.categories.name")}
          value={renameValue}
          maxLength={40}
          onChangeText={setRenameValue}
        />
        <Button
          title={t("common.save")}
          loading={savingRename}
          disabled={savingRename || !renameValue.trim()}
          onPress={() => void rename()}
        />
      </Dialog>

      <Dialog
        open={Boolean(archiveTarget)}
        title={t("finance.categories.archive")}
        onClose={() => setArchiveTarget(null)}
        closeLabel={t("common.cancel")}
      >
        <Text style={[typeStyle("bodyMedium"), { color: colors.onSurfaceVariant }]}>
          {t("finance.categories.archiveConfirm", { name: archiveTarget?.nombre ?? "" })}
        </Text>
        <Button
          title={t("finance.categories.archive")}
          variant="danger"
          loading={archiving}
          disabled={archiving}
          onPress={() => void archive()}
        />
      </Dialog>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: spacing[4],
  },
  toolbar: {
    gap: spacing[3],
  },
  list: {
    gap: spacing[1],
  },
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: spacing[3],
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: spacing[3],
  },
  rowCopy: {
    flex: 1,
    minWidth: "50%",
    gap: spacing[0],
  },
  rowActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[1],
  },
  badges: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing[1],
  },
  iconWrap: {
    width: touchTarget.min,
    height: touchTarget.min,
    borderRadius: shape.full,
    alignItems: "center",
    justifyContent: "center",
  },
  empty: {
    textAlign: "center",
    paddingVertical: spacing[4],
    borderWidth: 1,
    borderStyle: "dashed",
    borderRadius: shape.sm,
  },
  picker: {
    gap: spacing[2],
  },
  pickerGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing[2],
  },
  iconCell: {
    width: touchTarget.min,
    height: touchTarget.min,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderRadius: shape.sm,
  },
  colorGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing[2],
  },
  colorCell: {
    minHeight: touchTarget.min,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[2],
    borderWidth: 1,
    borderRadius: shape.sm,
    paddingHorizontal: spacing[3],
  },
  swatch: {
    width: spacing[4],
    height: spacing[4],
    borderRadius: shape.full,
  },
});