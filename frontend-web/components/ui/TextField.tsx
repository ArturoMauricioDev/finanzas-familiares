"use client";

import { useId, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from "react";

import { cn } from "@/lib/cn";

export interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "rows"> {
  label: string;
  hint?: string;
  error?: string;
  leading?: ReactNode;
  trailing?: ReactNode;
  multiline?: boolean;
  rows?: number;
}

export function TextField({
  label,
  hint,
  error,
  leading,
  trailing,
  multiline = false,
  rows,
  className,
  id,
  ...props
}: TextFieldProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  const describedBy = error ? errorId : hint ? hintId : undefined;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={inputId} className="block text-label-large text-on-surface">
          {label}
        </label>
        {trailing ? <span className="shrink-0">{trailing}</span> : null}
      </div>
      <div
        className={cn(
          "flex gap-2 rounded-sm border bg-surface px-3 transition-colors",
          multiline ? "items-start py-1" : "min-h-12 items-center",
          "focus-within:ring-2 focus-within:ring-primary",
          error ? "border-error" : "border-outline",
        )}
      >
        {leading ? <span className="text-on-surface-variant">{leading}</span> : null}
        {multiline ? (
          <textarea
            {...(props as TextareaHTMLAttributes<HTMLTextAreaElement>)}
            id={inputId}
            rows={rows ?? 3}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy}
            className={cn(
              "min-h-11 w-full resize-y bg-transparent py-2 text-body-large text-on-surface outline-none",
              "placeholder:text-on-surface-variant/70",
              className,
            )}
          />
        ) : (
          <input
            {...props}
            id={inputId}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy}
            className={cn(
              "min-h-11 w-full bg-transparent py-2 text-body-large text-on-surface outline-none",
              "placeholder:text-on-surface-variant/70",
              className,
            )}
          />
        )}
      </div>
      {error ? (
        <p id={errorId} role="alert" className="text-body-small text-error">
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="text-body-small text-on-surface-variant">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function Field({
  label,
  hint,
  error,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; error?: string }) {
  return <TextField label={label} hint={hint} error={error} {...props} />;
}