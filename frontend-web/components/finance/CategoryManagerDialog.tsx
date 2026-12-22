"use client";

import { useI18n } from "@/components/providers/LocaleProvider";
import { Dialog } from "@/components/ui";
import type { MovementType } from "@/lib/types";

import { CategoryManager } from "./CategoryManager";

export interface CategoryManagerDialogProps {
  open: boolean;
  mode: "create" | "settings";
  tipo: MovementType;
  onClose: () => void;
  onChanged?: () => void;
}

/**
 * Pantallas de categorías dentro del wizard (FR-059): alta o ajustes. Se
 * montan solo mientras están abiertas; el borrador del movimiento vive en
 * MovementForm y no se desmonta.
 */
export function CategoryManagerDialog({
  open,
  mode,
  tipo,
  onClose,
  onChanged,
}: CategoryManagerDialogProps) {
  const { t } = useI18n();

  return (
    <Dialog
      open={open}
      title={mode === "create" ? t("finance.categories.create") : t("finance.categories.settings")}
      onClose={onClose}
      closeLabel={t("common.close")}
    >
      {open ? (
        <CategoryManager
          mode={mode}
          initialTipo={tipo}
          onChanged={onChanged}
          onDone={onClose}
        />
      ) : null}
    </Dialog>
  );
}
