import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { axe } from "jest-axe";

import { CategoryManager } from "../components/finance/CategoryManager";
import { api } from "../lib/api";

jest.mock("../lib/api", () => {
  class MockApiError extends Error {
    status = 0;
    messageKey: string | null = null;
  }
  return {
    ApiError: MockApiError,
    api: {
      listCategories: jest.fn(),
      createCategory: jest.fn(),
      updateCategory: jest.fn(),
      archiveCategory: jest.fn(),
    },
  };
});

const mockedApi = api as unknown as Record<string, jest.Mock>;

const food = {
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

const salary = {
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

const old = {
  id: "cat-old",
  tipo: "expense",
  nombre: "Antigua",
  icono: "tag",
  color_rol: "secondary",
  orden: 9,
  seed_key: null,
  archived_at: "2026-11-01T10:00:00Z",
  product_count: 0,
};

function dialogs(): HTMLElement[] {
  return Array.from(document.querySelectorAll("dialog")) as HTMLElement[];
}

describe("web category manager", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    mockedApi.listCategories.mockResolvedValue({ items: [food, salary, old] });
  });

  it("lists the family catalog, including archived categories", async () => {
    const { container } = render(<CategoryManager />);

    await screen.findByText("Alimentación");
    expect(screen.getByText("Antigua")).toBeInTheDocument();
    expect(screen.getByText("Archivada")).toBeInTheDocument();
    expect(screen.queryByText("Salario")).not.toBeInTheDocument();
    expect(mockedApi.listCategories).toHaveBeenCalledWith({ includeArchived: true });

    fireEvent.click(screen.getByRole("tab", { name: "Ingresos" }));
    expect(screen.getByText("Salario")).toBeInTheDocument();

    const accessibility = await axe(container);
    expect(accessibility.violations).toHaveLength(0);
  });

  it("creates a category with the closed icon and color catalogs", async () => {
    mockedApi.createCategory.mockResolvedValue({
      ...food,
      id: "cat-cafe",
      nombre: "Café",
      seed_key: null,
      product_count: 0,
    });

    render(<CategoryManager />);
    await screen.findByText("Alimentación");

    fireEvent.click(screen.getByRole("button", { name: "Nueva categoría" }));
    const createDialog = within(dialogs()[0]);
    fireEvent.change(createDialog.getByLabelText("Nombre"), { target: { value: "Café" } });
    fireEvent.click(createDialog.getByRole("button", { name: "Comida" }));
    fireEvent.click(createDialog.getByRole("button", { name: "Éxito" }));
    fireEvent.click(createDialog.getByRole("button", { name: "Guardar categoría" }));

    await waitFor(() =>
      expect(mockedApi.createCategory).toHaveBeenCalledWith({
        tipo: "expense",
        nombre: "Café",
        icono: "utensils",
        color_rol: "success",
      }),
    );
    await screen.findByText("Categoría creada.");
  });

  it("renames a category in place", async () => {
    mockedApi.updateCategory.mockResolvedValue({ ...food, nombre: "Súper" });

    render(<CategoryManager />);
    const name = await screen.findByText("Alimentación");
    const row = name.closest("li") as HTMLElement;

    fireEvent.click(within(row).getByRole("button", { name: "Renombrar" }));
    fireEvent.change(within(row).getByLabelText("Nombre"), { target: { value: "Súper" } });
    fireEvent.click(within(row).getByRole("button", { name: "Guardar" }));

    await waitFor(() =>
      expect(mockedApi.updateCategory).toHaveBeenCalledWith("cat-food", { nombre: "Súper" }),
    );
    await screen.findByText("Categoría actualizada.");
  });

  it("archives only after a confirmation that names the category", async () => {
    mockedApi.archiveCategory.mockResolvedValue({ ...food, archived_at: "2026-11-30T10:00:00Z" });

    render(<CategoryManager />);
    const name = await screen.findByText("Alimentación");
    const row = name.closest("li") as HTMLElement;

    fireEvent.click(within(row).getByRole("button", { name: "Archivar" }));
    expect(screen.getByText(/¿Archivar «Alimentación»\?/)).toBeInTheDocument();

    const confirmDialog = within(dialogs()[1]);
    fireEvent.click(confirmDialog.getByRole("button", { name: "Archivar" }));

    await waitFor(() => expect(mockedApi.archiveCategory).toHaveBeenCalledWith("cat-food"));
  });
});