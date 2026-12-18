import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";

import { MovementForm } from "../components/finance/MovementForm";
import { api } from "../lib/api";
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
  beforeEach(() => {
    mockedApi.listCategories.mockReset();
    mockedApi.createMovement.mockReset();
    mockedApi.createProduct.mockReset();
    mockedApi.updateMovement.mockReset();
    mockedApi.listCategories.mockResolvedValue({
      items: [expenseCategory, incomeCategory],
    });
    mockedApi.createMovement.mockResolvedValue(savedMovement);
    jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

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
});