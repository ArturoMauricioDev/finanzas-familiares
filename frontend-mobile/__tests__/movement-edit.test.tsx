import { fireEvent, screen, waitFor } from "@testing-library/react-native";

import MovementDetailScreen from "../app/(app)/movements/[id]";
import { api } from "../lib/api";
import type { Category, FamilyDetail, Movement, MonthStatus } from "../lib/types";

import { renderWithProviders } from "./helpers/renderWithProviders";

jest.mock("expo-localization", () => ({
  getLocales: () => [{ languageCode: "es", regionCode: "ES" }],
}));

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };

jest.mock("expo-router", () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => ({ id: "mov-1" }),
}));

jest.mock("../hooks/useAuthGuard", () => {
  const session = {
    user: { id: "user-1", role: "admin", nombre_visualizacion: "Ana" },
  };
  return { useAuthGuard: () => ({ session, ready: true }) };
});

jest.mock("../lib/api", () => {
  const actual = jest.requireActual("../lib/api");
  class MockApiError extends Error {
    status = 0;
    messageKey: string | null = null;
  }
  return {
    ...actual,
    ApiError: MockApiError,
    api: {
      ...actual.api,
      getMovement: jest.fn(),
      getFamily: jest.fn(),
      listMonths: jest.fn(),
      listCategories: jest.fn(),
      updateMovement: jest.fn(),
      deleteMovement: jest.fn(),
      restoreMovement: jest.fn(),
      createProduct: jest.fn(),
    },
  };
});

const mockedApi = api as jest.Mocked<typeof api>;

const category: Category = {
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

const movement: Movement = {
  id: "mov-1",
  tipo: "expense",
  monto: "4600.00",
  category: { id: "cat-food", nombre: "Alimentación", icono: "utensils" },
  product: null,
  fecha: "2026-11-20",
  nota: null,
  author: { user_id: "user-1", nombre_visualizacion: "Ana" },
  client_id: null,
  created_at: "2026-11-20T10:00:00Z",
  updated_at: "2026-11-20T10:00:00Z",
  deleted_at: null,
};

const family: FamilyDetail = {
  family: {
    id: "fam-1",
    nombre: "Familia",
    moneda_local: "MXN",
    creado_por: "user-1",
    fecha_creacion: "2026-01-01T00:00:00Z",
  },
  members: [],
  member_count: 1,
  puesta_en_marcha_vista: false,
};

function monthStatus(editable: boolean): MonthStatus {
  return {
    period: "2026-11",
    editable,
    closed: !editable,
    grace_ends_on: null,
    can_close: false,
  };
}

describe("mobile movement edit (US3)", () => {
  beforeEach(() => {
    Object.values(mockedApi).forEach((value) => {
      if (typeof value === "function" && "mockReset" in value) {
        (value as jest.Mock).mockReset();
      }
    });
    mockRouter.replace.mockReset();
    mockRouter.push.mockReset();
    mockRouter.back.mockReset();

    mockedApi.getMovement.mockResolvedValue(movement);
    mockedApi.getFamily.mockResolvedValue(family);
    mockedApi.listMonths.mockResolvedValue({ items: [monthStatus(true)] });
    mockedApi.listCategories.mockResolvedValue({ items: [category] });
    mockedApi.updateMovement.mockResolvedValue({ ...movement, monto: "4600.00" });
    mockedApi.deleteMovement.mockResolvedValue(undefined);
    mockedApi.restoreMovement.mockResolvedValue(movement);
  });

  it("loads the movement and saves edits", async () => {
    await renderWithProviders(<MovementDetailScreen />);

    await waitFor(() => expect(screen.getByText("Editar movimiento")).toBeTruthy());
    await waitFor(() => expect(mockedApi.getMovement).toHaveBeenCalledWith("mov-1"));

    expect(await screen.findByText("Paso 1 de 3")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Continuar" }));
    expect(await screen.findByText("Paso 2 de 3")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Continuar" }));
    expect(await screen.findByText("Paso 3 de 3")).toBeTruthy();

    await fireEvent.press(screen.getByRole("button", { name: "Atrás" }));
    expect(await screen.findByText("Paso 2 de 3")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Continuar" }));
    expect(await screen.findByText("Paso 3 de 3")).toBeTruthy();

    await fireEvent.press(screen.getByRole("button", { name: "Confirmar monto" }));

    await waitFor(() => expect(mockedApi.updateMovement).toHaveBeenCalledTimes(1));
    expect(mockedApi.updateMovement).toHaveBeenCalledWith(
      "mov-1",
      expect.objectContaining({
        tipo: "expense",
        monto: "4600.00",
        category_id: "cat-food",
        fecha: "2026-11-20",
      }),
    );
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith("/movements"));
  });

  it("renders a closed month as read-only", async () => {
    mockedApi.listMonths.mockResolvedValue({ items: [monthStatus(false)] });

    await renderWithProviders(<MovementDetailScreen />);

    await waitFor(() => expect(screen.getByText(/Este mes está cerrado/)).toBeTruthy());
    expect(screen.queryByRole("button", { name: "Guardar" })).toBeNull();

    await fireEvent.press(await screen.findByRole("button", { name: "Continuar" }));
    expect(await screen.findByText("Paso 2 de 3")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Continuar" }));
    expect(await screen.findByText("Paso 3 de 3")).toBeTruthy();

    const confirm = screen.getByRole("button", { name: "Confirmar monto" });
    expect(confirm.props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.press(confirm);
    expect(mockedApi.updateMovement).not.toHaveBeenCalled();

    expect(screen.queryByText("Cancelar")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Cancelar" }));
    expect(mockRouter.replace).toHaveBeenCalledWith("/movements");
  });

  it("cancels an editable movement from the header X without saving", async () => {
    await renderWithProviders(<MovementDetailScreen />);

    expect(await screen.findByText("Paso 1 de 3")).toBeTruthy();
    expect(screen.queryByText("Cancelar")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Cancelar" }));
    expect(mockRouter.replace).toHaveBeenCalledWith("/movements");
    expect(mockedApi.updateMovement).not.toHaveBeenCalled();
  });

  it("deletes after a confirmation that names the movement and offers undo", async () => {
    await renderWithProviders(<MovementDetailScreen />);

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Eliminar movimiento" })).toBeTruthy(),
    );

    await fireEvent.press(screen.getByRole("button", { name: "Eliminar movimiento" }));

    await waitFor(() =>
      expect(screen.getByText(/¿Eliminar este movimiento\?/)).toBeTruthy(),
    );

    const confirmButtons = screen.getAllByRole("button", { name: "Eliminar movimiento" });
    await fireEvent.press(confirmButtons[confirmButtons.length - 1]);

    await waitFor(() => expect(mockedApi.deleteMovement).toHaveBeenCalledWith("mov-1"));
    await waitFor(() => expect(screen.getByText("Movimiento eliminado.")).toBeTruthy());

    await fireEvent.press(screen.getByRole("button", { name: "Deshacer" }));
    await waitFor(() => expect(mockedApi.restoreMovement).toHaveBeenCalledWith("mov-1"));
  });
});