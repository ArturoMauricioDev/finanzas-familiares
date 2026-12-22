import { fireEvent, screen, waitFor } from "@testing-library/react-native";

import { NotificationInbox } from "../components/finance/NotificationInbox";
import { api } from "../lib/api";
import type { QueueEntry } from "../lib/finance/offline-queue";
import type { NotificationListResponse } from "../lib/types";

import { renderWithProviders } from "./helpers/renderWithProviders";

jest.mock("expo-localization", () => ({
  getLocales: () => [{ languageCode: "es", regionCode: "ES" }],
}));

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
const mockFlush = jest.fn();
const mockRefresh = jest.fn();
let mockEntries: QueueEntry[] = [];

jest.mock("expo-router", () => ({
  useRouter: () => mockRouter,
}));

jest.mock("../hooks/useOfflineSync", () => ({
  useOfflineSync: () => ({
    pending: mockEntries.length,
    orphans: mockEntries.filter((entry) => entry.status === "orphan").length,
    entries: mockEntries,
    syncing: false,
    flush: mockFlush,
    refresh: mockRefresh,
    userId: "user-1",
  }),
}));

jest.mock("../lib/finance/offline-queue", () => ({
  allowDuplicate: jest.fn(async () => null),
  removeEntry: jest.fn(async () => {}),
}));

jest.mock("../lib/api", () => {
  const actual = jest.requireActual("../lib/api");
  return {
    ...actual,
    api: {
      ...actual.api,
      listNotifications: jest.fn(),
      markNotificationRead: jest.fn(),
      markAllNotificationsRead: jest.fn(),
    },
  };
});

const mockedApi = api as jest.Mocked<typeof api>;
const { allowDuplicate, removeEntry } = jest.requireMock(
  "../lib/finance/offline-queue",
) as {
  allowDuplicate: jest.Mock;
  removeEntry: jest.Mock;
};

const serverItem = {
  id: "n1",
  type: "month_close",
  period: "2026-10",
  payload: { period: "2026-10" },
  read_at: null,
  created_at: "2026-11-01T09:00:00Z",
};

const orphanEntry: QueueEntry = {
  client_id: "client-orphan",
  payload: {
    tipo: "expense",
    monto: "120.00",
    category_id: "gone",
    fecha: "2026-11-20",
    nota: null,
  },
  created_at: "2026-11-20T10:00:00Z",
  attempts: 1,
  status: "orphan",
  next_attempt_at: 0,
  last_error: "errors.details.categoryNotAvailable",
  orphan_reason: "category_unavailable",
};

function emptyResponse(): NotificationListResponse {
  return { items: [], unread_count: 0 };
}

describe("mobile notifications inbox (US7)", () => {
  it("does not mark notices as read just by opening the inbox", async () => {
    await renderWithProviders(<NotificationInbox />);
    await waitFor(() => expect(screen.getByText(/Cierre de mes pendiente/)).toBeTruthy());
    expect(mockedApi.markNotificationRead).not.toHaveBeenCalled();
    expect(mockedApi.markAllNotificationsRead).not.toHaveBeenCalled();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockEntries = [orphanEntry];
    mockedApi.listNotifications.mockResolvedValue({ items: [serverItem], unread_count: 1 });
    mockedApi.markAllNotificationsRead.mockResolvedValue(emptyResponse());
    mockedApi.markNotificationRead.mockResolvedValue({
      ...serverItem,
      read_at: "2026-11-30T09:00:00Z",
    });
  });

  it("shows the unread badge and marks everything as read", async () => {
    await renderWithProviders(<NotificationInbox />);

    await waitFor(() => expect(screen.getByText(/Cierre de mes pendiente/)).toBeTruthy());
    expect(screen.getByText("2 sin leer")).toBeTruthy();

    await fireEvent.press(screen.getByRole("button", { name: "Marcar todas como leídas" }));

    await waitFor(() => expect(mockedApi.markAllNotificationsRead).toHaveBeenCalledTimes(1));
  });

  it("offers saving a duplicate offline movement anyway", async () => {
    mockEntries = [{ ...orphanEntry, client_id: "client-duplicate", orphan_reason: "duplicate" }];

    await renderWithProviders(<NotificationInbox />);

    await waitFor(() => expect(screen.getByText("Posible movimiento duplicado")).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: "Guardar igual" }));

    await waitFor(() =>
      expect(allowDuplicate).toHaveBeenCalledWith("user-1", "client-duplicate"),
    );
  });

  it("surfaces the orphan and sends it back to the entry form", async () => {
    await renderWithProviders(<NotificationInbox />);

    await waitFor(() => expect(screen.getByText("Falta una categoría")).toBeTruthy());

    await fireEvent.press(screen.getByRole("button", { name: "Ver movimiento" }));
    expect(mockRouter.push).toHaveBeenCalledWith("/movements/new?orphan=client-orphan");

    await fireEvent.press(screen.getByRole("button", { name: "Descartar" }));
    expect(removeEntry).toHaveBeenCalledWith("user-1", "client-orphan");
  });

  it("shows the empty state when there is nothing to read", async () => {
    mockEntries = [];
    mockedApi.listNotifications.mockResolvedValue(emptyResponse());

    await renderWithProviders(<NotificationInbox />);

    await waitFor(() =>
      expect(screen.getByText("No tienes notificaciones.")).toBeTruthy(),
    );
  });
});