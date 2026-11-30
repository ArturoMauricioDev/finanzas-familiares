import { render, screen } from "@testing-library/react";
import { axe } from "jest-axe";

import { MovementList } from "../components/finance/MovementList";
import type { MovementDay } from "../lib/types";

const days: MovementDay[] = [
  {
    fecha: "2026-11-05",
    totals: { income: "5000.00", expense: "1500.00", balance: "3500.00" },
    movements: [
      {
        id: "m1",
        tipo: "expense",
        monto: "1500.00",
        category: { id: "c1", nombre: "Alimentación", icono: "utensils" },
        product: { id: "p1", nombre: "Leche" },
        fecha: "2026-11-05",
        nota: "Compra semanal",
        author: { user_id: "u1", nombre_visualizacion: "Ana" },
        client_id: null,
        created_at: "2026-11-05T10:00:00Z",
        updated_at: "2026-11-05T10:00:00Z",
        deleted_at: null,
      },
      {
        id: "m2",
        tipo: "income",
        monto: "5000.00",
        category: { id: "c2", nombre: "Salario", icono: "briefcase" },
        product: null,
        fecha: "2026-11-05",
        nota: null,
        author: { user_id: "u1", nombre_visualizacion: "Ana" },
        client_id: null,
        created_at: "2026-11-05T11:00:00Z",
        updated_at: "2026-11-05T11:00:00Z",
        deleted_at: null,
      },
    ],
  },
];

describe("web movement history", () => {
  it("groups the month by day with subtotals and signed amounts", async () => {
    const { container } = render(
      <MovementList
        days={days}
        currency="MXN"
        locale="es-MX"
        dayTotalLabel="Subtotal del día"
      />,
    );

    expect(screen.getByText("Alimentación")).toBeInTheDocument();
    expect(screen.getByText("Salario")).toBeInTheDocument();
    expect(screen.getByText("Compra semanal", { exact: false })).toBeInTheDocument();
    expect(screen.getByText(/Subtotal del día/)).toBeInTheDocument();
    expect(screen.getByText(/1,500\.00/)).toBeInTheDocument();
    expect(screen.getByText(/5,000\.00/)).toBeInTheDocument();

    const accessibility = await axe(container);
    expect(accessibility.violations).toHaveLength(0);
  });
});