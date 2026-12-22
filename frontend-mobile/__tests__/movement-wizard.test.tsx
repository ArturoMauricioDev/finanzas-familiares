import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { AccessibilityInfo, StyleSheet } from "react-native";

import { MovementForm } from "../components/finance/MovementForm";
import { api } from "../lib/api";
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
      updateMovement: jest.fn(),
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

const incomeCategory: Category = {
  ...expenseCategory,
  id: "cat-salary",
  tipo: "income",
  nombre: "Salario",
  icono: "briefcase",
  color_rol: "success",
  seed_key: "salary",
};

const savedMovement: Movement = {
  id: "mov-1",
  tipo: "expense",
  monto: "3800.00",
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

async function pickCategory(name = "Alimentación") {
  await waitFor(() => expect(screen.getByRole("button", { name })).toBeTruthy());
  await fireEvent.press(screen.getByRole("button", { name }));
}

async function typeAmount(digits: string[]) {
  for (const digit of digits) {
    await fireEvent.press(screen.getByRole("button", { name: digit }));
  }
}

async function reachAmountStep() {
  await pickCategory();
  await fireEvent.press(await screen.findByRole("button", { name: "Continuar" }));
}

describe("mobile movement wizard", () => {
  beforeEach(async () => {
    await clearSession();
    mockedApi.listCategories.mockReset();
    mockedApi.createCategory.mockReset();
    mockedApi.updateCategory.mockReset();
    mockedApi.archiveCategory.mockReset();
    mockedApi.createMovement.mockReset();
    mockedApi.createProduct.mockReset();
    mockedApi.updateMovement.mockReset();
    mockedApi.listCategories.mockResolvedValue({
      items: [expenseCategory, incomeCategory],
    });
    mockedApi.createMovement.mockResolvedValue(savedMovement);
    jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => {});
  });

  afterEach(async () => {
    await clearSession();
    jest.restoreAllMocks();
  });

  async function saveRole(role: "admin" | "member") {
    await saveSession({
      access_token: "token",
      refresh_token: "refresh",
      user: { id: "user-1", role } as never,
      needs_profile_setup: false,
      needs_family_setup: false,
    });
  }

  it("advances from categories to details and then to the amount step", async () => {
    await renderWithProviders(<MovementForm currency="MXN" locale="es-MX" />);

    await waitFor(() => expect(screen.getByText("Paso 1 de 3")).toBeTruthy());
    expect(screen.queryByText("Calculadora de monto")).toBeNull();

    await pickCategory();

    expect(await screen.findByText("Paso 2 de 3")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Continuar" })).toBeTruthy();
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith("Paso 2 de 3");

    await fireEvent.press(screen.getByRole("button", { name: "Continuar" }));

    expect(await screen.findByText("Paso 3 de 3")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Guardar movimiento" })).toBeNull();
  });

  it("does not advance when switching tabs", async () => {
    await renderWithProviders(<MovementForm currency="MXN" locale="es-MX" />);

    await waitFor(() => expect(screen.getByText("Paso 1 de 3")).toBeTruthy());
    await fireEvent.press(screen.getByRole("tab", { name: "Ingresos" }));

    await waitFor(() => expect(screen.getByRole("button", { name: "Salario" })).toBeTruthy());
    expect(screen.getByText("Paso 1 de 3")).toBeTruthy();
    expect(screen.queryByText("Paso 2 de 3")).toBeNull();
  });

  it("uses Atrás on details and amount steps and returns without losing the category", async () => {
    await renderWithProviders(<MovementForm currency="MXN" locale="es-MX" />);
    await pickCategory();

    const detailsBack = await screen.findByRole("button", { name: "Atrás" });
    expect(screen.queryByRole("button", { name: "Volver" })).toBeNull();
    await fireEvent.press(detailsBack);
    expect(await screen.findByText("Paso 1 de 3")).toBeTruthy();

    await pickCategory();
    await fireEvent.press(await screen.findByRole("button", { name: "Continuar" }));
    expect(await screen.findByText("Paso 3 de 3")).toBeTruthy();
    const amountBack = screen.getByRole("button", { name: "Atrás" });
    expect(screen.queryByRole("button", { name: "Volver" })).toBeNull();
    await fireEvent.press(amountBack);
    expect(await screen.findByText("Paso 2 de 3")).toBeTruthy();
  });

  it("shows a single cancel X in every step and cancels immediately without confirmation", async () => {
    const onCancel = jest.fn();
    await renderWithProviders(
      <MovementForm currency="MXN" locale="es-MX" onCancel={onCancel} />,
    );

    await waitFor(() => expect(screen.getByText("Paso 1 de 3")).toBeTruthy());
    expect(screen.getAllByRole("button", { name: "Cancelar" })).toHaveLength(1);
    expect(screen.queryByText("Cancelar")).toBeNull();
    const cancel = screen.getByRole("button", { name: "Cancelar" });
    expect(cancel).toHaveStyle({ minHeight: 48, minWidth: 48 });
    await fireEvent.press(cancel);
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).toBeNull();

    await pickCategory();
    expect(await screen.findByText("Paso 2 de 3")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Cancelar" })).toHaveLength(1);
    await fireEvent.press(screen.getByRole("button", { name: "Cancelar" }));
    expect(onCancel).toHaveBeenCalledTimes(2);

    await fireEvent.press(screen.getByRole("button", { name: "Continuar" }));
    expect(await screen.findByText("Paso 3 de 3")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Cancelar" })).toHaveLength(1);
    await fireEvent.press(screen.getByRole("button", { name: "Cancelar" }));
    expect(onCancel).toHaveBeenCalledTimes(3);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("disables the cancel X while saving", async () => {
    let resolveSave!: (value: Movement) => void;
    mockedApi.createMovement.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveSave = resolve;
      }),
    );
    await renderWithProviders(<MovementForm currency="MXN" locale="es-MX" />);

    await reachAmountStep();
    await typeAmount(["2", "5", "0", "0"]);
    await fireEvent.press(screen.getByRole("button", { name: "Confirmar monto" }));
    await waitFor(() => expect(mockedApi.createMovement).toHaveBeenCalledTimes(1));

    expect(screen.getByRole("button", { name: "Cancelar" })).toBeDisabled();

    resolveSave(savedMovement);
    await waitFor(() => expect(screen.getByRole("button", { name: "Cancelar" })).toBeEnabled());
  });

  it("starts the description collapsed and keeps its text", async () => {
    await renderWithProviders(<MovementForm currency="MXN" locale="es-MX" />);
    await pickCategory();

    const expand = await screen.findByRole("button", { name: "Mostrar descripción" });
    expect(expand.props.accessibilityState).toMatchObject({ expanded: false });
    expect(screen.queryByLabelText("Descripción (opcional)")).toBeNull();

    await fireEvent.press(expand);
    await fireEvent.changeText(
      screen.getByLabelText("Descripción (opcional)"),
      "Compra semanal",
    );
    await fireEvent.press(screen.getByRole("button", { name: "Ocultar descripción" }));

    expect(screen.queryByLabelText("Descripción (opcional)")).toBeNull();
    expect(screen.getByText("Descripción (opcional)")).toBeTruthy();

    await fireEvent.press(screen.getByRole("button", { name: "Mostrar descripción" }));
    expect(screen.getByLabelText("Descripción (opcional)")).toHaveDisplayValue(
      "Compra semanal",
    );
  });

  it("resolves with = and saves with ✓ in the same step", async () => {
    const onSaved = jest.fn();
    await renderWithProviders(
      <MovementForm currency="MXN" locale="es-MX" onSaved={onSaved} />,
    );

    await reachAmountStep();
    await typeAmount(["2", "5", "0", "0"]);
    await fireEvent.press(screen.getByRole("button", { name: "+" }));
    await typeAmount(["1", "3", "0", "0"]);
    await fireEvent.press(screen.getByRole("button", { name: "Calcular" }));

    expect(screen.queryByRole("button", { name: "Calcular" })).toBeNull();

    await fireEvent.press(screen.getByRole("button", { name: "Confirmar monto" }));

    await waitFor(() => expect(mockedApi.createMovement).toHaveBeenCalledTimes(1));
    expect(mockedApi.createMovement).toHaveBeenCalledWith(
      expect.objectContaining({ monto: "3800.00", category_id: "cat-food" }),
    );
    expect(onSaved).toHaveBeenCalledWith(savedMovement);
  });

  it("explains the amount must be greater than zero", async () => {
    await renderWithProviders(<MovementForm currency="MXN" locale="es-MX" />);

    await reachAmountStep();
    await fireEvent.press(screen.getByRole("button", { name: "Confirmar monto" }));

    expect(await screen.findByText("El monto debe ser mayor que cero.")).toBeTruthy();
    expect(mockedApi.createMovement).not.toHaveBeenCalled();
  });

  it("reviews a read-only movement without saving", async () => {
    await renderWithProviders(
      <MovementForm
        currency="MXN"
        locale="es-MX"
        initial={{ ...savedMovement, fecha: "2026-11-20", monto: "250.00" }}
        readOnly
      />,
    );

    await fireEvent.press(await screen.findByRole("button", { name: "Continuar" }));
    expect(await screen.findByText("Paso 2 de 3")).toBeTruthy();

    await fireEvent.press(screen.getByRole("button", { name: "Continuar" }));
    expect(await screen.findByText("Paso 3 de 3")).toBeTruthy();

    const confirm = screen.getByRole("button", { name: "Confirmar monto" });
    expect(confirm.props.accessibilityState).toMatchObject({ disabled: true });

    await fireEvent.press(confirm);
    expect(mockedApi.updateMovement).not.toHaveBeenCalled();
  });

  it("shows Nueva categoría and Ajustes after the grid only to admins and truncates names", async () => {
    await saveRole("admin");
    await renderWithProviders(<MovementForm currency="MXN" locale="es-MX" />);

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Alimentación" })).toBeTruthy(),
    );
    const label = screen.getByText("Alimentación");
    expect(label.props.numberOfLines).toBe(1);
    expect(label.props.ellipsizeMode).toBe("tail");
    expect(label.props.accessibilityLabel).toBe("Alimentación");
    const createButton = screen.getByRole("button", { name: "Nueva categoría" });
    const settingsButton = screen.getByRole("button", { name: "Ajustes" });
    const createStyle = StyleSheet.flatten(createButton.props.style);
    const settingsStyle = StyleSheet.flatten(settingsButton.props.style);
    expect(createStyle).toMatchObject({ alignSelf: "stretch" });
    expect(settingsStyle).toMatchObject({ alignSelf: "stretch" });
    const actions = createButton.parent;
    expect(actions).toBe(settingsButton.parent);
    expect(StyleSheet.flatten(actions?.props.style)).toMatchObject({ flexDirection: "column" });
    expect(screen.queryByRole("button", { name: "Otros" })).toBeNull();
  });

  it("hides Nueva categoría and Ajustes from members and in read-only mode", async () => {
    await saveRole("member");
    await renderWithProviders(<MovementForm currency="MXN" locale="es-MX" />);
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Alimentación" })).toBeTruthy(),
    );
    expect(screen.queryByRole("button", { name: "Nueva categoría" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Ajustes" })).toBeNull();

    await saveRole("admin");
    await renderWithProviders(
      <MovementForm
        currency="MXN"
        locale="es-MX"
        initial={{ ...savedMovement, fecha: "2026-11-20", monto: "250.00" }}
        readOnly
      />,
    );
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Alimentación" })).toBeTruthy(),
    );
    expect(screen.queryByRole("button", { name: "Nueva categoría" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Ajustes" })).toBeNull();
  });

  it("opens the create screen without a list and keeps the draft", async () => {
    await saveRole("admin");
    const cafe: Category = {
      ...expenseCategory,
      id: "cat-cafe",
      nombre: "Café",
      seed_key: null,
      product_count: 0,
    };
    mockedApi.createCategory.mockResolvedValue(cafe);
    await renderWithProviders(
      <MovementForm
        currency="MXN"
        locale="es-MX"
        draft={{
          tipo: "expense",
          monto: "100",
          fecha: "2026-12-01",
          nota: "Borrador intacto",
        }}
      />,
    );

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Nueva categoría" })).toBeTruthy(),
    );
    await fireEvent.press(screen.getByRole("button", { name: "Nueva categoría" }));
    expect(await screen.findByRole("header", { name: "Nueva categoría" })).toBeTruthy();
    expect(screen.getAllByText("Alimentación")).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Renombrar" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Eliminar" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Archivar" })).toBeNull();
    expect(screen.queryByText("Guardar categoría")).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText("Nombre"), "Café");
    mockedApi.listCategories.mockResolvedValue({
      items: [expenseCategory, incomeCategory, cafe],
    });
    await fireEvent.press(screen.getByRole("button", { name: "Guardar categoría" }));

    await waitFor(() =>
      expect(mockedApi.createCategory).toHaveBeenCalledWith({
        tipo: "expense",
        nombre: "Café",
        icono: "tag",
        color_rol: "primary",
      }),
    );
    await waitFor(() => expect(screen.queryByText("Guardar categoría")).toBeNull());
    await waitFor(() => expect(screen.getByRole("button", { name: "Café" })).toBeTruthy());
    expect(screen.getByText("Paso 1 de 3")).toBeTruthy();

    await pickCategory();
    await fireEvent.press(await screen.findByRole("button", { name: "Mostrar descripción" }));
    expect(screen.getByLabelText("Descripción (opcional)").props.value).toBe("Borrador intacto");
  });

  it("opens settings with product counts and icon actions, without Archivar", async () => {
    await saveRole("admin");
    mockedApi.listCategories.mockResolvedValue({
      items: [{ ...expenseCategory, product_count: 4 }, incomeCategory],
    });
    await renderWithProviders(<MovementForm currency="MXN" locale="es-MX" />);

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Ajustes" })).toBeTruthy(),
    );
    await fireEvent.press(screen.getByRole("button", { name: "Ajustes" }));
    expect(await screen.findByRole("header", { name: "Ajustes" })).toBeTruthy();
    await waitFor(() => expect(screen.getByText("4 productos")).toBeTruthy());
    expect(screen.queryByRole("button", { name: "Archivar" })).toBeNull();
    expect(screen.getByRole("button", { name: "Renombrar" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Eliminar" })).toBeTruthy();

    await fireEvent.press(screen.getByRole("button", { name: "Cerrar" }));
    await waitFor(() => expect(screen.getByText("Paso 1 de 3")).toBeTruthy());
  });
});