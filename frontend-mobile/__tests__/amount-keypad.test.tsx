import { fireEvent, screen } from "@testing-library/react-native";
import { useState } from "react";

import { AmountKeypad } from "../components/finance/AmountKeypad";
import { evaluateExpression, isAmountValid } from "../lib/finance/money";

import { renderWithProviders } from "./helpers/renderWithProviders";

function Harness({ onConfirm = jest.fn() }: { onConfirm?: () => void }) {
  const [expression, setExpression] = useState("");
  return (
    <AmountKeypad
      expression={expression}
      onChange={setExpression}
      onConfirm={onConfirm}
      currency="MXN"
      locale="es-MX"
      label="Calculadora de monto"
      equalsLabel="Calcular"
      confirmLabel="Confirmar monto"
      clearLabel="Borrar"
      confirmDisabled={!isAmountValid(evaluateExpression(expression))}
    />
  );
}

describe("mobile AmountKeypad", () => {
  it("chains additions and exposes the =/check action state", async () => {
    const onConfirm = jest.fn();
    await renderWithProviders(<Harness onConfirm={onConfirm} />);

    expect(screen.getByRole("button", { name: "Confirmar monto" })).toBeTruthy();

    for (const digit of ["2", "5", "0", "0"]) {
      await fireEvent.press(screen.getByRole("button", { name: digit }));
    }
    await fireEvent.press(screen.getByRole("button", { name: "+" }));
    for (const digit of ["1", "3", "0", "0"]) {
      await fireEvent.press(screen.getByRole("button", { name: digit }));
    }
    await fireEvent.press(screen.getByRole("button", { name: "+" }));
    for (const digit of ["8", "0", "0"]) {
      await fireEvent.press(screen.getByRole("button", { name: digit }));
    }

    // The running total is shown live while chaining.
    expect(screen.getByLabelText(/Calculadora de monto: .*4[.,]600[.,]00/)).toBeTruthy();

    // A trailing operator turns the action into `=`.
    await fireEvent.press(screen.getByRole("button", { name: "+" }));
    const equalsButton = screen.getByRole("button", { name: "Calcular" });
    await fireEvent.press(equalsButton);

    // `=` collapses the expression into a single amount and the action returns to ✓.
    expect(screen.getByText("4600")).toBeTruthy();
    const confirmButton = screen.getByRole("button", { name: "Confirmar monto" });
    expect(confirmButton.props.accessibilityState).toMatchObject({ disabled: false });

    await fireEvent.press(confirmButton);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("keeps the confirmation disabled while the amount is not valid", async () => {
    await renderWithProviders(<Harness />);

    await fireEvent.press(screen.getByRole("button", { name: "0" }));

    const confirmButton = screen.getByRole("button", { name: "Confirmar monto" });
    expect(confirmButton.props.accessibilityState).toMatchObject({ disabled: true });
  });

  it("offers a clear key that removes the last character", async () => {
    await renderWithProviders(<Harness />);

    await fireEvent.press(screen.getByRole("button", { name: "1" }));
    await fireEvent.press(screen.getByRole("button", { name: "2" }));
    await fireEvent.press(screen.getByRole("button", { name: "Borrar" }));

    expect(screen.getByLabelText(/Calculadora de monto: .*1[.,]00/)).toBeTruthy();
  });
});