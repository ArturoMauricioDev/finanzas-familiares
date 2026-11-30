import { render, screen } from "@testing-library/react";
import { axe } from "jest-axe";

import { MonthSummary } from "../components/finance/MonthSummary";
import { api } from "../lib/api";

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
}));

jest.mock("../lib/api", () => ({
  ApiError: class MockApiError extends Error {},
  api: { getMovementSummary: jest.fn() },
}));

const mockedApi = api as unknown as { getMovementSummary: jest.Mock };

const lastMovement = {
  id: "mov-9",
  tipo: "expense",
  monto: "180.00",
  category: { id: "cat-food", nombre: "Alimentación", icono: "utensils" },
  product: null,
  fecha: "2026-11-28",
  nota: "Cena",
  author: { user_id: "u1", nombre_visualizacion: "Ana" },
  client_id: null,
  created_at: "2026-11-28T20:00:00Z",
  updated_at: "2026-11-28T20:00:00Z",
  deleted_at: null,
};

function summary(overrides: Record<string, unknown> = {}) {
  return {
    period: "2026-11",
    scope: "self",
    editable: true,
    totals: { income: "5000.00", expense: "1800.00", balance: "3200.00" },
    family_totals: { income: "9000.00", expense: "3000.00", balance: "6000.00" },
    by_category: [
      {
        category: { id: "cat-food", nombre: "Alimentación", icono: "utensils" },
        income: "0.00",
        expense: "1800.00",
        total: "-1800.00",
      },
    ],
    last_movement: lastMovement,
    ...overrides,
  };
}

describe("web home month summary", () => {
  beforeEach(() => {
    jest.resetAllMocks();
  });

  it("shows own totals, the consolidated family totals and the last movement", async () => {
    mockedApi.getMovementSummary.mockResolvedValue(summary());

    const { container } = render(<MonthSummary currency="MXN" />);

    await screen.findByText("Resumen del mes");
    expect(await screen.findByText("Tu total")).toBeInTheDocument();
    expect(screen.getByText("Total de la familia")).toBeInTheDocument();
    expect(screen.getByText("Por categoría")).toBeInTheDocument();
    expect(screen.getByText("Último movimiento")).toBeInTheDocument();
    expect(screen.getByText(/Cena/)).toBeInTheDocument();

    const accessibility = await axe(container);
    expect(accessibility.violations).toHaveLength(0);
  });

  it("hides the family breakdown for admins that already see the whole family", async () => {
    mockedApi.getMovementSummary.mockResolvedValue(summary({ scope: "family" }));

    render(<MonthSummary currency="MXN" />);

    await screen.findByText(/4,?600|3,?200|6,?000/);
    expect(screen.queryByText("Tu total")).not.toBeInTheDocument();
  });

  it("explains the empty state instead of showing zeros", async () => {
    mockedApi.getMovementSummary.mockResolvedValue(
      summary({
        totals: { income: "0.00", expense: "0.00", balance: "0.00" },
        family_totals: { income: "0.00", expense: "0.00", balance: "0.00" },
        by_category: [],
        last_movement: null,
      }),
    );

    render(<MonthSummary currency="MXN" />);

    await screen.findByText("Todavía no hay movimientos este mes.");
    expect(screen.getByRole("button", { name: "Registrar movimiento" })).toBeInTheDocument();
  });

  it("offers a retry when the summary fails", async () => {
    mockedApi.getMovementSummary.mockRejectedValueOnce(new Error("boom"));
    mockedApi.getMovementSummary.mockResolvedValueOnce(summary());

    render(<MonthSummary currency="MXN" />);

    const retry = await screen.findByRole("button", { name: "Reintentar" });
    expect(screen.queryByText("Por categoría")).not.toBeInTheDocument();

    retry.click();

    await screen.findByText("Por categoría");
  });
});