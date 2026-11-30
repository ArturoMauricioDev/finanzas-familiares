"use client";

import { CalendarClock } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { useI18n } from "@/components/providers/LocaleProvider";
import { Button, ConfirmDialog, InlineBanner } from "@/components/ui";
import { api } from "@/lib/api";
import { errorText } from "@/lib/errors";
import { formatDate } from "@/lib/format";
import type { MonthStatus } from "@/lib/types";

function currentPeriod(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60_000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 7);
}

export function MonthCloseBanner({
  isAdmin,
  onClosed,
}: {
  isAdmin: boolean;
  onClosed?: (period: string) => void;
}) {
  const { t, formatLocale } = useI18n();
  const [pending, setPending] = useState<MonthStatus | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [closing, setClosing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const { items } = await api.listMonths(2);
      const current = currentPeriod();
      const grace = items.find(
        (item) => item.period !== current && item.editable && !item.closed && item.can_close,
      );
      setPending(grace ?? null);
    } catch {
      // The banner is an aid; failures stay silent so the page keeps working.
      setPending(null);
    }
  }, []);

  useEffect(() => {
    if (isAdmin) void load();
  }, [isAdmin, load]);

  if (!isAdmin || !pending) return null;

  const periodLabel = formatDate(`${pending.period}-01T00:00:00`, formatLocale, {
    month: "long",
    year: "numeric",
  });
  const graceLabel = pending.grace_ends_on
    ? formatDate(`${pending.grace_ends_on}T00:00:00`, formatLocale, {
        day: "numeric",
        month: "long",
      })
    : "";

  const close = async () => {
    setClosing(true);
    setError(null);
    try {
      await api.closeMonth(pending.period);
      setConfirming(false);
      setPending(null);
      onClosed?.(pending.period);
    } catch (err) {
      setError(errorText(err, t, t("common.errorUnexpected")));
    } finally {
      setClosing(false);
    }
  };

  return (
    <div className="space-y-2">
      <InlineBanner
        action={
          <Button size="sm" data-testid="month-close-open" onClick={() => setConfirming(true)}>
            {t("finance.months.close")}
          </Button>
        }
      >
        <span className="flex items-start gap-2">
          <CalendarClock aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0" />
          <span>
            <strong className="block text-label-large">
              {t("finance.months.bannerTitle", { period: periodLabel })}
            </strong>
            {t("finance.months.bannerBody", { date: graceLabel })}
          </span>
        </span>
      </InlineBanner>

      {error ? (
        <p role="alert" className="text-body-small text-error">
          {error}
        </p>
      ) : null}

      <ConfirmDialog
        open={confirming}
        title={t("finance.months.closeTitle", { period: periodLabel })}
        description={t("finance.months.closeBody")}
        confirmLabel={t("finance.months.closeConfirm")}
        cancelLabel={t("common.cancel")}
        loading={closing}
        onConfirm={() => void close()}
        onCancel={() => setConfirming(false)}
      />
    </div>
  );
}