/**
 * Pure money + calculator helpers shared by the web finance screens.
 * Kept framework-free so they can be unit-tested directly.
 */

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** Evaluate a chained expression like `2500+1300+800` (`-` supported). */
export function evaluateExpression(expression: string): number {
  if (!expression) return 0;
  const parts = expression.split(/([+-])/).filter((part) => part !== "");
  let total = Number.parseFloat(parts[0] ?? "0");
  if (!Number.isFinite(total)) total = 0;

  for (let index = 1; index < parts.length; index += 2) {
    const operator = parts[index];
    const operand = Number.parseFloat(parts[index + 1] ?? "0");
    if (!Number.isFinite(operand)) continue;
    total = operator === "+" ? total + operand : total - operand;
  }
  return round2(total);
}

/**
 * True when the expression holds a computable operation (`+` or `-`), so the
 * keypad shows `=` and pressing it resolves the chain instead of confirming.
 */
export function hasPendingOperation(expression: string): boolean {
  return /[+-]/.test(expression);
}

/** A valid amount is strictly positive and has at most two decimals. */
export function isAmountValid(value: number): boolean {
  return (
    Number.isFinite(value) &&
    value > 0 &&
    Math.abs(value * 100 - Math.round(value * 100)) < 1e-6
  );
}

export function toApiAmount(value: number): string {
  return round2(value).toFixed(2);
}

export function formatMoney(
  value: number | string,
  currency: string,
  locale = "es",
): string {
  const numeric = typeof value === "string" ? Number.parseFloat(value) : value;
  return new Intl.NumberFormat(locale, { style: "currency", currency }).format(
    Number.isFinite(numeric) ? numeric : 0,
  );
}

export function formatExpression(expression: string, currency: string, locale = "es"): string {
  return formatMoney(evaluateExpression(expression), currency, locale);
}

function currentOperand(expression: string): string {
  const match = expression.match(/([^+-]*)$/);
  return match ? match[1] : "";
}

export function appendDigit(expression: string, digit: string): string {
  const operand = currentOperand(expression);
  if (digit === ".") {
    if (operand.includes(".")) return expression;
    return expression + (operand === "" ? "0." : ".");
  }
  const [, decimals] = operand.split(".");
  if (decimals !== undefined && decimals.length >= 2) return expression;
  if (operand === "0") return expression.slice(0, -1) + digit;
  return expression + digit;
}

export function appendOperator(expression: string, operator: "+" | "-"): string {
  if (!expression) return expression;
  if (/[+-]$/.test(expression)) return expression.slice(0, -1) + operator;
  if (expression.endsWith(".")) return expression.slice(0, -1) + operator;
  return expression + operator;
}

export function backspace(expression: string): string {
  return expression.slice(0, -1);
}