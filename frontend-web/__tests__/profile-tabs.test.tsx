import { fireEvent, render, screen } from "@testing-library/react";
import { axe } from "jest-axe";

import ProfilePage from "../app/(app)/profile/page";
import RedirectPage from "../app/(app)/notifications/page";
import { useNotificationUnread } from "../hooks/useNotificationUnread";

const mockRouter = { push: jest.fn(), replace: jest.fn() };
let mockSearch = new URLSearchParams();
const mockRedirect = jest.fn();

jest.mock("next/navigation", () => ({
  useRouter: () => mockRouter,
  useSearchParams: () => mockSearch,
  redirect: (url: string) => mockRedirect(url),
  usePathname: () => "/profile",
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

jest.mock("../components/finance/NotificationInbox", () => ({
  NotificationInbox: () => <div>Bandeja de notificaciones</div>,
}));

const mockedUnread = useNotificationUnread as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  mockSearch = new URLSearchParams();
  mockedUnread.mockReturnValue(0);
});

describe("web profile tabs and notifications", () => {
  it("shows identity and opens Perfil when there are no unread notices", async () => {
    const { container } = render(<ProfilePage />);

    expect(await screen.findByText("Ana")).toBeInTheDocument();
    expect(screen.getByText("ana@example.com")).toBeInTheDocument();
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
      "Perfil",
      "Notificaciones",
    ]);
    expect(screen.getByRole("tab", { name: "Notificaciones" })).toHaveAttribute(
      "aria-selected",
      "false",
    );
    expect(screen.getByRole("tab", { name: "Perfil" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("link", { name: "Editar perfil" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Editar avatar" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ajustes" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cerrar sesión" })).toBeInTheDocument();
    expect(screen.queryByText("Bandeja de notificaciones")).not.toBeInTheDocument();

    const accessibility = await axe(container);
    expect(accessibility.violations).toHaveLength(0);
  });

  it("opens Notificaciones by default when there are unread notices", async () => {
    mockedUnread.mockReturnValue(2);

    render(<ProfilePage />);

    expect(screen.getByRole("tab", { name: "Notificaciones" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByText("Bandeja de notificaciones")).toBeInTheDocument();
  });

  it("opens Notificaciones from /notifications even without unread notices", async () => {
    mockSearch = new URLSearchParams("tab=notifications");

    render(<ProfilePage />);

    expect(screen.getByRole("tab", { name: "Notificaciones" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByText("Bandeja de notificaciones")).toBeInTheDocument();
  });

  it("switches between tabs and keeps the profile actions reachable", async () => {
    mockedUnread.mockReturnValue(1);

    render(<ProfilePage />);

    fireEvent.click(screen.getByRole("tab", { name: "Perfil" }));
    expect(screen.getByRole("tab", { name: "Perfil" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("link", { name: "Editar perfil" })).toBeInTheDocument();
  });

  it("redirects the legacy /notifications route to Perfil in Notificaciones", () => {
    RedirectPage();
    expect(mockRedirect).toHaveBeenCalledWith("/profile?tab=notifications");
  });
});
