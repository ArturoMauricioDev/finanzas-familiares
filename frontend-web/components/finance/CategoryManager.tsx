"use client";

import { Check, Plus } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import { useI18n } from "@/components/providers/LocaleProvider";
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Dialog,
  ErrorMessage,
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
import { getSession } from "@/lib/session";
import type { Category, MovementType } from "@/lib/types";

const ICON_KEYS = Object.keys(categoryIcons);
const COLOR_KEYS = Object.keys(colorRoleClasses);

function IconPicker({
  value,
  onChange,
  label,
  labels,
}: {
  value: string;
  onChange: (icon: string) => void;
  label: string;
  labels: Record<string, string>;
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
              onClick={() => onChange(icon)}
              className={`inline-flex h-11 w-11 items-center justify-center rounded-sm border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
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
}: {
  value: string;
  onChange: (color: string) => void;
  label: string;
  labels: Record<string, string>;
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
              onClick={() => onChange(color)}
              className={`inline-flex min-h-10 items-center gap-2 rounded-sm border px-3 text-label-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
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

export function CategoryManager() {
  const { t } = useI18n();

  const [tipo, setTipo] = useState<MovementType>("expense");
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newIcon, setNewIcon] = useState("tag");
  const [newColor, setNewColor] = useState("primary");
  const [formError, setFormError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const [renameId, setRenameId] = useState<string | null>(null);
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
      setError(errorText(err, t, t("common.errorUnexpected")));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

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
      invalidateCategories(getSession()?.user.id ?? null);
      setCategories((current) => [...current, created]);
      setCreateOpen(false);
      resetCreate();
      setMessage(t("finance.categories.created"));
    } catch (err) {
      setFormError(errorText(err, t, t("common.errorUnexpected")));
    } finally {
      setCreating(false);
    }
  };

  const rename = async (category: Category) => {
    if (!renameValue.trim()) return;
    setSavingRename(true);
    setError(null);
    try {
      const updated = await api.updateCategory(category.id, { nombre: renameValue.trim() });
      invalidateCategories(getSession()?.user.id ?? null);
      setCategories((current) =>
        current.map((item) => (item.id === category.id ? { ...item, ...updated } : item)),
      );
      setRenameId(null);
      setMessage(t("finance.categories.updated"));
    } catch (err) {
      setError(errorText(err, t, t("common.errorUnexpected")));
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
      invalidateCategories(getSession()?.user.id ?? null);
      setCategories((current) =>
        current.map((item) => (item.id === archiveTarget.id ? { ...item, ...updated } : item)),
      );
      setArchiveTarget(null);
    } catch (err) {
      setError(errorText(err, t, t("common.errorUnexpected")));
    } finally {
      setArchiving(false);
    }
  };

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Tabs
            items={[
              { id: "expense", label: t("finance.categories.expense") },
              { id: "income", label: t("finance.categories.income") },
            ]}
            activeId={tipo}
            onChange={(id) => setTipo(id === "income" ? "income" : "expense")}
            label={t("finance.tabs.label")}
          />
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus aria-hidden="true" className="h-4 w-4" />
            {t("finance.categories.create")}
          </Button>
        </div>
      </Card>

      <ErrorMessage
        message={error}
        action={
          <Button size="sm" variant="text" onClick={() => void load()}>
            {t("common.retry")}
          </Button>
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
              const archived = Boolean(category.archived_at);
              const renaming = renameId === category.id;
              return (
                <li key={category.id} className="flex flex-wrap items-center gap-3 py-3">
                  <span
                    aria-hidden="true"
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                      colorRoleClasses[category.color_rol] ?? colorRoleClasses.primary
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                  </span>

                  {renaming ? (
                    <form
                      className="flex min-w-0 flex-1 flex-wrap items-end gap-2"
                      onSubmit={(event) => {
                        event.preventDefault();
                        void rename(category);
                      }}
                    >
                      <div className="min-w-48 flex-1">
                        <TextField
                          label={t("finance.categories.name")}
                          value={renameValue}
                          maxLength={40}
                          onChange={(event) => setRenameValue(event.target.value)}
                        />
                      </div>
                      <Button size="sm" type="submit" loading={savingRename}>
                        {t("common.save")}
                      </Button>
                      <Button size="sm" variant="text" onClick={() => setRenameId(null)}>
                        {t("common.cancel")}
                      </Button>
                    </form>
                  ) : (
                    <>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-body-large text-on-surface">
                          {category.nombre}
                        </span>
                        <span className="block text-body-small text-on-surface-variant">
                          {t("finance.categories.products")}: {category.product_count}
                        </span>
                      </span>

                      {category.seed_key ? (
                        <Badge tone="neutral">{t("finance.categories.seedBadge")}</Badge>
                      ) : null}
                      {archived ? (
                        <Badge tone="warning">{t("finance.categories.archived")}</Badge>
                      ) : null}

                      {!archived ? (
                        <span className="flex gap-1">
                          <Button
                            size="sm"
                            variant="text"
                            onClick={() => {
                              setRenameId(category.id);
                              setRenameValue(category.nombre);
                            }}
                          >
                            {t("finance.categories.rename")}
                          </Button>
                          <Button
                            size="sm"
                            variant="text"
                            onClick={() => setArchiveTarget(category)}
                          >
                            {t("finance.categories.archive")}
                          </Button>
                        </span>
                      ) : null}
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
      ) : null}

      <Dialog
        open={createOpen}
        title={t("finance.categories.create")}
        onClose={() => {
          setCreateOpen(false);
          resetCreate();
        }}
      >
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
            <Button variant="text" onClick={() => setCreateOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button loading={creating} onClick={() => void create()}>
              {t("finance.categories.save")}
            </Button>
          </div>
        </div>
      </Dialog>

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        title={t("finance.categories.archive")}
        description={t("finance.categories.archiveConfirm", {
          name: archiveTarget?.nombre ?? "",
        })}
        confirmLabel={t("finance.categories.archive")}
        cancelLabel={t("common.cancel")}
        destructive
        loading={archiving}
        onConfirm={() => void archive()}
        onCancel={() => setArchiveTarget(null)}
      />
    </div>
  );
}