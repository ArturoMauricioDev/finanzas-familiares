"use client";

import { Badge, Card } from "@/components/ui";
import { formatMoney } from "@/lib/finance/money";
import type { MovementTotals as Totals } from "@/lib/types";

function Figure({
  label,
  value,
  currency,
  locale,
  tone,
}: {
  label: string;
  value: string;
  currency: string;
  locale: string;
  tone?: "income" | "expense";
}) {
  const color =
    tone === "income" ? "text-success" : tone === "expense" ? "text-error" : "text-on-surface";
  return (
    <div>
      <dt className="text-label-small text-on-surface-variant">{label}</dt>
      <dd className={`text-title-medium font-semibold ${color}`}>
        {formatMoney(value, currency, locale)}
      </dd>
    </div>
  );
}

export function MonthTotals({
  totals,
  familyTotals,
  scope,
  currency,
  locale,
  labels,
}: {
  totals: Totals;
  familyTotals: Totals;
  scope: "family" | "self";
  currency: string;
  locale: string;
  labels: { income: string; expense: string; balance: string; ownTotals: string; familyTotals: string };
}) {
  return (
    <Card>
      <div role="status" aria-live="polite">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-title-large text-on-surface">{labels.balance}</h2>
          <Badge tone={scope === "family" ? "primary" : "neutral"}>
            {scope === "family" ? labels.familyTotals : labels.ownTotals}
          </Badge>
        </div>
        <dl className="mt-3 grid grid-cols-3 gap-3">
          <Figure
            label={labels.income}
            value={totals.income}
            currency={currency}
            locale={locale}
            tone="income"
          />
          <Figure
            label={labels.expense}
            value={totals.expense}
            currency={currency}
            locale={locale}
            tone="expense"
          />
          <Figure label={labels.balance} value={totals.balance} currency={currency} locale={locale} />
        </dl>
      </div>

      {scope === "self" ? (
        <div className="mt-4 rounded-sm border border-outline-variant px-4 py-3">
          <p className="text-label-large text-on-surface">{labels.familyTotals}</p>
          <dl className="mt-2 grid grid-cols-3 gap-3">
            <Figure
              label={labels.income}
              value={familyTotals.income}
              currency={currency}
              locale={locale}
              tone="income"
            />
            <Figure
              label={labels.expense}
              value={familyTotals.expense}
              currency={currency}
              locale={locale}
              tone="expense"
            />
            <Figure
              label={labels.balance}
              value={familyTotals.balance}
              currency={currency}
              locale={locale}
            />
          </dl>
        </div>
      ) : null}
    </Card>
  );
}