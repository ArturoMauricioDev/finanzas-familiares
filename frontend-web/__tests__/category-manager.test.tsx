import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { axe } from "jest-axe";

import { CategoryManager } from "../components/finance/CategoryManager";
import { api } from "../lib/api";
import { useAuthGuard } from "@/hooks/useAuthGuard";
import CategoriesPage from "@/app/(app)/movements/categories/page";

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

jest.mock("@/hooks/useAuthGuard", () => ({
  useAuthGuard: jest.fn(),
}));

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
const mockedUseAuthGuard = useAuthGuard as jest.Mock;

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

const singleProduct = {
  ...food,
  id: "cat-transport",
  nombre: "Transporte",
  icono: "car",
  color_rol: "secondary",
  seed_key: null,
  product_count: 1,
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

describe("web category manager", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    mockedApi.listCategories.mockResolvedValue({
      items: [food, singleProduct, salary, old],
    });
  });

  it("lists only active categories in settings with product counts and icon actions", async () => {
    const { container } = render(<CategoryManager />);

    await screen.findByText("Alimentación");
    expect(screen.getByText("4 productos")).toBeInTheDocument();
    expect(screen.getByText("1 producto")).toBeInTheDocument();
    expect(screen.queryByText("Antigua")).not.toBeInTheDocument();
    expect(screen.queryByText("Salario")).not.toBeInTheDocument();
    expect(mockedApi.listCategories).toHaveBeenCalledWith();

    expect(screen.queryByRole("button", { name: "Nueva categoría" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Archivar" })).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Editar" })).toHaveLength(2);
    expect(screen.getAllByRole("button", { name: "Eliminar" })).toHaveLength(2);

    const foodRow = screen.getByText("Alimentación").closest("li") as HTMLElement;
    const editButton = within(foodRow).getByRole("button", { name: "Editar" });
    expect(editButton).toHaveClass("min-h-12", "min-w-12");
    const visual = editButton.querySelector("span");
    expect(visual).toHaveClass("h-8", "w-8");
    expect(editButton.querySelector("svg")).toHaveStyle({ width: "18px", height: "18px" });

    fireEvent.click(screen.getByRole("tab", { name: "Ingresos" }));
    expect(screen.getByText("Salario")).toBeInTheDocument();
    expect(screen.getByText("Sin productos")).toBeInTheDocument();
    expect(screen.queryByText("Alimentación")).not.toBeInTheDocument();

    const accessibility = await axe(container);
    expect(accessibility.violations).toHaveLength(0);
  });

  it("renders the create screen with type, name, icon and color only", async () => {
    mockedApi.createCategory.mockResolvedValue({
      ...salary,
      id: "cat-bonus",
      nombre: "Bono",
      seed_key: null,
      product_count: 0,
    });
    const onChanged = jest.fn();
    const onDone = jest.fn();

    const { container } = render(
      <CategoryManager
        mode="create"
        initialTipo="income"
        onChanged={onChanged}
        onDone={onDone}
      />,
    );

    expect(mockedApi.listCategories).not.toHaveBeenCalled();
    expect(screen.getByRole("tab", { name: "Ingresos" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.queryByText("Salario")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Editar" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Eliminar" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Archivar" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Nueva categoría" })).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "Bono" } });
    fireEvent.click(screen.getByRole("button", { name: "Comida" }));
    fireEvent.click(screen.getByRole("button", { name: "Éxito" }));
    fireEvent.click(screen.getByRole("button", { name: "Guardar categoría" }));

    await waitFor(() =>
      expect(mockedApi.createCategory).toHaveBeenCalledWith({
        tipo: "income",
        nombre: "Bono",
        icono: "utensils",
        color_rol: "success",
      }),
    );
    expect(onChanged).toHaveBeenCalled();
    expect(onDone).toHaveBeenCalled();

    const accessibility = await axe(container);
    expect(accessibility.violations).toHaveLength(0);
  });

  it("validates the category name before creating", async () => {
    const onDone = jest.fn();
    render(<CategoryManager mode="create" onDone={onDone} />);

    fireEvent.click(screen.getByRole("button", { name: "Guardar categoría" }));

    expect(await screen.findByText("Elige una categoría.")).toBeInTheDocument();
    expect(mockedApi.createCategory).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
  });

  it("opens the edit modal with name, icon and color, saves all three fields and returns focus", async () => {
    mockedApi.updateCategory.mockResolvedValue({
      ...food,
      nombre: "Súper",
      icono: "car",
      color_rol: "secondary",
    });
    const onChanged = jest.fn();

    render(<CategoryManager onChanged={onChanged} />);
    const name = await screen.findByText("Alimentación");
    const row = name.closest("li") as HTMLElement;
    const editButton = within(row).getByRole("button", { name: "Editar" });

    fireEvent.click(editButton);
    const dialog = document.querySelector("dialog") as HTMLDialogElement;
    expect(dialog.open).toBe(true);
    expect(within(dialog).getByRole("heading", { name: "Editar categoría" })).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Nombre")).toHaveValue("Alimentación");
    expect(within(dialog).getByLabelText("Nombre")).toHaveFocus();
    expect(within(dialog).getByRole("button", { name: "Comida" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(within(dialog).getByRole("button", { name: "Principal" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    fireEvent.change(within(dialog).getByLabelText("Nombre"), { target: { value: "Súper" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Coche" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Secundario" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Guardar" }));

    await waitFor(() =>
      expect(mockedApi.updateCategory).toHaveBeenCalledWith("cat-food", {
        nombre: "Súper",
        icono: "car",
        color_rol: "secondary",
      }),
    );
    await screen.findByText("Categoría actualizada.");
    expect(screen.getByText("Súper")).toBeInTheDocument();
    expect(onChanged).toHaveBeenCalled();
    await waitFor(() => expect(editButton).toHaveFocus());
  });

  it("cancels the edit modal without calling the API and returns focus", async () => {
    render(<CategoryManager />);
    const name = await screen.findByText("Alimentación");
    const row = name.closest("li") as HTMLElement;
    const editButton = within(row).getByRole("button", { name: "Editar" });

    fireEvent.click(editButton);
    const dialog = document.querySelector("dialog") as HTMLDialogElement;
    expect(dialog.open).toBe(true);
    fireEvent.change(within(dialog).getByLabelText("Nombre"), { target: { value: "Súper" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancelar" }));

    await waitFor(() => expect(dialog.open).toBe(false));
    expect(mockedApi.updateCategory).not.toHaveBeenCalled();
    expect(screen.getByText("Alimentación")).toBeInTheDocument();
    await waitFor(() => expect(editButton).toHaveFocus());
  });

  it("shows an error inside the edit modal and retries without closing it", async () => {
    mockedApi.updateCategory
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce({ ...food, nombre: "Súper" });

    render(<CategoryManager />);
    const name = await screen.findByText("Alimentación");
    const row = name.closest("li") as HTMLElement;
    fireEvent.click(within(row).getByRole("button", { name: "Editar" }));

    const dialog = document.querySelector("dialog") as HTMLDialogElement;
    expect(dialog.open).toBe(true);
    fireEvent.change(within(dialog).getByLabelText("Nombre"), { target: { value: "Súper" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Guardar" }));

    expect(await within(dialog).findByText("offline")).toBeInTheDocument();
    expect(dialog.open).toBe(true);
    fireEvent.click(within(dialog).getByRole("button", { name: "Reintentar" }));

    await waitFor(() => expect(mockedApi.updateCategory).toHaveBeenCalledTimes(2));
    await screen.findByText("Categoría actualizada.");
  });

  it("deletes logically after an inline confirmation that names the category", async () => {
    mockedApi.archiveCategory.mockResolvedValue({ ...food, archived_at: "2026-11-30T10:00:00Z" });
    const onChanged = jest.fn();

    render(<CategoryManager onChanged={onChanged} />);
    const name = await screen.findByText("Alimentación");
    const row = name.closest("li") as HTMLElement;

    fireEvent.click(within(row).getByRole("button", { name: "Eliminar" }));
    const confirmation = screen.getByText(/¿Eliminar «Alimentación»\?/);
    expect(confirmation).toBeInTheDocument();

    const confirmCard = confirmation.closest("li") as HTMLElement;
    fireEvent.click(within(confirmCard).getByRole("button", { name: "Eliminar" }));

    await waitFor(() => expect(mockedApi.archiveCategory).toHaveBeenCalledWith("cat-food"));
    await waitFor(() => expect(screen.queryByText("Alimentación")).not.toBeInTheDocument());
    expect(onChanged).toHaveBeenCalled();
  });

  it("shows a retry action when loading fails and recovers", async () => {
    mockedApi.listCategories
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce({ items: [food] });

    render(<CategoryManager />);

    expect(await screen.findByText("offline")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByText("Alimentación")).toBeInTheDocument();
  });

  it("reuses settings for admins on the direct route and explains adminOnly to members", async () => {
    mockedUseAuthGuard.mockReturnValue({
      session: { user: { id: "user-1", role: "admin" } },
      ready: true,
    });
    const { unmount } = render(<CategoriesPage />);
    expect(await screen.findByText("4 productos")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Nueva categoría" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Archivar" })).not.toBeInTheDocument();
    unmount();

    mockedApi.listCategories.mockClear();
    mockedUseAuthGuard.mockReturnValue({
      session: { user: { id: "user-1", role: "member" } },
      ready: true,
    });
    render(<CategoriesPage />);
    expect(
      screen.getByText("Solo quien administra la familia puede gestionar el catálogo."),
    ).toBeInTheDocument();
    expect(mockedApi.listCategories).not.toHaveBeenCalled();
  });
});
