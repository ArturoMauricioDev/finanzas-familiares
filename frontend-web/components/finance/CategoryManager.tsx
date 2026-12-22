"use client";

import { Check, Pencil, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { useI18n } from "@/components/providers/LocaleProvider";
import {
  Button,
  Card,
  Dialog,
  ErrorMessage,
  IconButton,
  Loading,
  Tabs,
  TextField,
} from "@/components/ui";
import { api } from "@/lib/api";
import { errorText } from "@/lib/errors";
import {
  categoryIcons,
  colorRoleClasses,
  getCategoryIcon,
} from "@/lib/finance/categories";
import { invalidateCategories } from "@/lib/finance/context";
import { iconSize } from "@/lib/generated/tokens";
import { getSession } from "@/lib/session";
import type { Category, MovementType } from "@/lib/types";

const ICON_KEYS = Object.keys(categoryIcons);
const COLOR_KEYS = Object.keys(colorRoleClasses);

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
  return (
    <div>
      <p className="mb-2 text-label-large text-on-surface">{label}</p>
      <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
        {ICON_KEYS.map((icon) => {
          const Icon = getCategoryIcon(icon);
          const selected = icon === value;
          return (
            <button
              key={icon}
              type="button"
              aria-label={labels[icon] ?? icon}
              aria-pressed={selected}
              disabled={disabled}
              onClick={() => onChange(icon)}
              className={`inline-flex h-11 w-11 items-center justify-center rounded-sm border transition-colors disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                selected
                  ? "border-primary bg-primary-container text-on-primary-container"
                  : "border-outline-variant bg-surface text-on-surface-variant hover:bg-surface-container-high"
              }`}
            >
              <Icon aria-hidden="true" className="h-5 w-5" />
            </button>
          );
        })}
      </div>
    </div>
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
  return (
    <div>
      <p className="mb-2 text-label-large text-on-surface">{label}</p>
      <div role="group" aria-label={label} className="flex flex-wrap gap-2">
        {COLOR_KEYS.map((color) => {
          const selected = color === value;
          return (
            <button
              key={color}
              type="button"
              aria-pressed={selected}
              disabled={disabled}
              onClick={() => onChange(color)}
              className={`inline-flex min-h-11 items-center gap-2 rounded-sm border px-3 text-label-medium transition-colors disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                selected ? "border-primary" : "border-outline-variant"
              }`}
            >
              <span
                aria-hidden="true"
                className={`inline-block h-4 w-4 rounded-full ${colorRoleClasses[color]}`}
              />
              {labels[color] ?? color}
              {selected ? <Check aria-hidden="true" className="h-4 w-4" /> : null}
            </button>
          );
        })}
      </div>
    </div>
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
  const isCreate = mode === "create";

  const [tipo, setTipo] = useState<MovementType>(initialTipo);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(!isCreate);
  const [error, setError] = useState<string | null>(null);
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
  const editTriggerRef = useRef<HTMLButtonElement | null>(null);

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
      setError(errorText(err, t, t("common.errorUnexpected")));
      setRetryFn(() => () => void load());
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    if (isCreate) return;
    void load();
  }, [isCreate, load]);

  useEffect(() => {
    if (!editTarget) return;
    document.getElementById("edit-category-name")?.focus();
  }, [editTarget]);

  const iconLabels = useMemo(
    () =>
      Object.fromEntries(
        ICON_KEYS.map((icon) => [icon, t(`finance.categories.icons.${icon}`)]),
      ) as Record<string, string>,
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
      invalidateCategories(getSession()?.user.id ?? null);
      resetCreate();
      onChanged?.();
      finish();
    } catch (err) {
      setFormError(errorText(err, t, t("common.errorUnexpected")));
    } finally {
      setCreating(false);
    }
  };

  const focusEditTrigger = () => {
    window.setTimeout(() => editTriggerRef.current?.focus(), 0);
  };

  const closeEdit = () => {
    if (savingEdit) return;
    setEditTarget(null);
    setEditError(null);
    focusEditTrigger();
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
      invalidateCategories(getSession()?.user.id ?? null);
      setCategories((current) =>
        current.map((item) => (item.id === target.id ? { ...item, ...updated } : item)),
      );
      setEditTarget(null);
      setEditError(null);
      setMessage(t("finance.categories.updated"));
      onChanged?.();
      focusEditTrigger();
    } catch (err) {
      setEditError(errorText(err, t, t("common.errorUnexpected")));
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
      invalidateCategories(getSession()?.user.id ?? null);
      setCategories((current) => current.filter((item) => item.id !== target.id));
      setDeleteTarget(null);
      onChanged?.();
    } catch (err) {
      setError(errorText(err, t, t("common.errorUnexpected")));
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
      activeId={tipo}
      onChange={(id) => setTipo(id === "income" ? "income" : "expense")}
      label={t("finance.tabs.label")}
    />
  );

  if (isCreate) {
    return (
      <div className="space-y-4">
        <Card>{typeTabs}</Card>
        <Card>
          <div className="space-y-4">
            <TextField
              label={t("finance.categories.name")}
              value={newName}
              maxLength={40}
              error={formError ?? undefined}
              onChange={(event) => setNewName(event.target.value)}
            />
            <IconPicker
              value={newIcon}
              onChange={setNewIcon}
              label={t("finance.categories.icon")}
              labels={iconLabels}
            />
            <ColorPicker
              value={newColor}
              onChange={setNewColor}
              label={t("finance.categories.color")}
              labels={colorLabels}
            />
            <div className="flex justify-end gap-2">
              <Button variant="text" disabled={creating} onClick={finish}>
                {t("common.cancel")}
              </Button>
              <Button loading={creating} onClick={() => void create()}>
                {t("finance.categories.save")}
              </Button>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Card>{typeTabs}</Card>

      <ErrorMessage
        message={error}
        action={
          retryFn ? (
            <Button size="sm" variant="text" onClick={retryFn}>
              {t("common.retry")}
            </Button>
          ) : null
        }
      />

      {message ? (
        <p role="status" className="text-body-medium text-success">
          {message}
        </p>
      ) : null}

      {loading ? <Loading message={t("app.loading")} /> : null}

      {!loading && visible.length === 0 ? (
        <p className="rounded-sm border border-dashed border-outline-variant px-4 py-6 text-center text-body-medium text-on-surface-variant">
          {t("finance.categories.empty")}
        </p>
      ) : null}

      {visible.length > 0 ? (
        <Card>
          <ul className="divide-y divide-outline-variant">
            {visible.map((category) => {
              const Icon = getCategoryIcon(category.icono);
              const confirmingDelete = deleteTarget?.id === category.id;
              return (
                <li key={category.id} className="flex items-center gap-3 py-3">
                  <span
                    aria-hidden="true"
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                      colorRoleClasses[category.color_rol] ?? colorRoleClasses.primary
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                  {confirmingDelete ? (
                    <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2">
                      <p className="min-w-0 flex-1 text-body-medium text-on-surface-variant">
                        {t("finance.categories.deleteConfirm", { name: category.nombre })}
                      </p>
                      <div className="flex shrink-0 flex-wrap gap-2">
                        <Button
                          size="sm"
                          variant="text"
                          disabled={deleting}
                          onClick={() => setDeleteTarget(null)}
                        >
                          {t("common.cancel")}
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          loading={deleting}
                          onClick={() => void remove()}
                        >
                          {t("finance.categories.delete")}
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <>
                  <div className="min-w-0 flex-1">
                    <span
                      title={category.nombre}
                      className="block truncate text-body-large text-on-surface"
                    >
                      {category.nombre}
                    </span>
                    <span className="block text-body-small text-on-surface-variant">
                      {productCountLabel(category.product_count)}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center">
                    <IconButton
                      label={t("finance.categories.edit")}
                      onClick={(event) => {
                        editTriggerRef.current = event.currentTarget;
                        setEditTarget(category);
                        setEditName(category.nombre);
                        setEditIcon(category.icono);
                        setEditColor(category.color_rol);
                        setEditError(null);
                        setError(null);
                        setRetryFn(null);
                      }}
                    >
                      <span
                        aria-hidden="true"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-surface-container-high"
                      >
                        <Pencil style={{ width: iconSize.sm, height: iconSize.sm }} />
                      </span>
                    </IconButton>
                    <IconButton
                      label={t("finance.categories.delete")}
                      tone="danger"
                      onClick={() => {
                        setDeleteTarget(category);
                        setError(null);
                        setRetryFn(null);
                      }}
                    >
                      <span
                        aria-hidden="true"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-surface-container-high"
                      >
                        <Trash2 style={{ width: iconSize.sm, height: iconSize.sm }} />
                      </span>
                    </IconButton>
                  </div>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
      ) : null}

      <Dialog
        open={editTarget !== null}
        title={t("finance.categories.editTitle")}
        onClose={closeEdit}
        closeLabel={t("common.close")}
        closeDisabled={savingEdit}
      >
        {editTarget ? (
          <div className="space-y-4">
            <ErrorMessage
              message={editError}
              action={
                editError ? (
                  <Button size="sm" variant="text" onClick={() => void saveEdit()}>
                    {t("common.retry")}
                  </Button>
                ) : null
              }
            />
            <TextField
              id="edit-category-name"
              label={t("finance.categories.name")}
              value={editName}
              maxLength={40}
              disabled={savingEdit}
              onChange={(event) => setEditName(event.target.value)}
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
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="text" disabled={savingEdit} onClick={closeEdit}>
                {t("common.cancel")}
              </Button>
              <Button loading={savingEdit} onClick={() => void saveEdit()}>
                {t("common.save")}
              </Button>
            </div>
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}
