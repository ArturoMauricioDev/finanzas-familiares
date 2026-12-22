"use client";

import type { Category } from "@/lib/types";
import { cn } from "@/lib/cn";
import { getCategoryIcon, getColorRoleClasses } from "@/lib/finance/categories";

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
  const isEmpty = categories.length === 0;
  if (isEmpty && emptyLabel) {
    return (
      <p className="rounded-sm border border-outline-variant px-4 py-6 text-center text-body-medium text-on-surface-variant">
        {emptyLabel}
      </p>
    );
  }

  return (
    <div className="space-y-2">
      <div role="group" aria-label={label} className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        {categories.map((category) => {
          const Icon = getCategoryIcon(category.icono);
          const selected = category.id === selectedId;
          return (
            <button
              key={category.id}
              type="button"
              aria-pressed={selected}
              title={category.nombre}
              onClick={() => onSelect(category.id)}
              className={cn(
                "flex min-h-20 min-w-0 flex-col items-center justify-center gap-2 rounded-md border px-3 py-2 transition-colors",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface",
                selected
                  ? "border-primary bg-primary-container text-on-primary-container"
                  : "border-outline-variant bg-surface text-on-surface hover:bg-surface-container-high",
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "flex h-10 w-10 shrink-0 items-center justify-center rounded-full",
                  selected ? "bg-surface/70" : getColorRoleClasses(category.color_rol),
                )}
              >
                <Icon className="h-5 w-5" />
              </span>
              <span className="block w-full min-w-0 max-w-full truncate whitespace-nowrap text-center text-label-large">
                {category.nombre}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
