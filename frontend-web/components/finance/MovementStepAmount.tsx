"use client";

import type { RefObject } from "react";

import { useI18n } from "@/components/providers/LocaleProvider";
import { Button, Card, ErrorMessage, InlineBanner, SuccessMessage } from "@/components/ui";

import { AmountKeypad } from "./AmountKeypad";

export interface MovementStepAmountProps {
  expression: string;
  currency: string;
  locale: string;
  amountError: string | null;
  saveError: string | null;
  success: string | null;
  duplicate: boolean;
  saving: boolean;
  readOnly: boolean;
  headingRef: RefObject<HTMLHeadingElement | null>;
  onChange: (expression: string) => void;
  onConfirm: () => void;
  onBack: () => void;
  onDuplicateCancel: () => void;
  onDuplicateContinue: () => void;
}

/**
 * Step 3 of the movement wizard. The keypad button is the only save action:
 * `=` resolves a pending operation and `✓` saves the movement.
 */
export function MovementStepAmount({
  expression,
  currency,
  locale,
  amountError,
  saveError,
  success,
  duplicate,
  saving,
  readOnly,
  headingRef,
  onChange,
  onConfirm,
  onBack,
  onDuplicateCancel,
  onDuplicateContinue,
}: MovementStepAmountProps) {
  const { t } = useI18n();

  return (
    <Card>
      <h2
        ref={headingRef}
        tabIndex={-1}
        className="mb-3 text-title-large text-on-surface outline-none"
      >
        {t("finance.new.steps.amount")}
      </h2>

      <AmountKeypad
        expression={expression}
        onChange={onChange}
        onConfirm={onConfirm}
        currency={currency}
        locale={locale}
        label={t("finance.new.calculator.label")}
        equalsLabel={t("finance.new.calculator.equals")}
        confirmLabel={t("finance.new.calculator.confirm")}
        clearLabel={t("finance.new.calculator.clear")}
        disabled={saving || readOnly}
      />

      {amountError ? (
        <p role="alert" className="mt-2 text-body-small text-error">
          {amountError}
        </p>
      ) : null}

      <div className="mt-4">
        <SuccessMessage message={success} />
        <ErrorMessage message={saveError} />
      </div>

      {duplicate ? (
        <div className="mt-4">
          <InlineBanner
            tone="info"
            action={
              <div className="flex gap-2">
                <Button variant="text" size="sm" onClick={onDuplicateCancel}>
                  {t("finance.new.duplicate.cancel")}
                </Button>
                <Button variant="tonal" size="sm" onClick={onDuplicateContinue}>
                  {t("finance.new.duplicate.continue")}
                </Button>
              </div>
            }
          >
            <strong className="block text-label-large">{t("finance.new.duplicate.title")}</strong>
            {t("finance.new.duplicate.body")}
          </InlineBanner>
        </div>
      ) : null}

      <div className="mt-4">
        <Button variant="text" onClick={onBack} disabled={saving}>
          {t("finance.new.back")}
        </Button>
      </div>
    </Card>
  );
}