import { fireEvent, render, screen } from "@testing-library/react";

import { Tabs } from "../components/ui/Tabs";

describe("web Tabs keyboard navigation", () => {
  it("moves selection with arrows, Home and End", () => {
    const onChange = jest.fn();
    render(
      <Tabs
        items={[
          { id: "expense", label: "Gastos" },
          { id: "income", label: "Ingresos" },
        ]}
        activeId="expense"
        onChange={onChange}
        label="Tipo de movimiento"
      />,
    );

    const expense = screen.getByRole("tab", { name: "Gastos" });
    const income = screen.getByRole("tab", { name: "Ingresos" });
    expect(expense).toHaveAttribute("tabindex", "0");
    expect(income).toHaveAttribute("tabindex", "-1");

    fireEvent.keyDown(expense, { key: "ArrowRight" });
    expect(onChange).toHaveBeenCalledWith("income");
    expect(income).toHaveFocus();

    fireEvent.keyDown(income, { key: "Home" });
    expect(onChange).toHaveBeenLastCalledWith("expense");
    expect(expense).toHaveFocus();

    fireEvent.keyDown(expense, { key: "End" });
    expect(onChange).toHaveBeenLastCalledWith("income");

    fireEvent.keyDown(income, { key: "ArrowRight" });
    expect(onChange).toHaveBeenLastCalledWith("expense");
  });
});