import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { axe } from "jest-axe";

import { MovementForm } from "../components/finance/MovementForm";
import { api, ApiError } from "../lib/api";
import { writeCategoriesCache } from "../lib/finance/cache";
import { resetFinanceContextForTests } from "../lib/finance/context";
import { clearSession, saveSession } from "../lib/session";

jest.mock("../lib/api", () => {
  class MockApiError extends Error {
    status: number;
    messageKey: string | null;
    fallbackDetail: string;

    constructor(first: number | string, second?: number | string | null, third?: string) {
      if (typeof first === "number") {
        super(third || "error");
        this.status = first;
        this.messageKey = typeof second === "string" ? second : null;
        this.fallbackDetail = third ?? "";
      } else {
        super(first);
        this.status = typeof second === "number" ? second : 0;
        this.messageKey = null;
        this.fallbackDetail = first;
      }
    }
  }

  return {
    ApiError: MockApiError,
    api: {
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

const mockedApi = api as unknown as {
  listCategories: jest.Mock;
  createCategory: jest.Mock;
  updateCategory: jest.Mock;
  archiveCategory: jest.Mock;
  createMovement: jest.Mock;
  createProduct: jest.Mock;
  updateMovement: jest.Mock;
};

const categories = [
  {
    id: "cat-food",
    tipo: "expense",
    nombre: "Alimentación",
    icono: "utensils",
    color_rol: "primary",
    orden: 0,
    seed_key: "food",
    archived_at: null,
    product_count: 0,
  },
  {
    id: "cat-salary",
    tipo: "income",
    nombre: "Salario",
    icono: "briefcase",
    color_rol: "success",
    orden: 0,
    seed_key: "salary",
    archived_at: null,
    product_count: 0,
  },
];

const movement = {
  id: "mov-1",
  tipo: "expense",
  monto: "2500.00",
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

function typeDigits(value: string) {
  for (const char of value) {
    fireEvent.click(screen.getByRole("button", { name: char }));
  }
}

describe("web finance flow", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetFinanceContextForTests();
    mockedApi.listCategories.mockResolvedValue({ items: categories });
    mockedApi.createMovement.mockResolvedValue(movement);
    mockedApi.createProduct.mockResolvedValue({ id: "prod-1", category_id: "cat-food", nombre: "Pan" });
  });

  it("records an expense with the calculator and saves it", async () => {
    const onSaved = jest.fn();
    const { container } = render(<MovementForm currency="MXN" onSaved={onSaved} />);

    await screen.findByRole("button", { name: /Alimentación/ });
    const accessibility = await axe(container);
    expect(accessibility.violations).toHaveLength(0);

    fireEvent.click(screen.getByRole("button", { name: /Alimentación/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Continuar" }));
    typeDigits("2500");
    fireEvent.click(screen.getByRole("button", { name: "Confirmar monto" }));

    await waitFor(() => expect(mockedApi.createMovement).toHaveBeenCalledTimes(1));
    expect(mockedApi.createMovement).toHaveBeenCalledWith(
      expect.objectContaining({
        tipo: "expense",
        monto: "2500.00",
        category_id: "cat-food",
        product_id: null,
      }),
    );
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(movement));
  });

  it("saves when the keypad confirm button is pressed", async () => {
    const onSaved = jest.fn();
    render(<MovementForm currency="MXN" onSaved={onSaved} />);

    await screen.findByRole("button", { name: /Alimentación/ });
    fireEvent.click(screen.getByRole("button", { name: /Alimentación/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Continuar" }));
    typeDigits("2500");
    fireEvent.click(screen.getByRole("button", { name: "Confirmar monto" }));

    await waitFor(() => expect(mockedApi.createMovement).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(movement));
  });

  it("offers a non-blocking duplicate confirmation", async () => {
    mockedApi.createMovement.mockRejectedValueOnce(
      new ApiError(409, "errors.details.duplicateMovement"),
    );

    render(<MovementForm currency="MXN" />);
    await screen.findByRole("button", { name: /Alimentación/ });
    fireEvent.click(screen.getByRole("button", { name: /Alimentación/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Continuar" }));
    typeDigits("2500");
    fireEvent.click(screen.getByRole("button", { name: "Confirmar monto" }));

    await screen.findByText("Posible duplicado");
    fireEvent.click(screen.getByRole("button", { name: "Guardar igual" }));

    await waitFor(() =>
      expect(mockedApi.createMovement).toHaveBeenLastCalledWith(
        expect.objectContaining({ allow_duplicate: true }),
      ),
    );
  });

  it("goes back with Atrás and cancels from the header X", async () => {
    const onCancel = jest.fn();
    render(<MovementForm currency="MXN" onCancel={onCancel} />);

    await screen.findByRole("button", { name: /Alimentación/ });
    fireEvent.click(screen.getByRole("button", { name: /Alimentación/ }));
    expect(await screen.findByText("Paso 2 de 3")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Atrás" }));
    expect(await screen.findByText("Paso 1 de 3")).toBeInTheDocument();

    expect(screen.queryByText("Cancelar")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("falls back to cached categories when the catalog cannot be loaded", async () => {
    saveSession({
      access_token: "token",
      refresh_token: "refresh",
      user: { id: "user-1" } as never,
      needs_profile_setup: false,
      needs_family_setup: false,
    });
    writeCategoriesCache("user-1", categories as never);
    mockedApi.listCategories.mockRejectedValueOnce(new Error("offline"));

    render(<MovementForm currency="MXN" />);

    await screen.findByRole("button", { name: /Alimentación/ });
    expect(screen.getByRole("button", { name: /Alimentación/ })).toBeInTheDocument();
    clearSession();
  });

  it("uses a prefetched catalog request without fetching again", async () => {
    render(
      <MovementForm currency="MXN" prefetchedCategories={Promise.resolve(categories as never)} />,
    );

    await screen.findByRole("button", { name: /Alimentación/ });
    expect(mockedApi.listCategories).not.toHaveBeenCalled();
  });

  it("renders cached categories before the catalog request resolves", async () => {
    saveSession({
      access_token: "token",
      refresh_token: "refresh",
      user: { id: "user-1" } as never,
      needs_profile_setup: false,
      needs_family_setup: false,
    });
    writeCategoriesCache("user-1", categories as never);
    let resolveCatalog!: (value: { items: typeof categories }) => void;
    mockedApi.listCategories.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveCatalog = resolve;
      }),
    );

    render(<MovementForm currency="MXN" />);

    expect(screen.getByRole("button", { name: /Alimentación/ })).toBeInTheDocument();
    resolveCatalog({ items: categories });
    await waitFor(() => expect(mockedApi.listCategories).toHaveBeenCalledTimes(1));
    clearSession();
  });

  it("refreshes the catalog after creating a category without refetching on tab change", async () => {
    saveSession({
      access_token: "token",
      refresh_token: "refresh",
      user: { id: "user-1", role: "admin" } as never,
      needs_profile_setup: false,
      needs_family_setup: false,
    });
    const cafe = {
      ...categories[0],
      id: "cat-cafe",
      nombre: "Café",
      seed_key: null,
      product_count: 0,
    };
    mockedApi.createCategory.mockResolvedValue(cafe);
    mockedApi.listCategories
      .mockResolvedValueOnce({ items: categories })
      .mockResolvedValue({ items: [...categories, cafe] });

    render(<MovementForm currency="MXN" />);
    await screen.findByRole("button", { name: "Alimentación" });
    fireEvent.click(screen.getByRole("button", { name: "Nueva categoría" }));
    const dialog = document.querySelector("dialog") as HTMLDialogElement;
    fireEvent.change(within(dialog).getByLabelText("Nombre"), { target: { value: "Café" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Guardar categoría" }));

    await waitFor(() =>
      expect(mockedApi.createCategory).toHaveBeenCalledWith({
        tipo: "expense",
        nombre: "Café",
        icono: "tag",
        color_rol: "primary",
      }),
    );
    await waitFor(() => expect(mockedApi.listCategories).toHaveBeenCalledTimes(2));
    await screen.findByRole("button", { name: "Café" });
    expect(screen.getByRole("tab", { name: "Gastos" })).toHaveAttribute(
      "aria-selected",
      "true",
    );

    fireEvent.click(screen.getByRole("tab", { name: "Ingresos" }));
    await screen.findByRole("button", { name: "Salario" });
    expect(mockedApi.listCategories).toHaveBeenCalledTimes(2);
    clearSession();
  });
});