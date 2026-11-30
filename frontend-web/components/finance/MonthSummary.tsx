"use client";

import { ArrowRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { useI18n } from "@/components/providers/LocaleProvider";
import { Button, Card, ErrorMessage, Loading } from "@/components/ui";
import { api } from "@/lib/api";
import { errorText } from "@/lib/errors";
import { getCategoryIcon, getColorRoleClasses } from "@/lib/finance/categories";
import { formatMoney } from "@/lib/finance/money";
import { formatDate } from "@/lib/format";
import type { MovementSummaryResponse } from "@/lib/types";
import { MonthTotals } from "./MonthTotals";

function CategoryBars({
  items,
  currency,
  locale,
  max,
}: {
  items: MovementSummaryResponse["by_category"];
  currency: string;
  locale: string;
  max: number;
}) {
  return (
    <ul className="mt-3 space-y-2">
      {items.map((row) => {
        const Icon = getCategoryIcon(row.category.icono);
        const value = Number.parseFloat(row.total);
        const width = max > 0 ? Math.min(100, (Math.abs(value) / max) * 100) : 0;
        return (
          <li key={row.category.id} className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${getColorRoleClasses(
                "primary",
              )}`}
            >
              <Icon className="h-4 w-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center justify-between gap-2">
                <span className="truncate text-body-medium text-on-surface">
                  {row.category.nombre}
                </span>
                <span className="shrink-0 text-label-large text-on-surface">
                  {formatMoney(row.total, currency, locale)}
                </span>
              </span>
              <span
                aria-hidden="true"
                className="mt-1 block h-1.5 w-full overflow-hidden rounded-full bg-surface-container-high"
              >
                <span
                  className="block h-1.5 rounded-full bg-primary"
                  style={{ width: `${width}%` }}
                />
              </span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export function MonthSummary({ currency }: { currency: string }) {
  const router = useRouter();
  const { t, formatLocale } = useI18n();
  const [data, setData] = useState<MovementSummaryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await api.getMovementSummary();
      setData(result);
    } catch (err) {
      setError(errorText(err, t, t("common.errorUnexpected")));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  const payload = data?.by_category ?? [];
  const hasActivity = Boolean(
    data && (payload.length > 0 || data.last_movement || Number.parseFloat(data.totals.balance) !== 0),
  );
  const max = payload.reduce(
    (peak, row) => Math.max(peak, Math.abs(Number.parseFloat(row.total))),
    0,
  );

  return (
    <section aria-labelledby="month-summary-heading" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="month-summary-heading" className="text-title-large text-on-surface">
          {t("finance.home.summaryTitle")}
        </h2>
      </div>

      <ErrorMessage
        message={error}
        action={
          <Button size="sm" variant="text" onClick={() => void load()}>
            {t("common.retry")}
          </Button>
        }
      />

      {loading && !data ? <Loading message={t("app.loading")} /> : null}

      {data && !hasActivity ? (
        <Card variant="filled">
          <p className="text-body-medium text-on-surface-variant">{t("finance.home.empty")}</p>
          <div className="mt-4">
            <Button variant="tonal" onClick={() => router.push("/movements/new")}>
              {t("finance.history.emptyAction")}
            </Button>
          </div>
        </Card>
      ) : null}

      {data && hasActivity ? (
        <>
          <MonthTotals
            totals={data.totals}
            familyTotals={data.family_totals}
            scope={data.scope}
            currency={currency}
            locale={formatLocale}
            labels={{
              income: t("finance.home.income"),
              expense: t("finance.home.expense"),
              balance: t("finance.home.balance"),
              ownTotals: t("finance.history.ownTotals"),
              familyTotals: t("finance.home.familyTotals"),
            }}
          />

          {payload.length > 0 ? (
            <Card>
              <h3 className="text-title-medium text-on-surface">{t("finance.home.byCategory")}</h3>
              <CategoryBars
                items={payload}
                currency={currency}
                locale={formatLocale}
                max={max}
              />
            </Card>
          ) : null}

          {data.last_movement ? (
            <Card>
              <h3 className="text-title-medium text-on-surface">{t("finance.home.lastMovement")}</h3>
              <p className="mt-2 text-body-large text-on-surface">
                {data.last_movement.category.nombre} ·{" "}
                {formatMoney(data.last_movement.monto, currency, formatLocale)}
              </p>
              <p className="text-body-small text-on-surface-variant">
                {formatDate(`${data.last_movement.fecha}T00:00:00`, formatLocale, {
                  day: "numeric",
                  month: "long",
                })}
                {data.last_movement.nota ? ` · ${data.last_movement.nota}` : ""}
              </p>
            </Card>
          ) : null}
        </>
      ) : null}

      <div>
        <Button variant="text" onClick={() => router.push("/movements")}>
          {t("finance.home.seeAll")}
          <ArrowRight aria-hidden="true" className="h-4 w-4" />
        </Button>
      </div>
    </section>
  );
}