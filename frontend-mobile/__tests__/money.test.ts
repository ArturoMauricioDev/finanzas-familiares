import {
  appendDigit,
  appendOperator,
  backspace,
  evaluateExpression,
  formatExpression,
  formatMoney,
  hasPendingOperation,
  isAmountValid,
  round2,
  toApiAmount,
} from "../lib/finance/money";

describe("finance money helpers", () => {
  it("chains additions and subtractions with two decimals", () => {
    expect(evaluateExpression("2500+1300+800")).toBe(4600);
    expect(evaluateExpression("2500-300-200")).toBe(2000);
    expect(evaluateExpression("10.10+0.20")).toBe(10.3);
    expect(evaluateExpression("")).toBe(0);
  });

  it("rounds to two decimals", () => {
    expect(round2(10.005)).toBe(10.01);
    expect(round2(1.004)).toBe(1);
  });

  it("flags a pending operation at the end of the expression", () => {
    expect(hasPendingOperation("2500+")).toBe(true);
    expect(hasPendingOperation("2500+1300")).toBe(true);
    expect(hasPendingOperation("2500+1300+800")).toBe(true);
    expect(hasPendingOperation("")).toBe(false);
  });

  it("only accepts positive amounts with at most two decimals", () => {
    expect(isAmountValid(0)).toBe(false);
    expect(isAmountValid(-5)).toBe(false);
    expect(isAmountValid(0.01)).toBe(true);
    expect(isAmountValid(12.345)).toBe(false);
    expect(isAmountValid(12.34)).toBe(true);
  });

  it("serializes the API amount with exactly two decimals", () => {
    expect(toApiAmount(4600)).toBe("4600.00");
    expect(toApiAmount(10.1)).toBe("10.10");
  });

  it("appends digits, operators and removes the last character", () => {
    let expression = "";
    expression = appendDigit(expression, "2");
    expression = appendDigit(expression, "5");
    expression = appendDigit(expression, "0");
    expression = appendDigit(expression, "0");
    expect(expression).toBe("2500");

    expression = appendOperator(expression, "+");
    expect(expression).toBe("2500+");
    expression = appendDigit(expression, "1");
    expression = appendDigit(expression, ".");
    expression = appendDigit(expression, "5");
    expression = appendDigit(expression, "0");
    expect(expression).toBe("2500+1.50");

    expression = appendDigit(expression, "9");
    expect(expression).toBe("2500+1.50");

    expression = backspace(expression);
    expect(expression).toBe("2500+1.5");
  });

  it("does not add a second decimal separator to the same operand", () => {
    expect(appendDigit("1.2", ".")).toBe("1.2");
    expect(appendDigit("", ".")).toBe("0.");
    expect(appendDigit("0", "5")).toBe("5");
  });

  it("formats amounts with the active locale and family currency", () => {
    const formatted = formatMoney("1234.50", "MXN", "es-MX");
    expect(formatted).toMatch(/1[.,]234[.,]50/);
    expect(formatExpression("2500+1300+800", "MXN", "es-MX")).toMatch(/4[.,]600[.,]00/);
  });
});