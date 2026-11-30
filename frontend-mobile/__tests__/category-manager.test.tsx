import { fireEvent, screen, waitFor } from "@testing-library/react-native";

import { CategoryManager } from "../components/finance/CategoryManager";
import { api } from "../lib/api";
import type { Category } from "../lib/types";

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
    },
  };
});

const mockedApi = api as jest.Mocked<typeof api>;

const food: Category = {
  id: "cat-food",
  tipo: "expense",
  nombre: "Alimentación",
  icono: "utensils",
  color_rol: "primary",
  orden: 0,
  seed_key: "food",
  archived_at: null,
  product_count: 4,
};

const salary: Category = {
  id: "cat-salary",
  tipo: "income",
  nombre: "Salario",
  icono: "briefcase",
  color_rol: "success",
  orden: 0,
  seed_key: "salary",
  archived_at: null,
  product_count: 0,
};

describe("mobile category manager (US4)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedApi.listCategories.mockResolvedValue({ items: [food, salary] });
    mockedApi.createCategory.mockResolvedValue({
      ...food,
      id: "cat-pets",
      nombre: "Mascotas",
      seed_key: null,
      product_count: 0,
    });
    mockedApi.updateCategory.mockResolvedValue({ ...food, nombre: "Comida" });
    mockedApi.archiveCategory.mockResolvedValue({
      ...food,
      archived_at: "2026-11-30T10:00:00Z",
    });
  });

  it("lists the categories of the selected type", async () => {
    await renderWithProviders(<CategoryManager />);

    await waitFor(() => expect(screen.getByText("Alimentación")).toBeTruthy());
    expect(screen.getByText(/Productos: 4/)).toBeTruthy();
    expect(screen.queryByText("Salario")).toBeNull();

    await fireEvent.press(screen.getByRole("tab", { name: "Ingresos" }));

    await waitFor(() => expect(screen.getByText("Salario")).toBeTruthy());
    expect(screen.queryByText("Alimentación")).toBeNull();
  });

  it("creates a category with the chosen name, icon and color", async () => {
    await renderWithProviders(<CategoryManager />);
    await waitFor(() => expect(screen.getByText("Alimentación")).toBeTruthy());

    await fireEvent.press(screen.getByRole("button", { name: "Nueva categoría" }));
    await fireEvent.changeText(screen.getByLabelText("Nombre"), "Mascotas");
    await fireEvent.press(screen.getByRole("button", { name: "Guardar categoría" }));

    await waitFor(() => expect(mockedApi.createCategory).toHaveBeenCalledTimes(1));
    expect(mockedApi.createCategory).toHaveBeenCalledWith({
      tipo: "expense",
      nombre: "Mascotas",
      icono: "tag",
      color_rol: "primary",
    });
    await waitFor(() => expect(screen.getByText("Categoría creada.")).toBeTruthy());
    expect(screen.getByText("Mascotas")).toBeTruthy();
  });

  it("renames a category", async () => {
    await renderWithProviders(<CategoryManager />);
    await waitFor(() => expect(screen.getByText("Alimentación")).toBeTruthy());

    await fireEvent.press(screen.getByRole("button", { name: "Renombrar" }));
    await fireEvent.changeText(screen.getByLabelText("Nombre"), "Comida");
    await fireEvent.press(screen.getByRole("button", { name: "Guardar" }));

    await waitFor(() => expect(mockedApi.updateCategory).toHaveBeenCalledWith("cat-food", {
      nombre: "Comida",
    }));
    await waitFor(() => expect(screen.getByText("Categoría actualizada.")).toBeTruthy());
  });

  it("archives only after confirming with the category name", async () => {
    await renderWithProviders(<CategoryManager />);
    await waitFor(() => expect(screen.getByText("Alimentación")).toBeTruthy());

    await fireEvent.press(screen.getByRole("button", { name: "Archivar" }));
    await waitFor(() =>
      expect(screen.getByText(/¿Archivar «Alimentación»\?/)).toBeTruthy(),
    );

    const buttons = screen.getAllByRole("button", { name: "Archivar" });
    await fireEvent.press(buttons[buttons.length - 1]);

    await waitFor(() => expect(mockedApi.archiveCategory).toHaveBeenCalledWith("cat-food"));
    await waitFor(() => expect(screen.getByText("Archivada")).toBeTruthy());
  });
});