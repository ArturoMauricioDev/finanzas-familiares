import { fireEvent, screen, waitFor } from "@testing-library/react-native";

import NotificationsScreen from "../app/(app)/notifications";
import ProfileScreen from "../app/(app)/(tabs)/profile";
import { useNotificationUnread } from "../hooks/useNotificationUnread";

import { renderWithProviders } from "./helpers/renderWithProviders";

jest.mock("expo-localization", () => ({
  getLocales: () => [{ languageCode: "es", regionCode: "ES" }],
}));

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
let mockParams: { tab?: string } = {};

jest.mock("expo-router", () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
}));

jest.mock("../hooks/useAuthGuard", () => ({
  useAuthGuard: () => ({
    session: {
      user: {
        id: "user-1",
        email: "ana@example.com",
        nombre_visualizacion: "Ana",
        foto_avatar: null,
        family_id: "family-1",
        role: "admin",
      },
    },
    ready: true,
  }),
}));

jest.mock("../hooks/useNotificationUnread", () => ({
  useNotificationUnread: jest.fn(),
}));

jest.mock("../components/finance/NotificationInbox", () => {
  const React = jest.requireActual("react");
  const { Text } = jest.requireActual("react-native");
  return { NotificationInbox: () => React.createElement(Text, null, "Bandeja de notificaciones") };
});

const mockedUnread = useNotificationUnread as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  mockedUnread.mockReturnValue(0);
});

describe("mobile profile tabs and notifications", () => {
  it("shows identity and opens Perfil when there are no unread notices", async () => {
    await renderWithProviders(<ProfileScreen />);

    expect(await screen.findByText("Ana")).toBeTruthy();
    expect(screen.getByText("ana@example.com")).toBeTruthy();
    expect(screen.getAllByRole("tab").map((tab) => tab.props.accessibilityLabel)).toEqual([
      "Perfil",
      "Notificaciones",
    ]);
    expect(screen.getByRole("tab", { name: "Notificaciones" }).props.accessibilityState.selected).toBe(false);
    expect(screen.getByRole("tab", { name: "Perfil" }).props.accessibilityState.selected).toBe(true);
    expect(screen.getByRole("button", { name: "Editar perfil" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Editar avatar" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Ajustes" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Cerrar sesión" })).toBeTruthy();
    expect(screen.queryByText("Bandeja de notificaciones")).toBeNull();
  });

  it("opens Notificaciones by default when there are unread notices", async () => {
    mockedUnread.mockReturnValue(2);

    await renderWithProviders(<ProfileScreen />);

    expect(screen.getByRole("tab", { name: "Notificaciones" }).props.accessibilityState.selected).toBe(true);
    expect(screen.getByText("Bandeja de notificaciones")).toBeTruthy();
  });

  it("opens Notificaciones from a tab query even without unread notices", async () => {
    mockParams = { tab: "notifications" };

    await renderWithProviders(<ProfileScreen />);

    expect(screen.getByRole("tab", { name: "Notificaciones" }).props.accessibilityState.selected).toBe(true);
    expect(screen.getByText("Bandeja de notificaciones")).toBeTruthy();
  });

  it("switches tabs and keeps the profile actions reachable", async () => {
    mockedUnread.mockReturnValue(1);

    await renderWithProviders(<ProfileScreen />);

    await fireEvent.press(screen.getByRole("tab", { name: "Perfil" }));
    expect(screen.getByRole("tab", { name: "Perfil" }).props.accessibilityState.selected).toBe(true);
    expect(screen.getByRole("button", { name: "Editar perfil" })).toBeTruthy();
  });

  it("redirects the legacy /notifications route to Perfil in Notificaciones", async () => {
    await renderWithProviders(<NotificationsScreen />);

    await waitFor(() =>
      expect(mockRouter.replace).toHaveBeenCalledWith("/profile?tab=notifications"),
    );
  });
});
