import { fireEvent, screen } from "@testing-library/react-native";

import { HomeSummaryCard } from "../components/finance/HomeSummaryCard";
import type { ErrorDescriptor } from "../lib/errors";
import type { MovementSummaryResponse } from "../lib/types";

import { renderWithProviders } from "./helpers/renderWithProviders";

jest.mock("expo-localization", () => ({
  getLocales: () => [{ languageCode: "es", regionCode: "ES" }],
}));

function summary(overrides: Partial<MovementSummaryResponse> = {}): MovementSummaryResponse {
  return {
    period: "2026-11",
    scope: "family",
    editable: true,
    totals: { income: "1000.00", expense: "800.00", balance: "200.00" },
    family_totals: { income: "1000.00", expense: "800.00", balance: "200.00" },
    by_category: [
      {
        category: { id: "cat-salary", nombre: "Salario", icono: "briefcase" },
        income: "1000.00",
        expense: "0.00",
        total: "1000.00",
      },
      {
        category: { id: "cat-food", nombre: "Alimentación", icono: "utensils" },
        income: "0.00",
        expense: "800.00",
        total: "-800.00",
      },
    ],
    last_movement: {
      id: "mov-1",
      tipo: "expense",
      monto: "800.00",
      category: { id: "cat-food", nombre: "Alimentación", icono: "utensils" },
      product: null,
      fecha: "2026-11-30",
      nota: "Compra semanal",
      author: { user_id: "user-1", nombre_visualizacion: "Ana" },
      client_id: null,
      created_at: "2026-11-30T10:00:00Z",
      updated_at: "2026-11-30T10:00:00Z",
      deleted_at: null,
    },
    ...overrides,
  };
}

const baseProps = {
  currency: "MXN",
  locale: "es-MX",
  loading: false,
  error: null as ErrorDescriptor | null,
  onRetry: jest.fn(),
  onSeeAll: jest.fn(),
};

describe("mobile home summary (US5)", () => {
  it("shows the family month summary for an administrator", async () => {
    const onSeeAll = jest.fn();
    await renderWithProviders(
      <HomeSummaryCard summary={summary()} {...baseProps} onSeeAll={onSeeAll} />,
    );

    expect(screen.getByText("Resumen del mes")).toBeTruthy();
    expect(screen.getByText("Balance")).toBeTruthy();
    expect(screen.getByText(/200[.,]00/)).toBeTruthy();
    expect(screen.getByText("Salario")).toBeTruthy();
    expect(screen.getAllByText("Alimentación").length).toBeGreaterThan(0);
    expect(screen.getByText("Último movimiento")).toBeTruthy();
    expect(screen.queryByText("Total de la familia")).toBeNull();

    await fireEvent.press(screen.getByRole("button", { name: "Ver movimientos" }));
    expect(onSeeAll).toHaveBeenCalledTimes(1);
  });

  it("shows the member's own breakdown with family totals apart", async () => {
    await renderWithProviders(
      <HomeSummaryCard
        summary={summary({
          scope: "self",
          totals: { income: "0.00", expense: "100.00", balance: "-100.00" },
          family_totals: { income: "1000.00", expense: "800.00", balance: "200.00" },
          by_category: [
            {
              category: { id: "cat-food", nombre: "Alimentación", icono: "utensils" },
              income: "0.00",
              expense: "100.00",
              total: "-100.00",
            },
          ],
          last_movement: null,
        })}
        {...baseProps}
      />,
    );

    expect(screen.getByText("Alimentación")).toBeTruthy();
    expect(screen.getByText("Total de la familia")).toBeTruthy();
    expect(screen.getByText(/200[.,]00/)).toBeTruthy();
  });

  it("shows an empty state when the month has no movements", async () => {
    await renderWithProviders(
      <HomeSummaryCard
        summary={summary({ by_category: [], last_movement: null })}
        {...baseProps}
      />,
    );

    expect(screen.getByText("Todavía no hay movimientos este mes.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Ver movimientos" })).toBeTruthy();
  });

  it("shows a load error with retry", async () => {
    const onRetry = jest.fn();
    await renderWithProviders(
      <HomeSummaryCard
        summary={null}
        {...baseProps}
        error={{ status: 0, key: "errors.status.0", fallback: "", source: "api" }}
        onRetry={onRetry}
      />,
    );

    expect(screen.getByText(/conexión/i)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Reintentar" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("shows a loading state", async () => {
    await renderWithProviders(
      <HomeSummaryCard summary={null} {...baseProps} loading />,
    );

    expect(screen.getByText("Cargando...")).toBeTruthy();
  });
});