import { fireEvent, screen, waitFor } from "@testing-library/react-native";

import { MovementForm } from "../components/finance/MovementForm";
import { ApiError, api } from "../lib/api";
import { writeCategoriesCache } from "../lib/finance/cache";
import { resetFinanceContextForTests } from "../lib/finance/context";
import { clearSession, saveSession } from "../lib/session";
import type { Category, Movement } from "../lib/types";

import { renderWithProviders } from "./helpers/renderWithProviders";

jest.mock("expo-localization", () => ({
  getLocales: () => [{ languageCode: "es", regionCode: "ES" }],
}));

jest.mock("../lib/api", () => {
  const actual = jest.requireActual("../lib/api");
  return {
    ...actual,
    api: {
      ...actual.api,
      listCategories: jest.fn(),
      createCategory: jest.fn(),
      updateCategory: jest.fn(),
      archiveCategory: jest.fn(),
      createMovement: jest.fn(),
      createProduct: jest.fn(),
    },
  };
});

const mockedApi = api as jest.Mocked<typeof api>;

const expenseCategory: Category = {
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

const savedMovement: Movement = {
  id: "mov-1",
  tipo: "expense",
  monto: "4600.00",
  category: { id: "cat-food", nombre: "Alimentación", icono: "utensils" },
  product: null,
  fecha: "2026-11-30",
  nota: null,
  author: { user_id: "user-1", nombre_visualizacion: "Ana" },
  client_id: null,
  created_at: "2026-11-30T10:00:00Z",
  updated_at: "2026-11-30T10:00:00Z",
  deleted_at: null,
};

async function typeAmount(digits: string[]) {
  for (const digit of digits) {
    await fireEvent.press(screen.getByRole("button", { name: digit }));
  }
}

async function openCategory() {
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Alimentación" })).toBeTruthy(),
  );
  await fireEvent.press(screen.getByRole("button", { name: "Alimentación" }));
  await fireEvent.press(await screen.findByRole("button", { name: "Continuar" }));
}

async function enterChainedAmount() {
  await typeAmount(["2", "5", "0", "0"]);
  await fireEvent.press(screen.getByRole("button", { name: "+" }));
  await typeAmount(["1", "3", "0", "0"]);
  await fireEvent.press(screen.getByRole("button", { name: "+" }));
  await typeAmount(["8", "0", "0"]);
}

async function confirmAmount() {
  const equals = screen.queryByRole("button", { name: "Calcular" });
  if (equals) await fireEvent.press(equals);
  await fireEvent.press(screen.getByRole("button", { name: "Confirmar monto" }));
}

describe("mobile finance flow (US1)", () => {
  beforeEach(() => {
    resetFinanceContextForTests();
    mockedApi.listCategories.mockReset();
    mockedApi.createMovement.mockReset();
    mockedApi.createProduct.mockReset();
    mockedApi.listCategories.mockResolvedValue({ items: [expenseCategory] });
    mockedApi.createMovement.mockResolvedValue(savedMovement);
  });

  it("records a chained expense and confirms locally", async () => {
    const onSaved = jest.fn();
    const onDone = jest.fn();
    await renderWithProviders(
      <MovementForm currency="MXN" locale="es-MX" onSaved={onSaved} onDone={onDone} />,
    );

    await openCategory();
    await enterChainedAmount();
    await confirmAmount();

    await waitFor(() => expect(mockedApi.createMovement).toHaveBeenCalledTimes(1));

    expect(mockedApi.createMovement).toHaveBeenCalledWith(
      expect.objectContaining({
        tipo: "expense",
        monto: "4600.00",
        category_id: "cat-food",
        product_id: null,
        nota: null,
      }),
    );
    expect(screen.getByText("Movimiento guardado.")).toBeTruthy();
    expect(onSaved).toHaveBeenCalledWith(savedMovement);

    await fireEvent.press(screen.getByRole("button", { name: "Ver movimientos" }));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("saves when the keypad confirm button is pressed", async () => {
    const onSaved = jest.fn();
    await renderWithProviders(
      <MovementForm currency="MXN" locale="es-MX" onSaved={onSaved} />,
    );

    await openCategory();
    await enterChainedAmount();
    await confirmAmount();

    await waitFor(() => expect(mockedApi.createMovement).toHaveBeenCalledTimes(1));
    expect(onSaved).toHaveBeenCalledWith(savedMovement);
  });

  it("explains that the amount must be greater than zero", async () => {
    await renderWithProviders(<MovementForm currency="MXN" locale="es-MX" />);

    await openCategory();
    await fireEvent.press(screen.getByRole("button", { name: "Confirmar monto" }));

    expect(screen.getByText("El monto debe ser mayor que cero.")).toBeTruthy();
    expect(mockedApi.createMovement).not.toHaveBeenCalled();
  });

  it("warns about a duplicate without blocking and resends allowing it", async () => {
    mockedApi.createMovement
      .mockRejectedValueOnce(
        new ApiError(409, "errors.details.duplicateMovement", "Ya existe un movimiento."),
      )
      .mockResolvedValueOnce(savedMovement);

    await renderWithProviders(<MovementForm currency="MXN" locale="es-MX" />);

    await openCategory();
    await enterChainedAmount();
    await confirmAmount();

    await waitFor(() => expect(screen.getByText("Posible duplicado")).toBeTruthy());
    expect(screen.getByText(/Ya existe un movimiento con el mismo día/)).toBeTruthy();

    await fireEvent.press(screen.getByRole("button", { name: "Guardar igual" }));

    await waitFor(() => expect(mockedApi.createMovement).toHaveBeenCalledTimes(2));
    expect(mockedApi.createMovement.mock.calls[1][0]).toMatchObject({
      monto: "4600.00",
      allow_duplicate: true,
    });
    await waitFor(() => expect(screen.getByText("Movimiento guardado.")).toBeTruthy());
  });

  it("hides the product field for income", async () => {
    const incomeCategory: Category = {
      ...expenseCategory,
      id: "cat-salary",
      tipo: "income",
      nombre: "Salario",
      icono: "briefcase",
      color_rol: "success",
      seed_key: "salary",
    };
    mockedApi.listCategories.mockResolvedValue({ items: [incomeCategory] });

    await renderWithProviders(<MovementForm currency="MXN" locale="es-MX" />);

    await fireEvent.press(screen.getByRole("tab", { name: "Ingresos" }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Salario" })).toBeTruthy(),
    );
    expect(mockedApi.listCategories).toHaveBeenCalledTimes(1);
    expect(mockedApi.listCategories).toHaveBeenCalledWith();
    await fireEvent.press(screen.getByRole("button", { name: "Salario" }));

    expect(screen.queryByText("Producto (opcional)")).toBeNull();
  });

  it("goes back with Atrás and cancels from the header X", async () => {
    const onCancel = jest.fn();
    await renderWithProviders(
      <MovementForm currency="MXN" locale="es-MX" onCancel={onCancel} />,
    );

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Alimentación" })).toBeTruthy(),
    );
    await fireEvent.press(screen.getByRole("button", { name: "Alimentación" }));
    expect(await screen.findByText("Paso 2 de 3")).toBeTruthy();

    await fireEvent.press(screen.getByRole("button", { name: "Atrás" }));
    expect(await screen.findByText("Paso 1 de 3")).toBeTruthy();

    expect(screen.queryByText("Cancelar")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Cancelar" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("falls back to cached categories when the catalog cannot be loaded", async () => {
    await saveSession({
      access_token: "token",
      refresh_token: "refresh",
      user: { id: "user-cache" } as never,
      needs_profile_setup: false,
      needs_family_setup: false,
    });
    await writeCategoriesCache("user-cache", [expenseCategory]);
    mockedApi.listCategories.mockRejectedValueOnce(new Error("offline"));

    await renderWithProviders(<MovementForm currency="MXN" locale="es-MX" />);

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Alimentación" })).toBeTruthy(),
    );
    await clearSession();
  });

  it("uses a prefetched catalog request without fetching again", async () => {
    await renderWithProviders(
      <MovementForm
        currency="MXN"
        locale="es-MX"
        prefetchedCategories={Promise.resolve([expenseCategory])}
      />,
    );

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Alimentación" })).toBeTruthy(),
    );
    expect(mockedApi.listCategories).not.toHaveBeenCalled();
  });

  it("shows cached categories before the catalog request resolves", async () => {
    await saveSession({
      access_token: "token",
      refresh_token: "refresh",
      user: { id: "user-cache-pending" } as never,
      needs_profile_setup: false,
      needs_family_setup: false,
    });
    await writeCategoriesCache("user-cache-pending", [expenseCategory]);
    let resolveCatalog!: (value: { items: Category[] }) => void;
    mockedApi.listCategories.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveCatalog = resolve;
      }),
    );

    await renderWithProviders(<MovementForm currency="MXN" locale="es-MX" />);

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Alimentación" })).toBeTruthy(),
    );
    resolveCatalog({ items: [expenseCategory] });
    await waitFor(() => expect(mockedApi.listCategories).toHaveBeenCalledTimes(1));
    await clearSession();
  });

  it("refreshes the catalog after creating a category without refetching on tab change", async () => {
    await saveSession({
      access_token: "token",
      refresh_token: "refresh",
      user: { id: "user-1", role: "admin" } as never,
      needs_profile_setup: false,
      needs_family_setup: false,
    });
    const cafe: Category = {
      ...expenseCategory,
      id: "cat-cafe",
      nombre: "Café",
      seed_key: null,
      product_count: 0,
    };
    const income: Category = {
      ...expenseCategory,
      id: "cat-salary",
      tipo: "income",
      nombre: "Salario",
      icono: "briefcase",
      color_rol: "success",
      seed_key: "salary",
    };
    mockedApi.createCategory.mockResolvedValue(cafe);
    mockedApi.listCategories
      .mockResolvedValueOnce({ items: [expenseCategory, income] })
      .mockResolvedValue({ items: [expenseCategory, income, cafe] });

    await renderWithProviders(<MovementForm currency="MXN" locale="es-MX" />);
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Nueva categoría" })).toBeTruthy(),
    );
    await fireEvent.press(screen.getByRole("button", { name: "Nueva categoría" }));
    await fireEvent.changeText(screen.getByLabelText("Nombre"), "Café");
    await fireEvent.press(screen.getByRole("button", { name: "Guardar categoría" }));

    await waitFor(() =>
      expect(mockedApi.createCategory).toHaveBeenCalledWith({
        tipo: "expense",
        nombre: "Café",
        icono: "tag",
        color_rol: "primary",
      }),
    );
    await waitFor(() => expect(mockedApi.listCategories).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.getByRole("button", { name: "Café" })).toBeTruthy());
    expect(screen.getByRole("tab", { name: "Gastos" }).props.accessibilityState).toMatchObject({
      selected: true,
    });

    await fireEvent.press(screen.getByRole("tab", { name: "Ingresos" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Salario" })).toBeTruthy());
    expect(mockedApi.listCategories).toHaveBeenCalledTimes(2);
    await clearSession();
  });
});