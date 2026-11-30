import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";

import { AmountKeypad } from "../components/finance/AmountKeypad";

function Harness({ onConfirm }: { onConfirm: () => void }) {
  const [expression, setExpression] = useState("");
  return (
    <AmountKeypad
      expression={expression}
      onChange={setExpression}
      onConfirm={onConfirm}
      currency="MXN"
      locale="en-US"
      label="Amount calculator"
      equalsLabel="Calculate"
      confirmLabel="Confirm amount"
      clearLabel="Clear"
    />
  );
}

function digits(value: string) {
  for (const char of value) {
    fireEvent.click(screen.getByRole("button", { name: char === "." ? "." : char }));
  }
}

describe("web amount keypad", () => {
  it("chains additions and resolves with equals", () => {
    const onConfirm = jest.fn();
    render(<Harness onConfirm={onConfirm} />);

    digits("2500");
    fireEvent.click(screen.getByRole("button", { name: "+" }));
    digits("1300");
    fireEvent.click(screen.getByRole("button", { name: "+" }));
    digits("800");

    expect(screen.getByRole("button", { name: "Calculate" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Calculate" }));

    expect(screen.getByRole("button", { name: "Confirm amount" })).toBeInTheDocument();
    expect(screen.getByText(/4,600\.00/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Confirm amount" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("supports subtraction and backspace", () => {
    render(<Harness onConfirm={jest.fn()} />);

    digits("1000");
    fireEvent.click(screen.getByRole("button", { name: "-" }));
    digits("250");
    fireEvent.click(screen.getByRole("button", { name: "Calculate" }));

    expect(screen.getByText(/750\.00/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(screen.getByText("7", { selector: "p" })).toBeInTheDocument();
  });
});