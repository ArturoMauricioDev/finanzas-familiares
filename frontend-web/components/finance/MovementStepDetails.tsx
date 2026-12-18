"use client";

import { ChevronDown, ChevronUp } from "lucide-react";
import { useId, useState, type RefObject } from "react";

import { useI18n } from "@/components/providers/LocaleProvider";
import { Button, Card, TextField } from "@/components/ui";
import type { MovementType, Product } from "@/lib/types";

import { ProductField } from "./ProductField";

export interface MovementStepDetailsProps {
  tipo: MovementType;
  categoryId: string | null;
  fecha: string;
  today: string;
  productName: string;
  nota: string;
  readOnly: boolean;
  error: string | null;
  headingRef: RefObject<HTMLHeadingElement | null>;
  onFechaChange: (value: string) => void;
  onProductChange: (value: string) => void;
  onPickProduct: (product: Product | null) => void;
  onNotaChange: (value: string) => void;
  onBack: () => void;
  onContinue: () => void;
}

/**
 * Step 2 of the movement wizard: date, optional product (expenses only) and a
 * multiline description that starts collapsed and keeps its text when folded.
 */
export function MovementStepDetails({
  tipo,
  categoryId,
  fecha,
  today,
  productName,
  nota,
  readOnly,
  error,
  headingRef,
  onFechaChange,
  onProductChange,
  onPickProduct,
  onNotaChange,
  onBack,
  onContinue,
}: MovementStepDetailsProps) {
  const { t } = useI18n();
  const descriptionId = useId();
  const [descriptionOpen, setDescriptionOpen] = useState(false);

  return (
    <Card>
      <h2
        ref={headingRef}
        tabIndex={-1}
        className="mb-4 text-title-large text-on-surface outline-none"
      >
        {t("finance.new.steps.details")}
      </h2>

      <div className="space-y-4">
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-40 flex-1">
            <TextField
              label={t("finance.new.date")}
              type="date"
              value={fecha}
              max={today}
              disabled={readOnly}
              onChange={(event) => onFechaChange(event.target.value)}
            />
          </div>
          <Button variant="tonal" disabled={readOnly} onClick={() => onFechaChange(today)}>
            {t("finance.new.today")}
          </Button>
        </div>

        {tipo === "expense" ? (
          <ProductField
            categoryId={categoryId}
            value={productName}
            disabled={readOnly}
            onChange={onProductChange}
            onPick={onPickProduct}
          />
        ) : null}

        <div className="space-y-2">
          {descriptionOpen ? (
            <TextField
              id={descriptionId}
              label={t("finance.new.note")}
              placeholder={t("finance.new.notePlaceholder")}
              value={nota}
              maxLength={280}
              multiline
              rows={3}
              disabled={readOnly}
              onChange={(event) => onNotaChange(event.target.value)}
              trailing={
                <button
                  type="button"
                  aria-expanded
                  aria-controls={descriptionId}
                  aria-label={t("finance.new.description.collapse")}
                  onClick={() => setDescriptionOpen(false)}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <ChevronUp aria-hidden="true" className="h-5 w-5" />
                </button>
              }
            />
          ) : (
            <div className="flex min-h-12 items-center justify-between gap-2 rounded-sm border border-outline bg-surface px-3">
              <span className="text-label-large text-on-surface">{t("finance.new.note")}</span>
              <button
                type="button"
                aria-expanded={false}
                aria-label={t("finance.new.description.expand")}
                onClick={() => setDescriptionOpen(true)}
                className="inline-flex h-11 w-11 items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <ChevronDown aria-hidden="true" className="h-5 w-5" />
              </button>
            </div>
          )}
        </div>

        {error ? (
          <p role="alert" className="text-body-small text-error">
            {error}
          </p>
        ) : null}

        <div className="flex flex-wrap gap-2">
          <Button onClick={onContinue}>{t("finance.new.continue")}</Button>
          <Button variant="text" onClick={onBack}>
            {t("finance.new.back")}
          </Button>
        </div>
      </div>
    </Card>
  );
}