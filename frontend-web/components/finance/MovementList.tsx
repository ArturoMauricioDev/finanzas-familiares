"use client";

import { formatDate } from "@/lib/format";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/finance/money";
import { getCategoryIcon, getColorRoleClasses } from "@/lib/finance/categories";
import type { Movement, MovementDay } from "@/lib/types";

export function MovementList({
  days,
  currency,
  locale,
  dayTotalLabel,
  onSelect,
}: {
  days: MovementDay[];
  currency: string;
  locale: string;
  dayTotalLabel: string;
  onSelect?: (movement: Movement) => void;
}) {
  return (
    <div className="space-y-4">
      {days.map((day) => (
        <section key={day.fecha} aria-label={formatDate(`${day.fecha}T00:00:00`, locale)}>
          <div className="flex items-center justify-between gap-2 border-b border-outline-variant pb-2">
            <h3 className="text-label-large text-on-surface">
              {formatDate(`${day.fecha}T00:00:00`, locale, {
                weekday: "long",
                day: "numeric",
                month: "long",
              })}
            </h3>
            <span className="text-label-medium text-on-surface-variant">
              {dayTotalLabel}: {formatMoney(day.totals.balance, currency, locale)}
            </span>
          </div>
          <ul className="divide-y divide-outline-variant">
            {day.movements.map((movement) => {
              const Icon = getCategoryIcon(movement.category.icono);
              const income = movement.tipo === "income";
              const content = (
                <>
                  <span
                    aria-hidden="true"
                    className={cn(
                      "flex h-10 w-10 shrink-0 items-center justify-center rounded-full",
                      getColorRoleClasses(income ? "success" : "primary"),
                    )}
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-body-large text-on-surface">
                      {movement.category.nombre}
                    </span>
                    <span className="block truncate text-body-small text-on-surface-variant">
                      {[movement.product?.nombre, movement.nota, movement.author.nombre_visualizacion]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  <span
                    className={cn(
                      "shrink-0 text-label-large font-semibold",
                      income ? "text-success" : "text-error",
                    )}
                  >
                    {income ? "+" : "−"}
                    {formatMoney(movement.monto, currency, locale)}
                  </span>
                </>
              );

              return (
                <li key={movement.id}>
                  {onSelect ? (
                    <button
                      type="button"
                      onClick={() => onSelect(movement)}
                      className="flex min-h-16 w-full items-center gap-3 py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      {content}
                    </button>
                  ) : (
                    <div className="flex min-h-16 items-center gap-3 py-2">{content}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}