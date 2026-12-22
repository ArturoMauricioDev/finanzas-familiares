import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { axe } from "jest-axe";

import MovementsPage from "../app/(app)/movements/page";
import { api } from "../lib/api";
import { refreshCategories, refreshFamily } from "../lib/finance/context";

const push = jest.fn();
const prefetch = jest.fn();

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push, prefetch, replace: jest.fn() }),
}));

jest.mock("../hooks/useAuthGuard", () => ({
  useAuthGuard: () => ({
    session: { user: { id: "user-1", role: "admin", nombre_visualizacion: "Ana" } },
    ready: true,
  }),
}));

jest.mock("../hooks/useOfflineSync", () => ({
  useOfflineSync: () => ({ pending: 0, orphans: 0, syncing: false, flush: jest.fn() }),
}));

jest.mock("../lib/finance/context", () => ({
  refreshCategories: jest.fn(),
  refreshFamily: jest.fn(),
}));

jest.mock("../components/finance/MonthCloseBanner", () => ({
  MonthCloseBanner: () => null,
}));

jest.mock("../lib/api", () => ({
  ApiError: class MockApiError extends Error {
    status = 0;
  },
  api: {
    listMovements: jest.fn(),
    listProducts: jest.fn(),
  },
}));

const mockedApi = api as unknown as Record<string, jest.Mock>;
const mockedRefreshCategories = refreshCategories as jest.Mock;
const mockedRefreshFamily = refreshFamily as jest.Mock;

const category = {
  id: "cat-food",
  tipo: "expense",
  nombre: "Alimentación",
  icono: "utensils",
  color_rol: "primary",
  orden: 0,
  seed_key: "food",
  archived_at: null,
  product_count: 0,
};

const emptyList = {
  period: "2026-12",
  scope: "family",
  editable: true,
  days: [],
  totals: { income: "0.00", expense: "0.00", balance: "0.00" },
  family_totals: { income: "0.00", expense: "0.00", balance: "0.00" },
  total_count: 0,
  limit: 50,
  offset: 0,
  has_more: false,
};

describe("web movements filters section", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedApi.listMovements.mockResolvedValue(emptyList);
    mockedApi.listProducts.mockResolvedValue({ items: [] });
    mockedRefreshCategories.mockResolvedValue([category]);
    mockedRefreshFamily.mockResolvedValue({
      family: { id: "family-1", nombre: "Familia", moneda_local: "MXN" },
      members: [
        {
          user_id: "user-1",
          nombre_visualizacion: "Ana",
          role: "admin",
          estado: "activo",
        },
      ],
    });
  });

  it("hides filters by default and toggles the section with the Filters button", async () => {
    const { container } = render(<MovementsPage />);

    await waitFor(() => expect(mockedApi.listMovements).toHaveBeenCalled());
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Filtros" })).toBeInTheDocument(),
    );
    expect(screen.queryByLabelText("Categoría")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Buscar por descripción o producto")).not.toBeInTheDocument();

    const filterButton = screen.getByRole("button", { name: "Filtros" });
    expect(filterButton).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(filterButton);
    expect(screen.getByRole("button", { name: "Filtros" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    expect(screen.getByLabelText("Categoría")).toBeInTheDocument();
    expect(screen.getByLabelText("Integrante")).toBeInTheDocument();
    expect(screen.getByLabelText("Buscar por descripción o producto")).toBeInTheDocument();

    const accessibility = await axe(container);
    expect(accessibility.violations).toHaveLength(0);

    fireEvent.change(screen.getByLabelText("Categoría"), { target: { value: "cat-food" } });
    await waitFor(() =>
      expect(mockedApi.listMovements).toHaveBeenLastCalledWith(
        expect.objectContaining({ categoryId: "cat-food" }),
      ),
    );

    const activeButton = screen.getByRole("button", { name: "Filtros (activos)" });
    expect(activeButton).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(activeButton);

    expect(screen.queryByLabelText("Categoría")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Buscar por descripción o producto")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Filtros (activos)" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(mockedApi.listMovements).toHaveBeenLastCalledWith(
      expect.objectContaining({ categoryId: "cat-food" }),
    );
  });
});
