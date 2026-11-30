"use client";

import { Delete } from "lucide-react";

import { cn } from "@/lib/cn";
import {
  appendDigit,
  appendOperator,
  backspace,
  evaluateExpression,
  formatExpression,
  hasPendingOperation,
} from "@/lib/finance/money";

export interface AmountKeypadProps {
  expression: string;
  onChange: (expression: string) => void;
  onConfirm: () => void;
  currency: string;
  locale?: string;
  label: string;
  equalsLabel: string;
  confirmLabel: string;
  clearLabel: string;
  disabled?: boolean;
  confirmDisabled?: boolean;
}

const DIGITS = ["7", "8", "9", "4", "5", "6", "1", "2", "3"];

function KeyButton({
  children,
  onPress,
  label,
  disabled,
  tone = "default",
  className,
}: {
  children: React.ReactNode;
  onPress: () => void;
  label: string;
  disabled?: boolean;
  tone?: "default" | "operator" | "confirm";
  className?: string;
}) {
  const tones = {
    default: "bg-surface-container-high text-on-surface hover:bg-surface-container-highest",
    operator: "bg-secondary-container text-on-secondary-container hover:brightness-105",
    confirm: "bg-primary text-on-primary hover:brightness-110",
  };
  return (
    <button
      type="button"
      onClick={onPress}
      disabled={disabled}
      aria-label={label}
      className={cn(
        "inline-flex min-h-12 items-center justify-center rounded-md text-title-medium font-semibold transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface",
        "disabled:cursor-not-allowed disabled:opacity-50",
        tones[tone],
        className,
      )}
    >
      {children}
    </button>
  );
}

export function AmountKeypad({
  expression,
  onChange,
  onConfirm,
  currency,
  locale = "es",
  label,
  equalsLabel,
  confirmLabel,
  clearLabel,
  disabled = false,
  confirmDisabled = false,
}: AmountKeypadProps) {
  const pending = hasPendingOperation(expression);
  const actionLabel = pending ? equalsLabel : confirmLabel;
  const actionSymbol = pending ? "=" : "✓";

  const handleAction = () => {
    if (pending) {
      onChange(String(evaluateExpression(expression)));
      return;
    }
    onConfirm();
  };

  return (
    <div className="space-y-3">
      <div
        role="group"
        aria-label={label}
        className="rounded-md border border-outline-variant bg-surface-container-low px-4 py-3 text-right"
      >
        <p
          aria-live="polite"
          aria-atomic="true"
          className="text-headline-medium text-on-surface"
        >
          {formatExpression(expression, currency, locale)}
        </p>
        <p aria-hidden="true" className="text-label-small text-on-surface-variant">
          {expression || "0"}
        </p>
      </div>

      <div className="grid grid-cols-4 gap-2">
        {DIGITS.map((digit) => (
          <KeyButton
            key={digit}
            label={digit}
            disabled={disabled}
            onPress={() => onChange(appendDigit(expression, digit))}
          >
            {digit}
          </KeyButton>
        ))}

        <KeyButton
          label={clearLabel}
          disabled={disabled || expression.length === 0}
          onPress={() => onChange(backspace(expression))}
        >
          <Delete aria-hidden="true" className="h-5 w-5" />
        </KeyButton>

        <KeyButton
          label="+"
          tone="operator"
          disabled={disabled || expression.length === 0}
          onPress={() => onChange(appendOperator(expression, "+"))}
        >
          +
        </KeyButton>

        <KeyButton
          label="-"
          tone="operator"
          disabled={disabled || expression.length === 0}
          onPress={() => onChange(appendOperator(expression, "-"))}
        >
          −
        </KeyButton>

        <KeyButton
          label="0"
          disabled={disabled}
          onPress={() => onChange(appendDigit(expression, "0"))}
        >
          0
        </KeyButton>

        <KeyButton
          label="."
          disabled={disabled}
          onPress={() => onChange(appendDigit(expression, "."))}
        >
          .
        </KeyButton>

        <KeyButton
          label={actionLabel}
          tone="confirm"
          disabled={disabled || (!pending && confirmDisabled)}
          onPress={handleAction}
          className="col-span-2"
        >
          {actionSymbol}
        </KeyButton>
      </div>
    </div>
  );
}