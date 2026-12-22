import { fireEvent, screen, waitFor } from "@testing-library/react-native";

import { CategoryManager } from "../components/finance/CategoryManager";
import { api } from "../lib/api";
import type { Category } from "../lib/types";
import { useAuthGuard } from "../hooks/useAuthGuard";
import CategoriesScreen from "../app/(app)/movements/categories";

import { renderWithProviders } from "./helpers/renderWithProviders";

jest.mock("expo-localization", () => ({
  getLocales: () => [{ languageCode: "es", regionCode: "ES" }],
}));

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
}));

jest.mock("../hooks/useAuthGuard", () => ({
  useAuthGuard: jest.fn(),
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
const mockedUseAuthGuard = useAuthGuard as jest.Mock;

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

const old: Category = {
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

describe("mobile category manager (US4)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedApi.listCategories.mockResolvedValue({ items: [food, salary, old] });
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

  it("lists active categories of the selected type with product counts and icon actions", async () => {
    await renderWithProviders(<CategoryManager />);

    await waitFor(() => expect(screen.getByText("Alimentación")).toBeTruthy());
    expect(screen.getByText("4 productos")).toBeTruthy();
    expect(screen.queryByText("Antigua")).toBeNull();
    expect(screen.queryByText("Salario")).toBeNull();
    expect(screen.queryByRole("button", { name: "Nueva categoría" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Archivar" })).toBeNull();

    const rename = screen.getByRole("button", { name: "Renombrar" });
    const remove = screen.getByRole("button", { name: "Eliminar" });
    expect(rename).toHaveStyle({ minHeight: 48, minWidth: 48 });
    expect(remove).toHaveStyle({ minHeight: 48, minWidth: 48 });

    await fireEvent.press(screen.getByRole("tab", { name: "Ingresos" }));

    await waitFor(() => expect(screen.getByText("Salario")).toBeTruthy());
    expect(screen.getByText("Sin productos")).toBeTruthy();
    expect(screen.queryByText("Alimentación")).toBeNull();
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

    await renderWithProviders(
      <CategoryManager
        mode="create"
        initialTipo="income"
        onChanged={onChanged}
        onDone={onDone}
      />,
    );

    expect(mockedApi.listCategories).not.toHaveBeenCalled();
    expect(screen.getByRole("tab", { name: "Ingresos" }).props.accessibilityState).toMatchObject({
      selected: true,
    });
    expect(screen.queryByText("Salario")).toBeNull();
    expect(screen.queryByRole("button", { name: "Renombrar" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Eliminar" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Archivar" })).toBeNull();

    await fireEvent.changeText(screen.getByLabelText("Nombre"), "Bono");
    await fireEvent.press(screen.getByRole("button", { name: "Comida" }));
    await fireEvent.press(screen.getByRole("button", { name: "Éxito" }));
    await fireEvent.press(screen.getByRole("button", { name: "Guardar categoría" }));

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
  });

  it("renames a category in place", async () => {
    await renderWithProviders(<CategoryManager />);
    await waitFor(() => expect(screen.getByText("Alimentación")).toBeTruthy());

    await fireEvent.press(screen.getByRole("button", { name: "Renombrar" }));
    await fireEvent.changeText(screen.getByLabelText("Nombre"), "Comida");
    await fireEvent.press(screen.getByRole("button", { name: "Guardar" }));

    await waitFor(() =>
      expect(mockedApi.updateCategory).toHaveBeenCalledWith("cat-food", { nombre: "Comida" }),
    );
    await waitFor(() => expect(screen.getByText("Categoría actualizada.")).toBeTruthy());
    expect(screen.getByText("Comida")).toBeTruthy();
  });

  it("deletes logically after confirming with the category name", async () => {
    const onChanged = jest.fn();
    await renderWithProviders(<CategoryManager onChanged={onChanged} />);
    await waitFor(() => expect(screen.getByText("Alimentación")).toBeTruthy());

    await fireEvent.press(screen.getByRole("button", { name: "Eliminar" }));
    await waitFor(() =>
      expect(screen.getByText(/¿Eliminar «Alimentación»\?/)).toBeTruthy(),
    );
    expect(screen.queryByText("Archivar")).toBeNull();

    const buttons = screen.getAllByRole("button", { name: "Eliminar" });
    await fireEvent.press(buttons[0]);

    await waitFor(() => expect(mockedApi.archiveCategory).toHaveBeenCalledWith("cat-food"));
    await waitFor(() => expect(screen.queryByText("Alimentación")).toBeNull());
    expect(onChanged).toHaveBeenCalled();
  });

  it("shows a retry action when loading fails and recovers", async () => {
    mockedApi.listCategories
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce({ items: [food] });

    await renderWithProviders(<CategoryManager />);

    await waitFor(() => expect(screen.getByText("offline")).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: "Reintentar" }));
    await waitFor(() => expect(screen.getByText("Alimentación")).toBeTruthy());
  });

  it("reuses settings for admins on the direct route and explains adminOnly to members", async () => {
    mockedUseAuthGuard.mockReturnValue({
      session: { user: { id: "user-1", role: "admin" } },
      ready: true,
    });
    const first = await renderWithProviders(<CategoriesScreen />);
    await waitFor(() => expect(screen.getByText("4 productos")).toBeTruthy());
    expect(screen.queryByRole("button", { name: "Nueva categoría" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Archivar" })).toBeNull();
    first.unmount();

    mockedApi.listCategories.mockClear();
    mockedUseAuthGuard.mockReturnValue({
      session: { user: { id: "user-1", role: "member" } },
      ready: true,
    });
    await renderWithProviders(<CategoriesScreen />);
    expect(
      screen.getByText("Solo quien administra la familia puede gestionar el catálogo."),
    ).toBeTruthy();
    expect(mockedApi.listCategories).not.toHaveBeenCalled();
  });
});
