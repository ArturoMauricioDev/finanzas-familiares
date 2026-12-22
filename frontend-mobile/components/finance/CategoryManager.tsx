import { Check, Pencil, Trash2 } from "lucide-react-native";
import { useCallback, useEffect, useMemo, useState } from "react";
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

export interface CategoryManagerProps {
  /** `create` only offers movement type + name/icon/color; `settings` lists active categories. */
  mode?: "create" | "settings";
  initialTipo?: MovementType;
  onChanged?: () => void;
  onDone?: () => void;
  onClose?: () => void;
}

export function CategoryManager({
  mode = "settings",
  initialTipo = "expense",
  onChanged,
  onDone,
  onClose,
}: CategoryManagerProps = {}) {
  const { t } = useI18n();
  const { colors } = useTheme();
  const isCreate = mode === "create";

  const [tipo, setTipo] = useState<MovementType>(initialTipo);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(!isCreate);
  const [error, setError] = useState<ErrorDescriptor | null>(null);
  const [retryFn, setRetryFn] = useState<(() => void) | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [newName, setNewName] = useState("");
  const [newIcon, setNewIcon] = useState("tag");
  const [newColor, setNewColor] = useState("primary");
  const [formError, setFormError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const [editTarget, setEditTarget] = useState<Category | null>(null);
  const [editName, setEditName] = useState("");
  const [editIcon, setEditIcon] = useState("tag");
  const [editColor, setEditColor] = useState("primary");
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null);
  const [deleting, setDeleting] = useState(false);

  const finish = () => {
    if (onDone) onDone();
    else onClose?.();
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setRetryFn(null);
    try {
      const data = await api.listCategories();
      setCategories(data.items.filter((category) => category.archived_at === null));
    } catch (err) {
      setError(toErrorDescriptor(err));
      setRetryFn(() => () => void load());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isCreate) return;
    void load();
  }, [isCreate, load]);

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
    () => categories.filter((category) => category.tipo === tipo),
    [categories, tipo],
  );

  const productCountLabel = (count: number) => {
    if (count === 0) return t("finance.categories.productCountZero");
    if (count === 1) return t("finance.categories.productCountOne");
    return t("finance.categories.productCount", { count });
  };

  const resetCreate = () => {
    setNewName("");
    setNewIcon("tag");
    setNewColor("primary");
    setFormError(null);
  };

  const create = async () => {
    setFormError(null);
    const nombre = newName.trim();
    if (!nombre) {
      setFormError(t("finance.new.validation.category"));
      return;
    }
    if (!ICON_KEYS.includes(newIcon) || !COLOR_KEYS.includes(newColor)) {
      setFormError(t("common.errorUnexpected"));
      return;
    }
    setCreating(true);
    try {
      await api.createCategory({
        tipo,
        nombre,
        icono: newIcon,
        color_rol: newColor,
      });
      const userId = (await getSession())?.user.id ?? null;
      await invalidateCategories(userId);
      resetCreate();
      onChanged?.();
      finish();
    } catch (err) {
      setFormError(errorDescriptorText(toErrorDescriptor(err), t, ""));
    } finally {
      setCreating(false);
    }
  };

  const closeEdit = () => {
    if (savingEdit) return;
    setEditTarget(null);
    setEditError(null);
  };

  const saveEdit = async () => {
    if (!editTarget) return;
    const nombre = editName.trim();
    if (!nombre) {
      setEditError(t("finance.new.validation.category"));
      return;
    }
    if (!ICON_KEYS.includes(editIcon) || !COLOR_KEYS.includes(editColor)) {
      setEditError(t("common.errorUnexpected"));
      return;
    }
    const target = editTarget;
    setSavingEdit(true);
    setEditError(null);
    setError(null);
    setRetryFn(null);
    setMessage(null);
    try {
      const updated = await api.updateCategory(target.id, {
        nombre,
        icono: editIcon,
        color_rol: editColor,
      });
      const userId = (await getSession())?.user.id ?? null;
      await invalidateCategories(userId);
      setCategories((current) =>
        current.map((item) => (item.id === target.id ? { ...item, ...updated } : item)),
      );
      setEditTarget(null);
      setEditError(null);
      setMessage(t("finance.categories.updated"));
      onChanged?.();
    } catch (err) {
      setEditError(errorDescriptorText(toErrorDescriptor(err), t, ""));
    } finally {
      setSavingEdit(false);
    }
  };

  const remove = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleting(true);
    setError(null);
    setRetryFn(null);
    setMessage(null);
    try {
      await api.archiveCategory(target.id);
      const userId = (await getSession())?.user.id ?? null;
      await invalidateCategories(userId);
      setCategories((current) => current.filter((item) => item.id !== target.id));
      setDeleteTarget(null);
      onChanged?.();
    } catch (err) {
      setError(toErrorDescriptor(err));
      setRetryFn(() => () => void remove());
    } finally {
      setDeleting(false);
    }
  };

  const typeTabs = (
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
  );

  if (isCreate) {
    return (
      <View style={styles.root}>
        <Card>{typeTabs}</Card>
        <Card>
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
          <Button
            title={t("common.cancel")}
            variant="text"
            disabled={creating}
            onPress={finish}
          />
        </Card>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <Card>{typeTabs}</Card>

      {error ? (
        <ErrorMessage
          message={errorDescriptorText(error, t, "")}
          action={
            retryFn ? (
              <Button title={t("common.retry")} variant="text" onPress={retryFn} />
            ) : null
          }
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
              const confirmingDelete = deleteTarget?.id === category.id;
              return (
                <View key={category.id} style={[styles.row, { borderColor: colors.outlineVariant }]}>
                  <View style={[styles.iconWrap, { backgroundColor: colors[role.background] }]}>
                    <Icon color={colors[role.foreground]} size={iconSize.sm} />
                  </View>
                  {confirmingDelete ? (
                    <View style={styles.rowConfirm}>
                      <Text
                        style={[typeStyle("bodyMedium"), { color: colors.onSurfaceVariant }]}
                      >
                        {t("finance.categories.deleteConfirm", { name: category.nombre })}
                      </Text>
                      <View style={styles.deleteActions}>
                        <Button
                          title={t("finance.categories.delete")}
                          variant="danger"
                          loading={deleting}
                          disabled={deleting}
                          onPress={() => void remove()}
                        />
                        <Button
                          title={t("common.cancel")}
                          variant="text"
                          disabled={deleting}
                          onPress={() => setDeleteTarget(null)}
                        />
                      </View>
                    </View>
                  ) : (
                    <>
                  <View style={styles.rowCopy}>
                    <Text
                      numberOfLines={1}
                      ellipsizeMode="tail"
                      accessibilityLabel={category.nombre}
                      style={[typeStyle("bodyLarge"), { color: colors.onSurface }]}
                    >
                      {category.nombre}
                    </Text>
                    <Text style={[typeStyle("bodySmall"), { color: colors.onSurfaceVariant }]}>
                      {productCountLabel(category.product_count)}
                    </Text>
                  </View>
                  <View style={styles.rowActions}>
                    <IconButton
                      label={t("finance.categories.edit")}
                      onPress={() => {
                        setEditTarget(category);
                        setEditName(category.nombre);
                        setEditIcon(category.icono);
                        setEditColor(category.color_rol);
                        setEditError(null);
                        setError(null);
                        setRetryFn(null);
                      }}
                    >
                      <View
                        style={[
                          styles.actionCircle,
                          { backgroundColor: colors.surfaceContainerHigh },
                        ]}
                      >
                        <Pencil color={colors.onSurfaceVariant} size={iconSize.sm} />
                      </View>
                    </IconButton>
                    <IconButton
                      label={t("finance.categories.delete")}
                      tone="danger"
                      onPress={() => {
                        setDeleteTarget(category);
                        setError(null);
                        setRetryFn(null);
                      }}
                    >
                      <View
                        style={[
                          styles.actionCircle,
                          { backgroundColor: colors.surfaceContainerHigh },
                        ]}
                      >
                        <Trash2 color={colors.error} size={iconSize.sm} />
                      </View>
                    </IconButton>
                  </View>
                    </>
                  )}
                </View>
              );
            })}
          </View>
        </Card>
      ) : null}

      <Dialog
        open={editTarget !== null}
        title={t("finance.categories.editTitle")}
        onClose={closeEdit}
        closeLabel={t("common.close")}
      >
        {editTarget ? (
          <View style={styles.editForm}>
            <ErrorMessage
              message={editError}
              action={
                editError ? (
                  <Button
                    title={t("common.retry")}
                    variant="text"
                    onPress={() => void saveEdit()}
                  />
                ) : null
              }
            />
            <Field
              label={t("finance.categories.name")}
              value={editName}
              maxLength={40}
              editable={!savingEdit}
              onChangeText={setEditName}
            />
            <IconPicker
              value={editIcon}
              onChange={setEditIcon}
              label={t("finance.categories.icon")}
              labels={iconLabels}
              disabled={savingEdit}
            />
            <ColorPicker
              value={editColor}
              onChange={setEditColor}
              label={t("finance.categories.color")}
              labels={colorLabels}
              disabled={savingEdit}
            />
            <Button
              title={t("common.save")}
              loading={savingEdit}
              disabled={savingEdit}
              onPress={() => void saveEdit()}
            />
            <Button
              title={t("common.cancel")}
              variant="text"
              disabled={savingEdit}
              onPress={closeEdit}
            />
          </View>
        ) : null}
      </Dialog>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: spacing[4],
  },
  list: {
    gap: spacing[1],
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[3],
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: spacing[3],
  },
  rowCopy: {
    flex: 1,
    minWidth: 0,
    gap: spacing[0],
  },
  rowActions: {
    flexDirection: "row",
    alignItems: "center",
    flexShrink: 0,
  },
  rowConfirm: {
    flex: 1,
    minWidth: 0,
    gap: spacing[2],
  },
  deleteActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing[2],
  },
  actionCircle: {
    width: spacing[8],
    height: spacing[8],
    borderRadius: shape.full,
    alignItems: "center",
    justifyContent: "center",
  },
  editForm: {
    gap: spacing[4],
  },
  renameWrap: {
    flex: 1,
    minWidth: 0,
    gap: spacing[2],
  },
  inlineActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing[2],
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
