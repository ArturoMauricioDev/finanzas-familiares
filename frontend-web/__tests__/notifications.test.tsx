import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { axe } from "jest-axe";

import { NotificationInbox } from "../components/finance/NotificationInbox";
import { api } from "../lib/api";

const push = jest.fn();

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace: jest.fn() }),
}));

jest.mock("../lib/session", () => ({
  getSession: () => ({ user: { id: "user-1" } }),
}));

jest.mock("../hooks/useOfflineSync", () => ({
  useOfflineSync: () => ({ pending: 1, orphans: 1, syncing: false, flush: jest.fn(), refresh: jest.fn() }),
}));

const localEntries = [
  {
    client_id: "client-orphan",
    payload: { tipo: "expense", monto: "120.00", category_id: "gone", fecha: "2026-11-20" },
    created_at: "2026-11-20T10:00:00Z",
    attempts: 1,
    status: "orphan",
    next_attempt_at: 0,
    last_error: "errors.details.categoryNotAvailable",
    orphan_reason: "category_unavailable",
  },
];

jest.mock("../lib/finance/offline-queue", () => ({
  allowDuplicate: jest.fn(),
  listEntries: jest.fn(() => localEntries),
  removeEntry: jest.fn(),
}));

jest.mock("../lib/api", () => ({
  ApiError: class MockApiError extends Error {},
  api: {
    listNotifications: jest.fn(),
    markNotificationRead: jest.fn(),
    markAllNotificationsRead: jest.fn(),
  },
}));

const mockedApi = api as unknown as Record<string, jest.Mock>;
const { allowDuplicate, listEntries, removeEntry } = jest.requireMock(
  "../lib/finance/offline-queue",
);

const serverItem = {
  id: "n1",
  type: "month_close",
  period: "2026-10",
  payload: { period: "2026-10" },
  read_at: null,
  created_at: "2026-11-01T09:00:00Z",
};

describe("web notifications inbox", () => {
  it("does not mark notices as read just by opening the inbox", async () => {
    render(<NotificationInbox />);
    await screen.findByText(/Cierre de mes pendiente/);
    expect(mockedApi.markNotificationRead).not.toHaveBeenCalled();
    expect(mockedApi.markAllNotificationsRead).not.toHaveBeenCalled();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    listEntries.mockReturnValue(localEntries);
    mockedApi.listNotifications.mockResolvedValue({ items: [serverItem], unread_count: 1 });
    mockedApi.markAllNotificationsRead.mockResolvedValue({ items: [], unread_count: 0 });
    mockedApi.markNotificationRead.mockResolvedValue({ ...serverItem, read_at: "2026-11-30T09:00:00Z" });
  });

  it("mixes server notices and local orphans, and opens the orphan toward the entry form", async () => {
    const { container } = render(<NotificationInbox />);

    await screen.findByText(/Cierre de mes pendiente/);
    expect(screen.getByRole("button", { name: "Ver movimientos" })).toBeInTheDocument();
    expect(await screen.findByText("Falta una categoría")).toBeInTheDocument();

    const accessibility = await axe(container);
    expect(accessibility.violations).toHaveLength(0);

    fireEvent.click(screen.getByRole("button", { name: "Ver movimiento" }));
    expect(push).toHaveBeenCalledWith("/movements/new?orphan=client-orphan");

    fireEvent.click(screen.getByRole("button", { name: "Descartar" }));
    expect(removeEntry).toHaveBeenCalledWith("user-1", "client-orphan");
  });

  it("offers saving a duplicate offline movement anyway", async () => {
    listEntries.mockReturnValue([
      {
        ...localEntries[0],
        client_id: "client-duplicate",
        orphan_reason: "duplicate",
        last_error: "errors.details.duplicateMovement",
      },
    ]);

    render(<NotificationInbox />);

    expect(await screen.findByText("Posible movimiento duplicado")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Guardar igual" }));
    expect(allowDuplicate).toHaveBeenCalledWith("user-1", "client-duplicate");
  });

  it("marks every server notice as read", async () => {
    render(<NotificationInbox />);
    expect((await screen.findAllByText("2 sin leer")).length).toBeGreaterThan(0);

    const changed = jest.fn();
    window.addEventListener("kitho:notifications-changed", changed);
    fireEvent.click(screen.getByRole("button", { name: "Marcar todas como leídas" }));
    await waitFor(() => expect(mockedApi.markAllNotificationsRead).toHaveBeenCalledTimes(1));
    expect(changed).toHaveBeenCalled();
    window.removeEventListener("kitho:notifications-changed", changed);
  });

  it("shows the empty state when there is nothing to read", async () => {
    mockedApi.listNotifications.mockResolvedValue({ items: [], unread_count: 0 });
    listEntries.mockReturnValue([]);

    render(<NotificationInbox />);

    await screen.findByText("No tienes notificaciones.");
  });
});