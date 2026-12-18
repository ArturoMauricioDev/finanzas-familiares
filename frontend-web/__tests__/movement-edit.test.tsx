import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { axe } from "jest-axe";

import MovementDetailPage from "../app/(app)/movements/[id]/page";
import { MonthCloseBanner } from "../components/finance/MonthCloseBanner";
import { api } from "../lib/api";

const mockPush = jest.fn();

jest.mock("next/navigation", () => ({
  useParams: () => ({ id: "mov-1" }),
  useRouter: () => ({ push: mockPush, replace: jest.fn() }),
}));

jest.mock("../hooks/useAuthGuard", () => ({
  useAuthGuard: () => ({
    session: { user: { id: "user-1", role: "admin", nombre_visualizacion: "Ana" } },
    ready: true,
  }),
}));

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
      getMovement: jest.fn(),
      getFamily: jest.fn(),
      listMonths: jest.fn(),
      listCategories: jest.fn(),
      listProducts: jest.fn(),
      createProduct: jest.fn(),
      createMovement: jest.fn(),
      updateMovement: jest.fn(),
      deleteMovement: jest.fn(),
      restoreMovement: jest.fn(),
      closeMonth: jest.fn(),
    },
  };
});

const mockedApi = api as unknown as Record<string, jest.Mock>;

const movement = {
  id: "mov-1",
  tipo: "expense",
  monto: "250.00",
  category: { id: "cat-food", nombre: "Alimentación", icono: "utensils" },
  product: null,
  fecha: `${currentPeriod()}-01`,
  nota: "Compra semanal",
  author: { user_id: "user-1", nombre_visualizacion: "Ana" },
  client_id: null,
  created_at: `${currentPeriod()}-20T10:00:00Z`,
  updated_at: `${currentPeriod()}-20T10:00:00Z`,
  deleted_at: null,
};

const family = {
  family: {
    id: "fam-1",
    nombre: "Familia",
    moneda_local: "MXN",
    creado_por: "user-1",
    codigo_invitacion: null,
  },
  members: [],
  member_count: 1,
  puesta_en_marcha_vista: false,
};

const categories = {
  items: [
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
  ],
};

function monthStatus(period: string, editable: boolean) {
  return {
    period,
    editable,
    closed: !editable,
    grace_ends_on: `${period}-08`,
    can_close: editable,
  };
}

function periodFor(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function currentPeriod(): string {
  return periodFor(new Date());
}

function previousPeriod(): string {
  const now = new Date();
  return periodFor(new Date(now.getFullYear(), now.getMonth() - 1, 1));
}

function periodLabel(period: string): string {
  const [year, month] = period.split("-").map(Number);
  return new Intl.DateTimeFormat("es-ES", { month: "long", year: "numeric" }).format(
    new Date(year, month - 1, 1),
  );
}

describe("web movement edit", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    mockPush.mockReset();
    mockedApi.getMovement.mockResolvedValue(movement);
    mockedApi.getFamily.mockResolvedValue(family);
    mockedApi.listCategories.mockResolvedValue(categories);
    mockedApi.listProducts.mockResolvedValue({ items: [] });
    mockedApi.listMonths.mockResolvedValue({
      items: [monthStatus(currentPeriod(), true), monthStatus(previousPeriod(), false)],
    });
  });

  it("edits and deletes with an undo, naming the movement in the confirmation", async () => {
    mockedApi.deleteMovement.mockResolvedValue(undefined);
    mockedApi.restoreMovement.mockResolvedValue(movement);
    mockedApi.updateMovement.mockResolvedValue(movement);

    const { container } = render(<MovementDetailPage />);

    expect(await screen.findByText("Paso 1 de 3")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    expect(await screen.findByText("Paso 2 de 3")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mostrar descripción" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    expect(await screen.findByText("Paso 3 de 3")).toBeInTheDocument();
    expect(screen.getByText("250.00")).toBeInTheDocument();

    const accessibility = await axe(container);
    expect(accessibility.violations).toHaveLength(0);

    fireEvent.click(screen.getByRole("button", { name: "Atrás" }));
    expect(await screen.findByText("Paso 2 de 3")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    expect(await screen.findByText("Paso 3 de 3")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Confirmar monto" }));

    await waitFor(() =>
      expect(mockedApi.updateMovement).toHaveBeenCalledWith(
        "mov-1",
        expect.objectContaining({ monto: "250.00", nota: "Compra semanal" }),
      ),
    );

    fireEvent.click(screen.getByRole("button", { name: "Eliminar movimiento" }));
    expect(screen.getByText(/Eliminar movimiento: Alimentación/)).toBeInTheDocument();

    const confirmButtons = screen.getAllByRole("button", { name: "Eliminar movimiento" });
    fireEvent.click(confirmButtons[confirmButtons.length - 1]);

    await waitFor(() => expect(mockedApi.deleteMovement).toHaveBeenCalledWith("mov-1"));
    await screen.findByText("Movimiento eliminado.");

    fireEvent.click(screen.getByRole("button", { name: "Deshacer" }));
    await waitFor(() => expect(mockedApi.restoreMovement).toHaveBeenCalledWith("mov-1"));
  });

  it("shows a clear read-only notice when the period is not editable", async () => {
    mockedApi.listMonths.mockResolvedValue({
      items: [monthStatus("2026-11", false)],
    });

    render(<MovementDetailPage />);

    await screen.findByText("Este mes está cerrado");
    expect(screen.getByText("Solo puedes consultar los movimientos de este mes.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Eliminar movimiento" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    expect(await screen.findByText("Paso 2 de 3")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    expect(await screen.findByText("Paso 3 de 3")).toBeInTheDocument();

    expect(screen.getByRole("button", { name: "Confirmar monto" })).toBeDisabled();
    expect(mockedApi.updateMovement).not.toHaveBeenCalled();

    fireEvent.click(screen.getByLabelText("Cancelar"));
    expect(mockPush).toHaveBeenCalledWith("/movements");
  });

  it("cancels an editable movement from the header X without saving", async () => {
    render(<MovementDetailPage />);

    expect(await screen.findByText("Paso 1 de 3")).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText("Cancelar"));
    expect(mockPush).toHaveBeenCalledWith("/movements");
    expect(mockedApi.updateMovement).not.toHaveBeenCalled();
  });
});

describe("web month close banner", () => {
  beforeEach(() => {
    jest.resetAllMocks();
  });

  it("closes the grace month after a confirmation that names it", async () => {
    const previous = previousPeriod();
    mockedApi.listMonths.mockResolvedValue({
      items: [monthStatus(currentPeriod(), true), monthStatus(previous, true)],
    });
    mockedApi.closeMonth.mockResolvedValue(monthStatus(previous, false));

    const onClosed = jest.fn();
    render(<MonthCloseBanner isAdmin onClosed={onClosed} />);

    fireEvent.click(await screen.findByTestId("month-close-open"));

    expect(
      screen.getByText(new RegExp(`Cerrar ${periodLabel(previous)}`, "i")),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Cerrar mes" }));

    await waitFor(() => expect(mockedApi.closeMonth).toHaveBeenCalledWith(previous));
    await waitFor(() => expect(onClosed).toHaveBeenCalledWith(previous));
  });

  it("stays hidden for members", () => {
    render(<MonthCloseBanner isAdmin={false} />);
    expect(screen.queryByTestId("month-close-open")).not.toBeInTheDocument();
    expect(mockedApi.listMonths).not.toHaveBeenCalled();
  });
});