import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { axe } from "jest-axe";

import { MovementForm } from "../components/finance/MovementForm";
import { api } from "../lib/api";
import { clearSession, saveSession } from "../lib/session";
import type { Movement } from "../lib/types";

jest.mock("../lib/api", () => {
  class MockApiError extends Error {
    status: number;
    messageKey: string | null;

    constructor(first: number | string, second?: number | string | null) {
      super(typeof first === "string" ? first : String(second ?? ""));
      this.status = typeof first === "number" ? first : 0;
      this.messageKey = typeof second === "string" ? second : null;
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

const movement: Movement = {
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

function pickCategory(name = "Alimentación") {
  fireEvent.click(screen.getByRole("button", { name }));
}

function typeDigits(value: string) {
  for (const char of value) {
    fireEvent.click(screen.getByRole("button", { name: char }));
  }
}

async function reachAmountStep() {
  await screen.findByRole("button", { name: /Alimentación/ });
  pickCategory();
  fireEvent.click(await screen.findByRole("button", { name: "Continuar" }));
}

function saveRole(role: "admin" | "member") {
  saveSession({
    access_token: "token",
    refresh_token: "refresh",
    user: { id: "user-1", role } as never,
    needs_profile_setup: false,
    needs_family_setup: false,
  });
}

describe("web movement wizard", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearSession();
    mockedApi.listCategories.mockResolvedValue({ items: categories });
    mockedApi.createMovement.mockResolvedValue(movement);
    mockedApi.createProduct.mockResolvedValue({ id: "prod-1", category_id: "cat-food", nombre: "Pan" });
  });

  afterEach(() => {
    clearSession();
  });

  it("advances from categories to details and then to the amount step", async () => {
    const { container } = render(<MovementForm currency="MXN" />);

    await screen.findByRole("button", { name: /Alimentación/ });
    expect(screen.getByText("Paso 1 de 3")).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Calculadora de monto" })).not.toBeInTheDocument();

    const accessibility = await axe(container);
    expect(accessibility.violations).toHaveLength(0);

    pickCategory();

    expect(await screen.findByText("Paso 2 de 3")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Continuar" })).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Calculadora de monto" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));

    expect(await screen.findByText("Paso 3 de 3")).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Calculadora de monto" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Guardar movimiento" })).not.toBeInTheDocument();
  });

  it("does not advance or keep a category when switching tabs", async () => {
    render(<MovementForm currency="MXN" />);
    await screen.findByRole("button", { name: /Alimentación/ });

    pickCategory();
    expect(screen.queryByRole("button", { name: "Volver" })).not.toBeInTheDocument();
    fireEvent.click(await screen.findByRole("button", { name: "Atrás" }));
    expect(await screen.findByText("Paso 1 de 3")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "Ingresos" }));

    expect(screen.getByText("Paso 1 de 3")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Salario/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Alimentación/ })).not.toBeInTheDocument();
  });

  it("keeps the typed values when going back from the details step", async () => {
    render(<MovementForm currency="MXN" />);
    await screen.findByRole("button", { name: /Alimentación/ });

    pickCategory();
    fireEvent.click(await screen.findByRole("button", { name: "Mostrar descripción" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Descripción (opcional)" }), {
      target: { value: "Compra semanal" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Atrás" }));
    expect(await screen.findByText("Paso 1 de 3")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Alimentación/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Mostrar descripción" }));

    expect(screen.getByRole("textbox", { name: "Descripción (opcional)" })).toHaveValue(
      "Compra semanal",
    );
  });

  it("uses Atrás on the amount step and returns to the details step", async () => {
    render(<MovementForm currency="MXN" />);

    await reachAmountStep();
    expect(screen.getByRole("button", { name: "Atrás" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Volver" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Atrás" }));
    expect(await screen.findByText("Paso 2 de 3")).toBeInTheDocument();
  });

  it("shows a single cancel X in every step and cancels immediately without confirmation", async () => {
    const onCancel = jest.fn();
    render(<MovementForm currency="MXN" onCancel={onCancel} />);

    await screen.findByRole("button", { name: /Alimentación/ });
    expect(screen.getAllByRole("button", { name: "Cancelar" })).toHaveLength(1);
    expect(screen.queryByText("Cancelar")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    pickCategory();
    expect(await screen.findByText("Paso 2 de 3")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Cancelar" })).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onCancel).toHaveBeenCalledTimes(2);

    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    expect(await screen.findByText("Paso 3 de 3")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Cancelar" })).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onCancel).toHaveBeenCalledTimes(3);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("disables the cancel X while saving", async () => {
    let resolveSave!: (value: Movement) => void;
    mockedApi.createMovement.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveSave = resolve;
      }),
    );
    render(<MovementForm currency="MXN" />);

    await reachAmountStep();
    typeDigits("2500");
    fireEvent.click(screen.getByRole("button", { name: "Confirmar monto" }));
    await waitFor(() => expect(mockedApi.createMovement).toHaveBeenCalledTimes(1));

    expect(screen.getByRole("button", { name: "Cancelar" })).toBeDisabled();

    resolveSave(movement);
    await waitFor(() => expect(screen.getByRole("button", { name: "Cancelar" })).toBeEnabled());
  });

  it("starts the description collapsed and preserves its text while collapsed", async () => {
    render(<MovementForm currency="MXN" />);
    await screen.findByRole("button", { name: /Alimentación/ });
    pickCategory();

    const expand = await screen.findByRole("button", { name: "Mostrar descripción" });
    expect(expand).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("textbox", { name: "Descripción (opcional)" })).not.toBeInTheDocument();

    fireEvent.click(expand);
    fireEvent.change(screen.getByRole("textbox", { name: "Descripción (opcional)" }), {
      target: { value: "Compra semanal" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Ocultar descripción" }));

    expect(screen.queryByRole("textbox", { name: "Descripción (opcional)" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    typeDigits("2500");
    fireEvent.click(await screen.findByRole("button", { name: "Confirmar monto" }));

    await waitFor(() =>
      expect(mockedApi.createMovement).toHaveBeenCalledWith(
        expect.objectContaining({ nota: "Compra semanal" }),
      ),
    );
  });

  it("resolves with = and saves with ✓ without a separate save button", async () => {
    const onSaved = jest.fn();
    render(<MovementForm currency="MXN" onSaved={onSaved} />);

    await reachAmountStep();
    typeDigits("2500");
    fireEvent.click(screen.getByRole("button", { name: "+" }));
    typeDigits("1300");
    fireEvent.click(screen.getByRole("button", { name: "Calcular" }));

    expect(screen.queryByRole("button", { name: "Calcular" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Confirmar monto" }));

    await waitFor(() => expect(mockedApi.createMovement).toHaveBeenCalledTimes(1));
    expect(mockedApi.createMovement).toHaveBeenCalledWith(
      expect.objectContaining({ monto: "3800.00", category_id: "cat-food", tipo: "expense" }),
    );
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(movement));
  });

  it("explains an invalid amount instead of disabling all feedback", async () => {
    render(<MovementForm currency="MXN" />);

    await reachAmountStep();
    fireEvent.click(screen.getByRole("button", { name: "Confirmar monto" }));

    expect(await screen.findByText("El monto debe ser mayor que cero.")).toBeInTheDocument();
    expect(mockedApi.createMovement).not.toHaveBeenCalled();
  });

  it("allows reviewing the three steps in read-only mode without saving", async () => {
    render(<MovementForm currency="MXN" initial={movement} readOnly />);

    fireEvent.click(await screen.findByRole("button", { name: "Continuar" }));
    expect(await screen.findByText("Paso 2 de 3")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mostrar descripción" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    expect(await screen.findByText("Paso 3 de 3")).toBeInTheDocument();

    const confirm = screen.getByRole("button", { name: "Confirmar monto" });
    expect(confirm).toBeDisabled();
    expect(mockedApi.updateMovement).not.toHaveBeenCalled();
  });

  it("shows Nueva categoría and Ajustes after the grid only for admins", async () => {
    saveRole("admin");
    render(<MovementForm currency="MXN" />);

    const category = await screen.findByRole("button", { name: "Alimentación" });
    expect(within(category).getByText("Alimentación")).toHaveClass("truncate");
    expect(category).toHaveAttribute("title", "Alimentación");
    expect(category).toHaveTextContent(/^Alimentación$/);

    const grid = screen.getByRole("group", { name: "Elige una categoría" });
    const create = screen.getByRole("button", { name: "Nueva categoría" });
    const settings = screen.getByRole("button", { name: "Ajustes" });
    expect(within(grid).queryByRole("button", { name: "Nueva categoría" })).not.toBeInTheDocument();
    expect(grid.contains(create)).toBe(false);
    expect(grid.contains(settings)).toBe(false);
    expect(screen.queryByRole("button", { name: "Otros" })).not.toBeInTheDocument();
    expect(create).toHaveClass("w-full");
    expect(settings).toHaveClass("w-full");
    const actions = create.parentElement;
    expect(actions).toBe(settings.parentElement);
    expect(actions).toHaveClass("flex-col");
    expect(actions).not.toHaveClass("flex-wrap");
  });

  it("hides Nueva categoría and Ajustes from members and in read-only mode", async () => {
    saveRole("member");
    const { unmount } = render(<MovementForm currency="MXN" />);

    await screen.findByRole("button", { name: "Alimentación" });
    expect(screen.queryByRole("button", { name: "Nueva categoría" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Ajustes" })).not.toBeInTheDocument();
    unmount();

    saveRole("admin");
    render(<MovementForm currency="MXN" initial={movement} readOnly />);
    await screen.findByRole("button", { name: "Alimentación" });
    expect(screen.queryByRole("button", { name: "Nueva categoría" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Ajustes" })).not.toBeInTheDocument();
  });

  it("opens the create screen without a list and returns to step 1 keeping the draft", async () => {
    saveRole("admin");
    const cafe = {
      ...categories[0],
      id: "cat-cafe",
      nombre: "Café",
      seed_key: null,
      product_count: 0,
    };
    mockedApi.createCategory.mockResolvedValue(cafe);
    render(
      <MovementForm
        currency="MXN"
        draft={{
          tipo: "expense",
          monto: "100",
          fecha: "2026-12-01",
          nota: "Borrador intacto",
        }}
      />,
    );

    await screen.findByRole("button", { name: "Alimentación" });
    fireEvent.click(screen.getByRole("button", { name: "Nueva categoría" }));
    const dialog = document.querySelector("dialog") as HTMLDialogElement;
    expect(dialog.open).toBe(true);
    expect(within(dialog).getByRole("heading", { name: "Nueva categoría" })).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "Alimentación" })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "Renombrar" })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "Eliminar" })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "Archivar" })).not.toBeInTheDocument();

    fireEvent.change(within(dialog).getByLabelText("Nombre"), { target: { value: "Café" } });
    mockedApi.listCategories.mockResolvedValue({ items: [...categories, cafe] });
    fireEvent.click(within(dialog).getByRole("button", { name: "Guardar categoría" }));
    await waitFor(() =>
      expect(mockedApi.createCategory).toHaveBeenCalledWith({
        tipo: "expense",
        nombre: "Café",
        icono: "tag",
        color_rol: "primary",
      }),
    );
    await waitFor(() => expect(dialog.open).toBe(false));
    expect(await screen.findByRole("button", { name: "Café" })).toBeInTheDocument();
    expect(screen.getByText("Paso 1 de 3")).toBeInTheDocument();

    pickCategory();
    fireEvent.click(await screen.findByRole("button", { name: "Mostrar descripción" }));
    expect(screen.getByRole("textbox", { name: "Descripción (opcional)" })).toHaveValue(
      "Borrador intacto",
    );
  });

  it("opens settings with product counts and icon actions, without Archivar", async () => {
    saveRole("admin");
    mockedApi.listCategories.mockResolvedValue({
      items: [{ ...categories[0], product_count: 4 }, categories[1]],
    });
    render(<MovementForm currency="MXN" />);

    await screen.findByRole("button", { name: "Alimentación" });
    fireEvent.click(screen.getByRole("button", { name: "Ajustes" }));
    const dialog = document.querySelector("dialog") as HTMLDialogElement;
    expect(within(dialog).getByRole("heading", { name: "Ajustes" })).toBeInTheDocument();
    expect(await within(dialog).findByText("4 productos")).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "Archivar" })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "Nueva categoría" })).not.toBeInTheDocument();

    const row = within(dialog).getByText("Alimentación").closest("li") as HTMLElement;
    expect(within(row).getByRole("button", { name: "Renombrar" })).toBeInTheDocument();
    expect(within(row).getByRole("button", { name: "Eliminar" })).toBeInTheDocument();
  });

  it("deletes logically from settings and keeps the draft in step 1", async () => {
    saveRole("admin");
    const transport = {
      ...categories[0],
      id: "cat-transport",
      nombre: "Transporte",
      icono: "car",
      seed_key: null,
      product_count: 2,
    };
    mockedApi.listCategories
      .mockResolvedValueOnce({ items: [...categories, transport] })
      .mockResolvedValueOnce({ items: [...categories, transport] })
      .mockResolvedValue({ items: categories });
    mockedApi.archiveCategory.mockResolvedValue({
      ...transport,
      archived_at: "2026-11-30T10:00:00Z",
    });
    render(
      <MovementForm
        currency="MXN"
        draft={{
          tipo: "expense",
          monto: "100",
          fecha: "2026-12-01",
          nota: "Borrador intacto",
        }}
      />,
    );

    await screen.findByRole("button", { name: "Transporte" });
    fireEvent.click(screen.getByRole("button", { name: "Ajustes" }));
    const dialog = document.querySelector("dialog") as HTMLDialogElement;
    const row = (await within(dialog).findByText("Transporte")).closest("li") as HTMLElement;
    fireEvent.click(within(row).getByRole("button", { name: "Eliminar" }));
    const confirmation = within(dialog).getByText(/¿Eliminar «Transporte»\?/);
    const confirmCard = confirmation.closest("section") as HTMLElement;
    fireEvent.click(within(confirmCard).getByRole("button", { name: "Eliminar" }));

    await waitFor(() => expect(mockedApi.archiveCategory).toHaveBeenCalledWith("cat-transport"));
    await waitFor(() =>
      expect(within(dialog).queryByText("Transporte")).not.toBeInTheDocument(),
    );

    fireEvent.click(within(dialog).getByRole("button", { name: "Cerrar" }));
    await waitFor(() => expect(dialog.open).toBe(false));
    expect(screen.queryByRole("button", { name: "Transporte" })).not.toBeInTheDocument();

    pickCategory();
    fireEvent.click(await screen.findByRole("button", { name: "Mostrar descripción" }));
    expect(screen.getByRole("textbox", { name: "Descripción (opcional)" })).toHaveValue(
      "Borrador intacto",
    );
  });
});