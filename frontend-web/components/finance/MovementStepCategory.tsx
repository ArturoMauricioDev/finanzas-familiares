"use client";

import { Plus, Settings } from "lucide-react";
import type { RefObject } from "react";

import { useI18n } from "@/components/providers/LocaleProvider";
import { Button, Card, ErrorMessage, Tabs } from "@/components/ui";
import type { Category, MovementType } from "@/lib/types";

import { CategoryGrid } from "./CategoryGrid";

export interface MovementStepCategoryProps {
  tipo: MovementType;
  categories: Category[];
  loading: boolean;
  error: string | null;
  selectedId: string | null;
  readOnly: boolean;
  showContinue: boolean;
  isAdmin?: boolean;
  onCreateCategory?: () => void;
  onOpenSettings?: () => void;
  headingRef: RefObject<HTMLHeadingElement | null>;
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
  headingRef,
  onTipoChange,
  onSelect,
  onRetry,
  onContinue,
}: MovementStepCategoryProps) {
  const { t } = useI18n();

  const tabs = [
    { id: "expense", label: t("finance.tabs.expense") },
    { id: "income", label: t("finance.tabs.income") },
  ];
  const visibleCategories = categories.filter((category) => category.tipo === tipo);
  const showAdminActions = isAdmin && !readOnly;

  return (
    <Card>
      <h2
        ref={headingRef}
        tabIndex={-1}
        className="mb-3 text-title-large text-on-surface outline-none"
      >
        {t("finance.new.steps.category")}
      </h2>

      <Tabs
        items={tabs}
        activeId={tipo}
        onChange={readOnly ? () => undefined : onTipoChange}
        label={t("finance.tabs.label")}
      />

      <div className="mt-4">
        <ErrorMessage
          message={error}
          action={
            error ? (
              <Button size="sm" variant="text" onClick={onRetry}>
                {t("common.retry")}
              </Button>
            ) : null
          }
        />

        {loading ? (
          <p role="status" className="py-6 text-center text-body-medium text-on-surface-variant">
            {t("app.loading")}
          </p>
        ) : (
          <>
            <div className={readOnly ? "pointer-events-none opacity-60" : undefined}>
              <CategoryGrid
                categories={visibleCategories}
                selectedId={selectedId}
                onSelect={readOnly ? () => undefined : onSelect}
                label={t("finance.new.chooseCategory")}
                emptyLabel={t("finance.categories.empty")}
              />
            </div>

            {showAdminActions && (onCreateCategory || onOpenSettings) ? (
              <div className="mt-4 flex flex-col gap-2">
                {onCreateCategory ? (
                  <Button variant="secondary" className="w-full" onClick={onCreateCategory}>
                    <Plus aria-hidden="true" className="h-4 w-4" />
                    {t("finance.categories.create")}
                  </Button>
                ) : null}
                {onOpenSettings ? (
                  <Button variant="secondary" className="w-full" onClick={onOpenSettings}>
                    <Settings aria-hidden="true" className="h-4 w-4" />
                    {t("finance.categories.settings")}
                  </Button>
                ) : null}
              </div>
            ) : null}
          </>
        )}
      </div>

      {showContinue ? (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button onClick={onContinue} disabled={!selectedId}>
            {t("finance.new.continue")}
          </Button>
        </div>
      ) : null}
    </Card>
  );
}
