import { fireEvent, screen, waitFor } from "@testing-library/react-native";

import MovementsScreen from "../app/(app)/(tabs)/movements";
import { MonthTotals } from "../components/finance/MonthTotals";
import { MovementList } from "../components/finance/MovementList";
import { Button } from "../components/ui";
import { api } from "../lib/api";
import type {
  Category,
  FamilyDetail,
  Movement,
  MovementListResponse,
} from "../lib/types";

import { renderWithProviders } from "./helpers/renderWithProviders";

jest.mock("expo-localization", () => ({
  getLocales: () => [{ languageCode: "es", regionCode: "ES" }],
}));

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };

jest.mock("expo-router", () => ({
  useRouter: () => mockRouter,
}));

jest.mock("../hooks/useAuthGuard", () => {
  const session = {
    user: { id: "user-1", nombre_visualizacion: "Ana", role: "admin" },
  };
  return { useAuthGuard: () => ({ session, ready: true }) };
});

jest.mock("../lib/api", () => {
  const actual = jest.requireActual("../lib/api");
  return {
    ...actual,
    api: {
      ...actual.api,
      getFamily: jest.fn(),
      listCategories: jest.fn(),
      listProducts: jest.fn(),
      listMovements: jest.fn(),
    },
  };
});

const mockedApi = api as jest.Mocked<typeof api>;

const foodCategory: Category = {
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

const family: FamilyDetail = {
  family: {
    id: "family-1",
    nombre: "Familia Pérez",
    moneda_local: "MXN",
    creado_por: "user-1",
    fecha_creacion: "2026-01-01T00:00:00Z",
  },
  members: [
    {
      user_id: "user-1",
      nombre_visualizacion: "Ana",
      foto_avatar: null,
      role: "admin",
      parentesco: null,
      estado: "activo",
    },
    {
      user_id: "user-2",
      nombre_visualizacion: "Luis",
      foto_avatar: null,
      role: "member",
      parentesco: null,
      estado: "activo",
    },
  ],
  member_count: 2,
  puesta_en_marcha_vista: false,
};

function movement(id: string, fecha: string, monto: string, nombre = "Alimentación"): Movement {
  return {
    id,
    tipo: "expense",
    monto,
    category: { id: "cat-food", nombre, icono: "utensils" },
    product: null,
    fecha,
    nota: null,
    author: { user_id: "user-1", nombre_visualizacion: "Ana" },
    client_id: null,
    created_at: `${fecha}T10:00:00Z`,
    updated_at: `${fecha}T10:00:00Z`,
    deleted_at: null,
  };
}

const listResponse: MovementListResponse = {
  period: "2026-11",
  scope: "self",
  editable: true,
  days: [
    {
      fecha: "2026-11-30",
      totals: { income: "0.00", expense: "300.00", balance: "-300.00" },
      movements: [movement("m2", "2026-11-30", "300.00", "Transporte")],
    },
    {
      fecha: "2026-11-29",
      totals: { income: "0.00", expense: "200.00", balance: "-200.00" },
      movements: [movement("m1", "2026-11-29", "200.00")],
    },
  ],
  totals: { income: "0.00", expense: "500.00", balance: "-500.00" },
  family_totals: { income: "1000.00", expense: "800.00", balance: "200.00" },
  total_count: 2,
  limit: 100,
  offset: 0,
  has_more: false,
};

describe("mobile MovementList", () => {
  it("groups movements by day with a day subtotal", async () => {
    await renderWithProviders(
      <MovementList
        days={listResponse.days}
        currency="MXN"
        locale="es-MX"
        showAuthor={false}
        emptyTitle="Sin movimientos"
        emptyDescription="Registra tu primer movimiento."
      />,
    );

    expect(screen.getByText("Alimentación")).toBeTruthy();
    expect(screen.getByText("Transporte")).toBeTruthy();
    expect(screen.getAllByText(/Subtotal del día/)).toHaveLength(2);
  });

  it("shows the empty state with the register action", async () => {
    const onAction = jest.fn();
    await renderWithProviders(
      <MovementList
        days={[]}
        currency="MXN"
        locale="es-MX"
        emptyTitle="Aún no hay movimientos este mes"
        emptyDescription="Registra tu primer gasto o ingreso para verlo aquí."
        emptyAction={<Button title="Registrar movimiento" onPress={onAction} />}
      />,
    );

    expect(screen.getByText("Aún no hay movimientos este mes")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Registrar movimiento" }));
    expect(onAction).toHaveBeenCalledTimes(1);
  });
});

describe("mobile MonthTotals", () => {
  it("separates the member's own totals from the family totals", async () => {
    await renderWithProviders(
      <MonthTotals
        totals={{ income: "0.00", expense: "500.00", balance: "-500.00" }}
        familyTotals={{ income: "1000.00", expense: "800.00", balance: "200.00" }}
        scope="self"
        currency="MXN"
        locale="es-MX"
      />,
    );

    expect(screen.getByText("Tu total")).toBeTruthy();
    expect(screen.getByText("Total de la familia")).toBeTruthy();
  });

  it("hides the split for an admin viewing the whole family", async () => {
    await renderWithProviders(
      <MonthTotals
        totals={{ income: "1000.00", expense: "800.00", balance: "200.00" }}
        familyTotals={{ income: "1000.00", expense: "800.00", balance: "200.00" }}
        scope="family"
        currency="MXN"
        locale="es-MX"
      />,
    );

    expect(screen.queryByText("Tu total")).toBeNull();
    expect(screen.queryByText("Total de la familia")).toBeNull();
  });
});

describe("mobile movements screen", () => {
  beforeEach(() => {
    mockedApi.getFamily.mockReset();
    mockedApi.listCategories.mockReset();
    mockedApi.listProducts.mockReset();
    mockedApi.listMovements.mockReset();
    mockedApi.getFamily.mockResolvedValue(family);
    mockedApi.listCategories.mockResolvedValue({ items: [foodCategory] });
    mockedApi.listProducts.mockResolvedValue({
      items: [{ id: "prod-1", category_id: "cat-food", nombre: "Leche" }],
    });
    mockedApi.listMovements.mockResolvedValue(listResponse);
  });

  it("keeps filters hidden by default and toggles them with the Filters button", async () => {
    await renderWithProviders(<MovementsScreen />);

    await waitFor(() => expect(mockedApi.listMovements).toHaveBeenCalledTimes(1));
    const title = screen.getByRole("header", { name: "Movimientos" });
    expect(title.parent?.children).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Alimentación" })).toBeNull();
    expect(screen.queryByLabelText("Buscar por descripción o producto")).toBeNull();

    const filterButton = screen.getByRole("button", { name: "Filtros" });
    expect(filterButton.props.accessibilityState).toMatchObject({ expanded: false });

    await fireEvent.press(filterButton);
    expect(screen.getByRole("button", { name: "Filtros" }).props.accessibilityState).toMatchObject({
      expanded: true,
    });
    expect(screen.getByRole("button", { name: "Alimentación" })).toBeTruthy();
    expect(screen.getByLabelText("Buscar por descripción o producto")).toBeTruthy();

    await fireEvent.press(screen.getByRole("button", { name: "Alimentación" }));
    await waitFor(() =>
      expect(mockedApi.listMovements).toHaveBeenLastCalledWith(
        expect.objectContaining({ categoryId: "cat-food" }),
      ),
    );

    const activeButton = screen.getByRole("button", { name: "Filtros (activos)" });
    await fireEvent.press(activeButton);
    expect(screen.queryByRole("button", { name: "Alimentación" })).toBeNull();
    expect(screen.queryByLabelText("Buscar por descripción o producto")).toBeNull();
    expect(
      screen.getByRole("button", { name: "Filtros (activos)" }).props.accessibilityState,
    ).toMatchObject({ expanded: false });
    expect(mockedApi.listMovements).toHaveBeenLastCalledWith(
      expect.objectContaining({ categoryId: "cat-food" }),
    );
  });

  it("loads the month, filters by category and searches by text", async () => {
    await renderWithProviders(<MovementsScreen />);

    await waitFor(() => expect(mockedApi.listMovements).toHaveBeenCalledTimes(1));
    expect(screen.getAllByText("Alimentación").length).toBeGreaterThan(0);
    await fireEvent.press(screen.getByRole("button", { name: "Filtros" }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Alimentación" })).toBeTruthy(),
    );
    await fireEvent.press(screen.getByRole("button", { name: "Alimentación" }));

    await waitFor(() =>
      expect(mockedApi.listMovements).toHaveBeenLastCalledWith(
        expect.objectContaining({ period: expect.any(String), categoryId: "cat-food" }),
      ),
    );

    await fireEvent.changeText(
      screen.getByLabelText("Buscar por descripción o producto"),
      "leche",
    );

    await waitFor(
      () =>
        expect(mockedApi.listMovements).toHaveBeenLastCalledWith(
          expect.objectContaining({ categoryId: "cat-food", q: "leche" }),
        ),
      { timeout: 1500 },
    );
  });

  it("filters by product and author for administrators", async () => {
    await renderWithProviders(<MovementsScreen />);

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Filtros" })).toBeTruthy(),
    );
    await fireEvent.press(screen.getByRole("button", { name: "Filtros" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Alimentación" })).toBeTruthy(),
    );
    await fireEvent.press(screen.getByRole("button", { name: "Alimentación" }));

    await waitFor(() => expect(mockedApi.listProducts).toHaveBeenCalledWith("cat-food"));
    await waitFor(() => expect(screen.getByRole("button", { name: "Leche" })).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: "Leche" }));

    await waitFor(() =>
      expect(mockedApi.listMovements).toHaveBeenLastCalledWith(
        expect.objectContaining({ categoryId: "cat-food", productId: "prod-1" }),
      ),
    );

    await fireEvent.press(screen.getByRole("button", { name: "Ana" }));
    await waitFor(() =>
      expect(mockedApi.listMovements).toHaveBeenLastCalledWith(
        expect.objectContaining({ authorUserId: "user-1" }),
      ),
    );
  });

  it("offers a retry action when the month cannot be loaded", async () => {
    mockedApi.listMovements.mockRejectedValueOnce(
      Object.assign(new Error("network"), { status: 0 }),
    );
    await renderWithProviders(<MovementsScreen />);

    await waitFor(() => expect(screen.getByText("Reintentar")).toBeTruthy());
    expect(mockedApi.listMovements).toHaveBeenCalledTimes(1);
  });
});