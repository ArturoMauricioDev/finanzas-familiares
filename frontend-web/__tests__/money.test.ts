import {
  appendDigit,
  appendOperator,
  backspace,
  evaluateExpression,
  formatMoney,
  hasPendingOperation,
  isAmountValid,
  toApiAmount,
} from "../lib/finance/money";

describe("finance money helpers", () => {
  it("evaluates a chainable calculator expression", () => {
    expect(evaluateExpression("2500+1300+800")).toBe(4600);
    expect(evaluateExpression("1000-250+50")).toBe(800);
    expect(evaluateExpression("")).toBe(0);
    expect(evaluateExpression("99.99+0.01")).toBe(100);
  });

  it("knows when an operation is pending", () => {
    expect(hasPendingOperation("100+")).toBe(true);
    expect(hasPendingOperation("100-")).toBe(true);
    expect(hasPendingOperation("2500+1300+800")).toBe(true);
    expect(hasPendingOperation("100")).toBe(false);
    expect(hasPendingOperation("")).toBe(false);
  });

  it("rejects zero, negatives and more than two decimals", () => {
    expect(isAmountValid(0)).toBe(false);
    expect(isAmountValid(-1)).toBe(false);
    expect(isAmountValid(10.123)).toBe(false);
    expect(isAmountValid(10.12)).toBe(true);
  });

  it("formats amounts with exactly two decimals for the API", () => {
    expect(toApiAmount(4600)).toBe("4600.00");
    expect(toApiAmount(10.5)).toBe("10.50");
  });

  it("formats currency through Intl", () => {
    expect(formatMoney(12.5, "MXN", "en-US")).toContain("12.50");
    expect(formatMoney(12.5, "MXN", "es-MX")).toContain("12.50");
  });

  it("builds the expression respecting two decimals", () => {
    let expression = "";
    for (const digit of "12.345") expression = appendDigit(expression, digit);
    expect(expression).toBe("12.34");
  });

  it("replaces a trailing operator instead of stacking", () => {
    expect(appendOperator("100+", "-")).toBe("100-");
    expect(appendOperator("", "+")).toBe("");
  });

  it("removes the last character", () => {
    expect(backspace("123")).toBe("12");
  });
});