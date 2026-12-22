import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { axe } from "jest-axe";
import type { ReactNode } from "react";

import { api, ApiError, refreshSession } from "@/lib/api";
import * as auth from "@/lib/auth";
import * as session from "@/lib/session";
import { useFamilyDraft } from "@/lib/store/familyDraft";
import { useAuthGuard } from "@/hooks/useAuthGuard";

import LoginPage from "@/app/(auth)/auth/login/page";
import ProfileSetupPage from "@/app/(onboarding)/profile/setup/page";
import FamilySelectPage from "@/app/(onboarding)/family/select/page";
import FamilyCreatePage from "@/app/(onboarding)/family/create/page";
import InvitePage from "@/app/(onboarding)/invite/page";
import FamilyMembersPage from "@/app/(app)/family/members/page";
import HomePage from "@/app/(app)/page";
import SettingsPage from "@/app/(app)/settings/page";
import ProfilePage from "@/app/(app)/profile/page";

const mockRouter = { push: jest.fn(), replace: jest.fn() };
const mockSearchParams = new URLSearchParams();

jest.mock("next/navigation", () => ({
  useRouter: () => mockRouter,
  usePathname: () => "/test",
  useSearchParams: () => mockSearchParams,
}));

jest.mock("@react-oauth/google", () => ({
  GoogleOAuthProvider: ({ children }: { children: ReactNode }) => children,
  GoogleLogin: ({ onSuccess }: { onSuccess: (response: { credential: string }) => void }) => (
    <button type="button" onClick={() => onSuccess({ credential: "google-token" })}>
      Google login
    </button>
  ),
}));

jest.mock("@/lib/auth", () => ({
  signInWithGoogle: jest.fn(),
}));

jest.mock("@/lib/session", () => ({
  getSession: jest.fn(),
  applyTokenResponse: jest.fn(),
  applyFamilyCreated: jest.fn(),
  applyInvitationJoined: jest.fn(),
  updateSession: jest.fn(),
  clearSession: jest.fn(),
  getPendingInviteToken: jest.fn(() => null),
  savePendingInviteToken: jest.fn(),
  clearPendingInviteToken: jest.fn(),
  getPendingInviteCode: jest.fn(() => null),
  savePendingInviteCode: jest.fn(),
  clearPendingInviteCode: jest.fn(),
  capturePendingInviteFromUrl: jest.fn(() => null),
  applyFamilyLeft: jest.fn(),
  getAccessToken: jest.fn(() => "access"),
}));

jest.mock("@/lib/api", () => {
  const actual = jest.requireActual("@/lib/api");
  return {
    ...actual,
    refreshSession: jest.fn(),
    api: {
      signInWithGoogle: jest.fn(),
      updateProfile: jest.fn(),
      deleteAccount: jest.fn(),
      createFamily: jest.fn(),
      getFamily: jest.fn(),
      markSetupCardSeen: jest.fn(),
      createInvitation: jest.fn(),
      listInvitations: jest.fn(),
      cancelInvitation: jest.fn(),
      joinInvitation: jest.fn(),
      joinFamilyByCode: jest.fn(),
      leaveFamily: jest.fn(),
      deleteFamily: jest.fn(),
      promoteMember: jest.fn(),
      revokeAdmin: jest.fn(),
      removeMember: jest.fn(),
    },
  };
});

jest.mock("@/hooks/useAuthGuard", () => ({
  useAuthGuard: jest.fn(),
}));

const mockApi = api as jest.Mocked<typeof api>;
const mockUseAuthGuard = useAuthGuard as jest.Mock;
const mockSession = session as jest.Mocked<typeof session>;
const mockAuth = auth as jest.Mocked<typeof auth>;
const mockRefreshSession = refreshSession as jest.Mock;

function buildSession(overrides: Partial<session.SessionState> = {}): session.SessionState {
  return {
    access_token: "access",
    refresh_token: "refresh",
    user: {
      id: "user-1",
      email: "ana@example.com",
      nombre_visualizacion: "Ana",
      foto_avatar: "https://example.com/ana.png",
      family_id: null,
      role: null,
    },
    needs_profile_setup: false,
    needs_family_setup: false,
    ...overrides,
  };
}

function useSession(current: session.SessionState) {
  mockUseAuthGuard.mockReturnValue({ session: current, ready: true });
}

const family = {
  id: "family-1",
  nombre: "Familia Pérez",
  moneda_local: "MXN",
  creado_por: "user-1",
  fecha_creacion: "2026-10-29T00:00:00Z",
};

class FakeWebSocket {
  static instances: FakeWebSocket[] = [];
  readyState = 0;
  sent: unknown[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: ((event: { code: number }) => void) | null = null;
  onerror: (() => void) | null = null;

  constructor(public url: string) {
    FakeWebSocket.instances.push(this);
  }

  send(raw: string) {
    this.sent.push(JSON.parse(raw));
  }

  open() {
    this.readyState = 1;
    this.onopen?.();
  }

  receive(message: unknown) {
    this.onmessage?.({ data: JSON.stringify(message) });
  }

  close() {
    this.readyState = 3;
  }
}

beforeEach(() => {
  jest.clearAllMocks();
  FakeWebSocket.instances = [];
  (globalThis as { WebSocket?: unknown }).WebSocket = FakeWebSocket;
  mockApi.listInvitations.mockResolvedValue([]);
  mockApi.markSetupCardSeen.mockResolvedValue(undefined);
  mockSearchParams.delete("token");
  mockSession.getPendingInviteCode.mockReturnValue(null);
  mockSession.getPendingInviteCode.mockReturnValue(null);
  window.confirm = jest.fn(() => true);
  window.localStorage.clear();
  useFamilyDraft.setState({
    step: 1,
    nombre: "",
    moneda: "",
    rolFamiliar: "padre",
    hydrated: false,
  });
});

describe("web onboarding flows", () => {
  it("explains the promise with real finance features before asking for an account", () => {
    render(<LoginPage />);

    expect(
      screen.getByText(
        "El lugar de tu familia para organizarse y registrar sus gastos e ingresos.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Registra gastos e ingresos y consulta el mes en un solo lugar"),
    ).toBeInTheDocument();
    expect(screen.queryByText(/en camino/i)).not.toBeInTheDocument();
    expect(
      screen.getByText("Entras con tu cuenta de Google. No publicamos nada en tu nombre."),
    ).toBeInTheDocument();
  });

  it("signs in with Google and redirects to profile setup", async () => {
    const nextSession = buildSession({ needs_profile_setup: true, needs_family_setup: true });
    mockAuth.signInWithGoogle.mockResolvedValue({
      access_token: "access",
      refresh_token: "refresh",
      token_type: "bearer",
      user: nextSession.user,
      needs_profile_setup: true,
      needs_family_setup: true,
    });
    mockSession.applyTokenResponse.mockReturnValue(nextSession);

    render(<LoginPage />);
    fireEvent.click(screen.getByText("Google login"));

    await waitFor(() => expect(mockAuth.signInWithGoogle).toHaveBeenCalledWith("google-token"));
    expect(mockSession.applyTokenResponse).toHaveBeenCalled();
    expect(mockRouter.push).toHaveBeenCalledWith("/profile/setup");
  });

  it("sends invited users to the invite flow after signing in", async () => {
    const nextSession = buildSession({ needs_family_setup: true });
    mockAuth.signInWithGoogle.mockResolvedValue({
      access_token: "access",
      refresh_token: "refresh",
      token_type: "bearer",
      user: nextSession.user,
      needs_profile_setup: false,
      needs_family_setup: true,
    });
    mockSession.applyTokenResponse.mockReturnValue(nextSession);
    mockSession.getPendingInviteCode.mockReturnValue("invite-token");

    render(<LoginPage />);
    fireEvent.click(screen.getByText("Google login"));

    await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith("/invite"));
  });

  it("keeps the first-run order and never lands on Home before there is a family", async () => {
    const nextSession = buildSession({ needs_profile_setup: true, needs_family_setup: true });
    mockAuth.signInWithGoogle.mockResolvedValue({
      access_token: "access",
      refresh_token: "refresh",
      token_type: "bearer",
      user: nextSession.user,
      needs_profile_setup: true,
      needs_family_setup: true,
    });
    mockSession.applyTokenResponse.mockReturnValue(nextSession);

    render(<LoginPage />);
    fireEvent.click(screen.getByText("Google login"));

    await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith("/profile/setup"));
    expect(mockRouter.push).not.toHaveBeenCalledWith("/");
    expect(mockRouter.push).not.toHaveBeenCalledWith("/family/select");
  });

  it("preserves the pending invitation code through login and skips family selection", async () => {
    const nextSession = buildSession({ needs_family_setup: true });
    mockAuth.signInWithGoogle.mockResolvedValue({
      access_token: "access",
      refresh_token: "refresh",
      token_type: "bearer",
      user: nextSession.user,
      needs_profile_setup: false,
      needs_family_setup: true,
    });
    mockSession.applyTokenResponse.mockReturnValue(nextSession);
    mockSession.getPendingInviteCode.mockReturnValue("invite-code");

    render(<LoginPage />);
    fireEvent.click(screen.getByText("Google login"));

    await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith("/invite"));
    expect(mockSession.getPendingInviteCode).toHaveBeenCalled();
    expect(mockRouter.push).not.toHaveBeenCalledWith("/family/select");
  });

  it("sends users who already have a family to Home", async () => {
    const nextSession = buildSession();
    mockAuth.signInWithGoogle.mockResolvedValue({
      access_token: "access",
      refresh_token: "refresh",
      token_type: "bearer",
      user: nextSession.user,
      needs_profile_setup: false,
      needs_family_setup: false,
    });
    mockSession.applyTokenResponse.mockReturnValue(nextSession);

    render(<LoginPage />);
    fireEvent.click(screen.getByText("Google login"));

    await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith("/"));
  });

  it("saves the profile and redirects to family selection", async () => {
    useSession(buildSession({ needs_profile_setup: true, needs_family_setup: true }));
    mockApi.updateProfile.mockResolvedValue({
      id: "user-1",
      nombre_visualizacion: "Ana",
      foto_avatar: "https://example.com/ana.png",
      family_id: null,
      role: null,
    });

    render(<ProfileSetupPage />);
    fireEvent.change(screen.getByLabelText("Nombre de visualización"), {
      target: { value: "Ana" },
    });
    fireEvent.click(screen.getByText("Guardar y continuar"));

    await waitFor(() =>
      expect(mockApi.updateProfile).toHaveBeenCalledWith(
        expect.objectContaining({
          nombre_visualizacion: "Ana",
          foto_avatar: expect.stringMatching(/^data:image\/svg\+xml,/),
        }),
      ),
    );
    expect(mockSession.updateSession).toHaveBeenCalledWith(
      expect.objectContaining({ needs_profile_setup: false }),
    );
    expect(mockRouter.replace).toHaveBeenCalledWith("/family/select");
  });

  it("sends users with a pending invite to the invite flow after profile setup", async () => {
    useSession(buildSession({ needs_profile_setup: true, needs_family_setup: true }));
    mockSession.getPendingInviteCode.mockReturnValue("invite-token");
    mockApi.updateProfile.mockResolvedValue({
      id: "user-1",
      nombre_visualizacion: "Ana",
      foto_avatar: "https://example.com/ana.png",
      family_id: null,
      role: null,
    });

    render(<ProfileSetupPage />);
    fireEvent.change(screen.getByLabelText("Nombre de visualización"), {
      target: { value: "Ana" },
    });
    fireEvent.click(screen.getByText("Guardar y continuar"));

    await waitFor(() => expect(mockApi.updateProfile).toHaveBeenCalled());
    expect(mockRouter.replace).toHaveBeenCalledWith("/invite");
  });

  it("offers create as the primary action when there is no pending code", () => {
    useSession(buildSession({ needs_family_setup: true }));
    mockSession.getPendingInviteCode.mockReturnValue(null);

    render(<FamilySelectPage />);

    const create = screen.getByRole("link", { name: "Crear mi familia" });
    const invited = screen.getByRole("link", { name: "Tengo un código" });
    expect(create).toHaveAttribute("href", "/family/create");
    expect(invited).toHaveAttribute("href", "/invite");
    expect(create.className).toContain("bg-primary");
    expect(invited.className).toContain("border-outline");
    expect(screen.queryByText(/próxima entrega/)).not.toBeInTheDocument();
  });

  it("offers join as the primary action when an invitation code is pending", () => {
    useSession(buildSession({ needs_family_setup: true }));
    mockSession.getPendingInviteCode.mockReturnValue("ABCD1234");

    render(<FamilySelectPage />);

    const join = screen.getByRole("link", { name: "Unirme con mi código" });
    const create = screen.getByRole("link", { name: "Crear mi familia" });
    expect(join).toHaveAttribute("href", "/invite");
    expect(create).toHaveAttribute("href", "/family/create");
    expect(join.className).toContain("bg-primary");
    expect(create.className).toContain("border-outline");
  });

  it("creates a family stepping through the wizard and stores the refreshed tokens", async () => {
    useSession(buildSession({ needs_family_setup: true }));
    mockApi.createFamily.mockResolvedValue({
      family,
      membership: { role: "admin", estado: "activo" },
      tokens: { access_token: "new-access", refresh_token: "new-refresh", token_type: "bearer" },
    });

    render(<FamilyCreatePage />);

    expect(
      await screen.findByText(
        "Crea tu familia, invita a sus integrantes y mantén todo organizado en un solo lugar.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/La moneda se elige ahora/)).not.toBeInTheDocument();

    const nameField = await screen.findByLabelText("Nombre de la familia");
    fireEvent.change(nameField, { target: { value: "Familia Pérez" } });
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));

    expect(
      await screen.findByText(
        "La moneda se elige ahora y se aplica a todos los registros de la familia. No se puede cambiar después.",
      ),
    ).toBeInTheDocument();

    fireEvent.change(await screen.findByLabelText(/Moneda local/), {
      target: { value: "EUR" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));

    expect(await screen.findByText("Revisa antes de crear")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Crear familia" }));

    await waitFor(() =>
      expect(mockApi.createFamily).toHaveBeenCalledWith({
        nombre: "Familia Pérez",
        moneda_local: "EUR",
        rol_familiar: "padre",
      }),
    );
    expect(mockSession.applyFamilyCreated).toHaveBeenCalled();
    expect(mockSession.clearPendingInviteCode).toHaveBeenCalled();
    expect(mockRouter.replace).toHaveBeenCalledWith("/");
  });

  it("blocks the wizard step until the name is valid and keeps values when going back", async () => {
    useSession(buildSession({ needs_family_setup: true }));

    render(<FamilyCreatePage />);

    const nameField = await screen.findByLabelText("Nombre de la familia");
    const continueButton = screen.getByRole("button", { name: "Continuar" });
    expect(continueButton).toBeDisabled();

    fireEvent.change(nameField, { target: { value: "Familia Pérez" } });
    expect(continueButton).toBeEnabled();
    fireEvent.click(continueButton);

    fireEvent.change(await screen.findByLabelText(/Moneda local/), {
      target: { value: "EUR" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    expect(await screen.findByText("Revisa antes de crear")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Atrás" }));
    expect(screen.getByLabelText(/Moneda local/)).toHaveValue("EUR");
    fireEvent.click(screen.getByRole("button", { name: "Atrás" }));
    expect(screen.getByLabelText("Nombre de la familia")).toHaveValue("Familia Pérez");
  });

  it("has no detectable accessibility violations across the wizard steps", async () => {
    useSession(buildSession({ needs_family_setup: true }));

    const { container } = render(<FamilyCreatePage />);
    await screen.findByLabelText("Nombre de la familia");

    let results = await axe(container);
    expect(results.violations).toHaveLength(0);

    fireEvent.change(screen.getByLabelText("Nombre de la familia"), {
      target: { value: "Familia Pérez" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    await screen.findByLabelText(/Moneda local/);

    results = await axe(container);
    expect(results.violations).toHaveLength(0);

    fireEvent.change(screen.getByLabelText(/Moneda local/), { target: { value: "EUR" } });
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    await screen.findByText("Revisa antes de crear");

    results = await axe(container);
    expect(results.violations).toHaveLength(0);
  });

  it("joins a family with an invitation code", async () => {
    mockSession.getPendingInviteCode.mockReturnValue("ABCD1234");
    useSession(buildSession({ needs_family_setup: true }));
    mockApi.joinFamilyByCode.mockResolvedValue({
      family_id: "family-1",
      role: "member",
      estado: "activo",
      tokens: { access_token: "join-access", refresh_token: "join-refresh", token_type: "bearer" },
    });

    render(<InvitePage />);
    expect(screen.getByLabelText("Código de invitación")).toHaveValue("ABCD1234");
    fireEvent.change(screen.getByLabelText("Código de invitación"), {
      target: { value: "abcd-1234" },
    });
    expect(mockSession.savePendingInviteCode).toHaveBeenCalledWith("ABCD1234");
    fireEvent.click(screen.getByText("Unirme a la familia"));

    await waitFor(() =>
      expect(mockApi.joinFamilyByCode).toHaveBeenCalledWith({
        codigo: "ABCD1234",
      }),
    );
    expect(mockSession.applyInvitationJoined).toHaveBeenCalled();
    expect(mockSession.clearPendingInviteCode).toHaveBeenCalled();
    expect(mockRouter.replace).toHaveBeenCalledWith("/");
  });

  it("shows an inline translated error for an expired invitation code", async () => {
    mockSession.getPendingInviteCode.mockReturnValue("ABCD1234");
    useSession(buildSession({ needs_family_setup: true }));
    mockApi.joinFamilyByCode.mockRejectedValue(
      new ApiError(400, "errors.details.invitationCodeExpired"),
    );

    render(<InvitePage />);
    fireEvent.click(screen.getByText("Unirme a la familia"));

    await waitFor(() =>
      expect(screen.getByLabelText("Código de invitación")).toHaveAttribute("aria-invalid", "true"),
    );
    expect(screen.getByText("Este código de invitación ha caducado.")).toBeInTheDocument();
  });

  it("lets an admin invite, promote and remove a normal member", async () => {
    useSession(buildSession({ user: { ...buildSession().user, role: "admin" } }));
    const baseMembers = [
      {
        user_id: "user-1",
        nombre_visualizacion: "Ana",
        foto_avatar: null,
        role: "admin",
        parentesco: null,
        estado: "activo",
      },
      {
        user_id: "user-2",
        nombre_visualizacion: "Luis",
        foto_avatar: null,
        role: "member",
        parentesco: "hijo",
        estado: "activo",
      },
      {
        user_id: "user-3",
        nombre_visualizacion: "Marta",
        foto_avatar: null,
        role: "member",
        parentesco: "hija",
        estado: "activo",
      },
    ];
    mockApi.getFamily
      .mockResolvedValueOnce({
        family,
        members: baseMembers,
        member_count: 3,
        puesta_en_marcha_vista: false,
      })
      .mockResolvedValue({
        family,
        members: baseMembers.map((member) =>
          member.user_id === "user-2" ? { ...member, role: "admin" } : member,
        ),
        member_count: 3,
        puesta_en_marcha_vista: false,
      });
    mockApi.createInvitation.mockResolvedValue({
      invitation_id: "invitation-1",
      codigo: "ABCD1234",
      rol_familiar: "madre",
      usado: false,
      expira_en: "2027-11-02T00:00:00Z",
    });
    mockApi.promoteMember.mockResolvedValue({ success: true });
    mockApi.removeMember.mockResolvedValue({ success: true });

    render(<FamilyMembersPage />);

    await screen.findByText("Familia Pérez");
    fireEvent.click(screen.getByRole("button", { name: "Invitar" }));
    const roleSelect = screen.getByLabelText("Rol de la persona que invitas");
    expect(roleSelect).toHaveValue("hijo");
    fireEvent.change(roleSelect, { target: { value: "madre" } });
    expect(screen.getAllByRole("button", { name: "Generar invitación" })).toHaveLength(1);

    fireEvent.click(screen.getByText("Generar invitación"));
    await waitFor(() =>
      expect(mockApi.createInvitation).toHaveBeenCalledWith({
        rolFamiliar: "madre",
      }),
    );
    expect(screen.getByText("ABCD-1234")).toBeInTheDocument();
    expect(await screen.findByText("Invitación para: Madre")).toBeInTheDocument();
    expect(screen.queryByText(/invite\?token=/)).not.toBeInTheDocument();

    const luisRow = screen.getByText("Luis").closest("li");
    expect(luisRow).not.toBeNull();
    fireEvent.click(within(luisRow!).getByRole("button", { name: "Promover" }));
    await waitFor(() => expect(mockApi.promoteMember).toHaveBeenCalledWith("user-2"));
    expect(await screen.findByText("Miembro promovido a administrador.")).toBeInTheDocument();

    expect(screen.getAllByRole("button", { name: "Expulsar" })).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Expulsar" }));
    expect(screen.getByText("¿Dar de baja a Marta del grupo?")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Dar de baja" }));
    await waitFor(() => expect(mockApi.removeMember).toHaveBeenCalledWith("user-3"));
  });

  it("does not offer removal for administrators", async () => {
    useSession(buildSession({ user: { ...buildSession().user, role: "admin" } }));
    mockApi.getFamily.mockResolvedValue({
      family,
      members: [
        {
          user_id: "user-1",
          nombre_visualizacion: "Ana",
          foto_avatar: null,
          role: "admin",
          parentesco: null,
          estado: "activo",
        },
        {
          user_id: "user-2",
          nombre_visualizacion: "Luis",
          foto_avatar: null,
          role: "admin",
          parentesco: null,
          estado: "activo",
        },
      ],
      member_count: 2,
      puesta_en_marcha_vista: false,
    });

    render(<FamilyMembersPage />);

    await screen.findByText("Familia Pérez");
    expect(screen.queryByRole("button", { name: "Expulsar" })).not.toBeInTheDocument();
  });

  it("disables promotion when both admin slots are occupied", async () => {
    useSession(buildSession({ user: { ...buildSession().user, role: "admin" } }));
    mockApi.getFamily.mockResolvedValue({
      family,
      members: [
        {
          user_id: "user-1",
          nombre_visualizacion: "Ana",
          foto_avatar: null,
          role: "admin",
          rol_familiar: "padre",
          parentesco: null,
          estado: "activo",
        },
        {
          user_id: "user-2",
          nombre_visualizacion: "Elena",
          foto_avatar: null,
          role: "admin",
          rol_familiar: "madre",
          parentesco: null,
          estado: "activo",
        },
        {
          user_id: "user-3",
          nombre_visualizacion: "Luis",
          foto_avatar: null,
          role: "member",
          rol_familiar: "hijo",
          parentesco: null,
          estado: "activo",
        },
      ],
      member_count: 3,
      puesta_en_marcha_vista: false,
    });

    render(<FamilyMembersPage />);
    await screen.findByText("Familia Pérez");

    expect(screen.getByRole("button", { name: "Promover" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Revocar administración" })).not.toBeInTheDocument();
  });

  it("lets a parent admin revoke a promoted admin after confirmation", async () => {
    useSession(buildSession({ user: { ...buildSession().user, role: "admin" } }));
    mockApi.getFamily.mockResolvedValue({
      family,
      members: [
        {
          user_id: "user-1",
          nombre_visualizacion: "Ana",
          foto_avatar: null,
          role: "admin",
          rol_familiar: "padre",
          parentesco: null,
          estado: "activo",
        },
        {
          user_id: "user-2",
          nombre_visualizacion: "Luis",
          foto_avatar: null,
          role: "admin",
          rol_familiar: "hijo",
          parentesco: null,
          estado: "activo",
        },
      ],
      member_count: 2,
      puesta_en_marcha_vista: false,
    });
    mockApi.revokeAdmin.mockResolvedValue({ success: true });

    render(<FamilyMembersPage />);
    await screen.findByText("Familia Pérez");
    fireEvent.click(screen.getByRole("button", { name: "Revocar administración" }));
    expect(
      screen.getByText("¿Revocar la administración de Luis? Seguirá formando parte de la familia."),
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getAllByRole("button", { name: "Revocar administración" })[1],
    );
    await waitFor(() => expect(mockApi.revokeAdmin).toHaveBeenCalledWith("user-2"));
    expect(await screen.findByText("Administración revocada.")).toBeInTheDocument();
  });

  it("hides the revoke action from a promoted admin", async () => {
    useSession(buildSession({ user: { ...buildSession().user, role: "admin" } }));
    mockApi.getFamily.mockResolvedValue({
      family,
      members: [
        {
          user_id: "user-1",
          nombre_visualizacion: "Ana",
          foto_avatar: null,
          role: "admin",
          rol_familiar: "hijo",
          parentesco: null,
          estado: "activo",
        },
        {
          user_id: "user-2",
          nombre_visualizacion: "Elena",
          foto_avatar: null,
          role: "admin",
          rol_familiar: "madre",
          parentesco: null,
          estado: "activo",
        },
      ],
      member_count: 2,
      puesta_en_marcha_vista: false,
    });

    render(<FamilyMembersPage />);
    await screen.findByText("Familia Pérez");
    expect(screen.queryByRole("button", { name: "Revocar administración" })).not.toBeInTheDocument();
  });

  it("links your own member row to edit your profile", async () => {
    useSession(buildSession({ user: { ...buildSession().user, role: "admin" } }));
    mockApi.getFamily.mockResolvedValue({
      family,
      members: [
        {
          user_id: "user-1",
          nombre_visualizacion: "Ana",
          foto_avatar: null,
          role: "admin",
          parentesco: null,
          estado: "activo",
        },
      ],
      member_count: 1,
      puesta_en_marcha_vista: false,
    });

    render(<FamilyMembersPage />);

    await screen.findByText("Familia Pérez");
    expect(screen.getByRole("link", { name: "Editar mi perfil" })).toHaveAttribute(
      "href",
      "/profile/edit",
    );
  });

  it("hides the invitations card when there are no pending codes", async () => {
    useSession(buildSession({ user: { ...buildSession().user, role: "admin" } }));
    mockApi.getFamily.mockResolvedValue({
      family,
      members: [
        {
          user_id: "user-1",
          nombre_visualizacion: "Ana",
          foto_avatar: null,
          role: "admin",
          parentesco: null,
          estado: "activo",
        },
      ],
      member_count: 1,
      puesta_en_marcha_vista: false,
    });
    mockApi.listInvitations.mockResolvedValue([]);

    render(<FamilyMembersPage />);

    await waitFor(() => expect(mockApi.listInvitations).toHaveBeenCalled());
    expect(screen.queryByText("Invitaciones")).not.toBeInTheDocument();
  });

  it("lists pending invitations with their codes", async () => {
    useSession(buildSession({ user: { ...buildSession().user, role: "admin" } }));
    mockApi.getFamily.mockResolvedValue({
      family,
      members: [
        {
          user_id: "user-1",
          nombre_visualizacion: "Ana",
          foto_avatar: null,
          role: "admin",
          parentesco: null,
          estado: "activo",
        },
      ],
      member_count: 1,
      puesta_en_marcha_vista: false,
    });
    mockApi.listInvitations.mockResolvedValue([
      {
        invitation_id: "invitation-1",
        codigo: "ABCD1234",
        rol_familiar: "abuela",
        usado: false,
        expira_en: "2027-12-03T00:00:00Z",
      },
    ]);

    render(<FamilyMembersPage />);

    expect(await screen.findByText("Invitaciones")).toBeInTheDocument();
    expect(screen.getByText("ABCD-1234")).toBeInTheDocument();
    expect(screen.getByText("Invitación para: Abuela")).toBeInTheDocument();
  });

  it("removes an accepted invitation and shows the new member on the next refresh", async () => {
    const refreshCallbacks: (() => void)[] = [];
    const setIntervalSpy = jest.spyOn(window, "setInterval").mockImplementation(((
      handler: Parameters<typeof window.setInterval>[0],
    ) => {
      if (typeof handler === "function") refreshCallbacks.push(() => handler());
      return 1 as unknown as ReturnType<typeof window.setInterval>;
    }) as typeof window.setInterval);

    try {
      useSession(buildSession({ user: { ...buildSession().user, role: "admin" } }));
      mockApi.getFamily
        .mockResolvedValueOnce({
          family,
          members: [
            {
              user_id: "user-1",
              nombre_visualizacion: "Ana",
              foto_avatar: null,
              role: "admin",
              parentesco: null,
              estado: "activo",
            },
          ],
          member_count: 1,
          puesta_en_marcha_vista: false,
        })
        .mockResolvedValue({
          family,
          members: [
            {
              user_id: "user-1",
              nombre_visualizacion: "Ana",
              foto_avatar: null,
              role: "admin",
              parentesco: null,
              estado: "activo",
            },
            {
              user_id: "user-2",
              nombre_visualizacion: "Luis",
              foto_avatar: null,
              role: "member",
              parentesco: "hijo",
              estado: "activo",
            },
          ],
          member_count: 2,
          puesta_en_marcha_vista: false,
        });
      mockApi.listInvitations
        .mockResolvedValueOnce([
          {
            invitation_id: "invitation-1",
            codigo: "ABCD1234",
            rol_familiar: "hijo",
            usado: false,
            expira_en: "2027-12-03T00:00:00Z",
          },
        ])
        .mockResolvedValue([]);

      render(<FamilyMembersPage />);
      expect(await screen.findByText("ABCD-1234")).toBeInTheDocument();
      expect(setIntervalSpy).toHaveBeenCalledWith(expect.any(Function), 30000);
      expect(setIntervalSpy.mock.calls.some(([, delay]) => delay === 5000)).toBe(false);
      expect(screen.queryByText("Luis")).not.toBeInTheDocument();
      expect(refreshCallbacks.length).toBeGreaterThanOrEqual(2);

      await act(async () => {
        for (const refresh of refreshCallbacks) refresh();
      });

      await waitFor(() => expect(screen.queryByText("ABCD-1234")).not.toBeInTheDocument());
      expect(await screen.findByText("Luis")).toBeInTheDocument();
    } finally {
      setIntervalSpy.mockRestore();
    }
  });

  it("retries when the pending invitations fail to load", async () => {
    useSession(buildSession({ user: { ...buildSession().user, role: "admin" } }));
    mockApi.getFamily.mockResolvedValue({
      family,
      members: [
        {
          user_id: "user-1",
          nombre_visualizacion: "Ana",
          foto_avatar: null,
          role: "admin",
          parentesco: null,
          estado: "activo",
        },
      ],
      member_count: 1,
      puesta_en_marcha_vista: false,
    });
    mockApi.listInvitations.mockRejectedValueOnce(
      new ApiError(500, "errors.details.serverError"),
    );

    render(<FamilyMembersPage />);

    expect(
      await screen.findByText("No pudimos cargar las invitaciones."),
    ).toBeInTheDocument();
    mockApi.listInvitations.mockResolvedValueOnce([]);
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    await waitFor(() => expect(mockApi.listInvitations).toHaveBeenCalledTimes(2));
  });

  it("cancels a pending invitation after a confirmation that names its role", async () => {
    useSession(buildSession({ user: { ...buildSession().user, role: "admin" } }));
    mockApi.getFamily.mockResolvedValue({
      family,
      members: [
        {
          user_id: "user-1",
          nombre_visualizacion: "Ana",
          foto_avatar: null,
          role: "admin",
          parentesco: null,
          estado: "activo",
        },
      ],
      member_count: 1,
      puesta_en_marcha_vista: false,
    });
    mockApi.listInvitations.mockResolvedValue([
      {
        invitation_id: "invitation-1",
        codigo: "ABCD1234",
        rol_familiar: "abuela",
        usado: false,
        expira_en: "2027-12-03T00:00:00Z",
      },
    ]);
    mockApi.cancelInvitation.mockResolvedValue(undefined);

    render(<FamilyMembersPage />);

    expect(await screen.findByText("Invitación para: Abuela")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar invitación" }));
    expect(
      screen.getByText("¿Cancelar la invitación para Abuela? El código dejará de funcionar."),
    ).toBeInTheDocument();
    const confirmButtons = screen.getAllByRole("button", { name: "Cancelar invitación" });
    fireEvent.click(confirmButtons[confirmButtons.length - 1]);

    await waitFor(() =>
      expect(mockApi.cancelInvitation).toHaveBeenCalledWith("invitation-1"),
    );
    expect(await screen.findByText("Invitación cancelada.")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText("ABCD-1234")).not.toBeInTheDocument());
  });

  it("keeps a long member name and its actions in a single row", async () => {
    const longName = "Alejandra María de los Ángeles Fernández de Córdoba";
    useSession(buildSession({ user: { ...buildSession().user, role: "admin" } }));
    mockApi.getFamily.mockResolvedValue({
      family,
      members: [
        {
          user_id: "user-1",
          nombre_visualizacion: "Ana",
          foto_avatar: null,
          role: "admin",
          parentesco: null,
          estado: "activo",
        },
        {
          user_id: "user-2",
          nombre_visualizacion: longName,
          foto_avatar: null,
          role: "member",
          parentesco: "hijo",
          estado: "activo",
        },
      ],
      member_count: 2,
      puesta_en_marcha_vista: false,
    });

    render(<FamilyMembersPage />);

    const name = await screen.findByText(longName);
    const row = name.closest("li");
    expect(row).not.toBeNull();
    expect(row!.className).toContain("flex");
    expect(row!.className).not.toContain("flex-col");

    const remove = screen.getByRole("button", { name: "Expulsar" });
    const actions = remove.parentElement;
    expect(actions!.className).toContain("shrink-0");
    expect(actions!.className).toContain("flex-nowrap");
    expect(screen.getByRole("button", { name: "Promover" })).toBeInTheDocument();
  });

  it("asks for a second relationship level only for the Other group", async () => {
    useSession(buildSession({ user: { ...buildSession().user, role: "admin" } }));
    mockApi.getFamily.mockResolvedValue({
      family,
      members: [
        {
          user_id: "user-1",
          nombre_visualizacion: "Ana",
          foto_avatar: null,
          role: "admin",
          parentesco: null,
          estado: "activo",
        },
      ],
      member_count: 1,
      puesta_en_marcha_vista: false,
    });
    mockApi.createInvitation.mockResolvedValue({
      invitation_id: "invitation-1",
      codigo: "ABCD1234",
      rol_familiar: "abuela",
      usado: false,
      expira_en: "2027-11-02T00:00:00Z",
    });

    render(<FamilyMembersPage />);
    await screen.findByText("Familia Pérez");
    fireEvent.click(screen.getByRole("button", { name: "Invitar" }));

    const groupSelect = screen.getByLabelText("Rol de la persona que invitas");
    expect(screen.getByRole("option", { name: "Padre" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Madre" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Hijo" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Hija" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Otro" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Vínculo familiar")).not.toBeInTheDocument();

    fireEvent.change(groupSelect, { target: { value: "otro" } });
    const relationSelect = screen.getByLabelText("Vínculo familiar");
    expect(screen.getByRole("option", { name: "Abuelo" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Abuela" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Tío" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Tía" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Sobrino" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Sobrina" })).toBeInTheDocument();

    fireEvent.click(screen.getByText("Generar invitación"));
    await waitFor(() => expect(mockApi.createInvitation).not.toHaveBeenCalled());
    expect(screen.getByText("Elige el vínculo familiar para continuar.")).toBeInTheDocument();

    fireEvent.change(relationSelect, { target: { value: "abuela" } });
    fireEvent.click(screen.getByText("Generar invitación"));
    await waitFor(() =>
      expect(mockApi.createInvitation).toHaveBeenCalledWith({
        rolFamiliar: "abuela",
      }),
    );

    fireEvent.change(groupSelect, { target: { value: "hijo" } });
    expect(screen.queryByLabelText("Vínculo familiar")).not.toBeInTheDocument();
  });

  it("saves other as a plain role without asking for text", async () => {
    useSession(buildSession({ user: { ...buildSession().user, role: "admin" } }));
    mockApi.getFamily.mockResolvedValue({
      family,
      members: [
        {
          user_id: "user-1",
          nombre_visualizacion: "Ana",
          foto_avatar: null,
          role: "admin",
          parentesco: null,
          estado: "activo",
        },
      ],
      member_count: 1,
      puesta_en_marcha_vista: false,
    });
    mockApi.createInvitation.mockResolvedValue({
      invitation_id: "invitation-1",
      codigo: "ABCD1234",
      rol_familiar: "otro",
      usado: false,
      expira_en: "2027-11-02T00:00:00Z",
    });

    render(<FamilyMembersPage />);
    await screen.findByText("Familia Pérez");
    fireEvent.click(screen.getByRole("button", { name: "Invitar" }));
    fireEvent.change(screen.getByLabelText("Rol de la persona que invitas"), {
      target: { value: "otro" },
    });
    fireEvent.change(screen.getByLabelText("Vínculo familiar"), {
      target: { value: "otro" },
    });
    fireEvent.click(screen.getByText("Generar invitación"));

    await waitFor(() =>
      expect(mockApi.createInvitation).toHaveBeenCalledWith({ rolFamiliar: "otro" }),
    );
  });

  it("hides the invite entry point from members", async () => {
    useSession(buildSession({ user: { ...buildSession().user, role: "member" } }));
    mockApi.getFamily.mockResolvedValue({
      family,
      members: [
        {
          user_id: "user-1",
          nombre_visualizacion: "Ana",
          foto_avatar: null,
          role: "member",
          parentesco: null,
          estado: "activo",
        },
      ],
      member_count: 1,
      puesta_en_marcha_vista: false,
    });

    render(<FamilyMembersPage />);
    await screen.findByText("Familia Pérez");

    expect(screen.queryByRole("button", { name: "Invitar" })).not.toBeInTheDocument();
    expect(screen.queryByText("Invitaciones")).not.toBeInTheDocument();
    expect(screen.queryByText("Generar invitación")).not.toBeInTheDocument();
    expect(mockApi.listInvitations).not.toHaveBeenCalled();
  });

  it("disables the invite button when the family is full", async () => {
    useSession(buildSession({ user: { ...buildSession().user, role: "admin" } }));
    mockApi.getFamily.mockResolvedValue({
      family,
      members: [
        {
          user_id: "user-1",
          nombre_visualizacion: "Ana",
          foto_avatar: null,
          role: "admin",
          parentesco: null,
          estado: "activo",
        },
      ],
      member_count: 5,
      puesta_en_marcha_vista: false,
    });

    render(<FamilyMembersPage />);
    await screen.findByText("Familia Pérez");

    expect(screen.getByRole("button", { name: "Invitar" })).toBeDisabled();
  });

  it("has no detectable accessibility violations on family selection", async () => {
    useSession(buildSession({ needs_family_setup: true }));
    mockSession.getPendingInviteCode.mockReturnValue("ABCD1234");

    const { container } = render(<FamilySelectPage />);

    const results = await axe(container);
    expect(results.violations).toHaveLength(0);
  });

  it("has no detectable accessibility violations on the invitation screen", async () => {
    useSession(buildSession({ needs_family_setup: true }));
    mockSession.getPendingInviteCode.mockReturnValue("ABCD1234");

    const { container } = render(<InvitePage />);

    const results = await axe(container);
    expect(results.violations).toHaveLength(0);
  });

  it("has no detectable accessibility violations on members for an admin", async () => {
    useSession(buildSession({ user: { ...buildSession().user, role: "admin" } }));
    mockApi.getFamily.mockResolvedValue({
      family,
      members: [
        {
          user_id: "user-1",
          nombre_visualizacion: "Ana",
          foto_avatar: null,
          role: "admin",
          parentesco: null,
          estado: "activo",
        },
      ],
      member_count: 1,
      puesta_en_marcha_vista: false,
    });

    const { container } = render(<FamilyMembersPage />);
    await screen.findByText("Familia Pérez");

    fireEvent.click(screen.getByRole("button", { name: "Invitar" }));
    fireEvent.change(screen.getByLabelText("Rol de la persona que invitas"), {
      target: { value: "otro" },
    });
    expect(screen.getByLabelText("Vínculo familiar")).toBeInTheDocument();

    const results = await axe(container);
    expect(results.violations).toHaveLength(0);
  });

  it("shows legacy members without family role as members", async () => {
    useSession(buildSession({ user: { ...buildSession().user, role: "admin" } }));
    mockApi.getFamily.mockResolvedValue({
      family,
      members: [
        {
          user_id: "user-1",
          nombre_visualizacion: "Ana",
          foto_avatar: null,
          role: "admin",
          rol_familiar: "padre",
          parentesco: null,
          estado: "activo",
        },
        {
          user_id: "user-2",
          nombre_visualizacion: "Luis",
          foto_avatar: null,
          role: "member",
          parentesco: "hija",
          estado: "activo",
        },
      ],
      member_count: 2,
      puesta_en_marcha_vista: false,
    });

    render(<FamilyMembersPage />);
    await screen.findByText("Familia Pérez");

    expect(screen.getByText("Miembro")).toBeInTheDocument();
    expect(screen.queryByText("hija")).not.toBeInTheDocument();
  });

  it("deletes the family when it has one member", async () => {
    useSession(
      buildSession({
        user: { ...buildSession().user, family_id: "family-1", role: "admin" },
      }),
    );
    mockApi.getFamily.mockResolvedValue({
      family,
      members: [
        {
          user_id: "user-1",
          nombre_visualizacion: "Ana",
          foto_avatar: null,
          role: "admin",
          parentesco: null,
          estado: "activo",
        },
      ],
      member_count: 1,
      puesta_en_marcha_vista: false,
    });
    mockApi.deleteFamily.mockResolvedValue({
      success: true,
      family_id: null,
      tokens: { access_token: "left-access", refresh_token: "left-refresh", token_type: "bearer" },
    });

    render(<FamilyMembersPage />);
    await screen.findByText("Familia Pérez");

    fireEvent.click(screen.getAllByRole("button", { name: "Eliminar familia" })[0]);
    await waitFor(() =>
      expect(screen.getAllByRole("button", { name: "Eliminar familia" })).toHaveLength(2),
    );
    const confirmButtons = screen.getAllByRole("button", { name: "Eliminar familia" });
    fireEvent.click(confirmButtons[confirmButtons.length - 1]);

    await waitFor(() => expect(mockApi.deleteFamily).toHaveBeenCalledTimes(1));
    expect(mockSession.applyFamilyLeft).toHaveBeenCalledWith(
      expect.objectContaining({
        success: true,
        tokens: expect.objectContaining({ access_token: "left-access" }),
      }),
    );
    expect(mockRouter.replace).toHaveBeenCalledWith("/family/select");
  });

  it("leaves the family when it has more than one member", async () => {
    useSession(
      buildSession({
        user: { ...buildSession().user, family_id: "family-1", role: "admin" },
      }),
    );
    mockApi.getFamily.mockResolvedValue({
      family,
      members: [
        {
          user_id: "user-1",
          nombre_visualizacion: "Ana",
          foto_avatar: null,
          role: "admin",
          parentesco: null,
          estado: "activo",
        },
        {
          user_id: "user-2",
          nombre_visualizacion: "Luis",
          foto_avatar: null,
          role: "member",
          parentesco: "hijo",
          estado: "activo",
        },
      ],
      member_count: 2,
      puesta_en_marcha_vista: false,
    });
    mockApi.leaveFamily.mockResolvedValue({
      success: true,
      family_id: null,
      tokens: { access_token: "left-access", refresh_token: "left-refresh", token_type: "bearer" },
    });

    render(<FamilyMembersPage />);
    await screen.findByText("Familia Pérez");

    fireEvent.click(screen.getAllByRole("button", { name: "Abandonar familia" })[0]);
    await waitFor(() =>
      expect(screen.getAllByRole("button", { name: "Abandonar familia" })).toHaveLength(2),
    );
    const confirmButtons = screen.getAllByRole("button", { name: "Abandonar familia" });
    fireEvent.click(confirmButtons[confirmButtons.length - 1]);

    await waitFor(() => expect(mockApi.leaveFamily).toHaveBeenCalledTimes(1));
    expect(mockSession.applyFamilyLeft).toHaveBeenCalledWith(
      expect.objectContaining({
        success: true,
        tokens: expect.objectContaining({ access_token: "left-access" }),
      }),
    );
    expect(mockRouter.replace).toHaveBeenCalledWith("/family/select");
  });

  it("reconciles the session when the active membership is gone", async () => {
    useSession(
      buildSession({
        user: { ...buildSession().user, family_id: "family-1", role: "member" },
      }),
    );
    mockApi.getFamily.mockRejectedValue(
      new ApiError("Aún no perteneces a ningún grupo familiar.", 403),
    );
    mockRefreshSession.mockResolvedValue(
      buildSession({
        user: { ...buildSession().user, family_id: null, role: null },
        needs_family_setup: true,
      }),
    );

    render(<FamilyMembersPage />);

    await waitFor(() => expect(mockRefreshSession).toHaveBeenCalled());
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith("/family/select"));
  });
});

describe("web home", () => {
  const detail = {
    family,
    members: [
      {
        user_id: "user-1",
        nombre_visualizacion: "Ana",
        foto_avatar: null,
        role: "admin",
        parentesco: null,
        estado: "activo",
      },
    ],
    member_count: 1,
    puesta_en_marcha_vista: false,
  };
  const completeDetail = {
    family,
    members: [
      ...detail.members,
      {
        user_id: "user-2",
        nombre_visualizacion: "Luis",
        foto_avatar: null,
        role: "member",
        parentesco: "hijo",
        estado: "activo",
      },
    ],
    member_count: 2,
    puesta_en_marcha_vista: false,
  };

  it("shows the family summary and the setup checklist instead of redirecting", async () => {
    useSession(buildSession());
    mockApi.getFamily.mockResolvedValue(detail);

    render(<HomePage />);

    expect(await screen.findByText("Familia Pérez")).toBeInTheDocument();
    expect(screen.getByText("Hola, Ana.")).toBeInTheDocument();
    expect(screen.getByText("2 de 3 pasos completados")).toBeInTheDocument();
    expect(screen.getByText("Agregar integrantes a tu familia")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Invitar a alguien" })).toBeInTheDocument();
    expect(mockApi.markSetupCardSeen).not.toHaveBeenCalled();
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });

  it("does not show the removed family, profile or settings shortcuts on Home", async () => {
    useSession(buildSession());
    mockApi.getFamily.mockResolvedValue(detail);

    render(<HomePage />);

    expect(await screen.findByText("Familia Pérez")).toBeInTheDocument();
    expect(screen.getByText("Agregar integrantes a tu familia")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Ver familia" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Editar perfil" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Abrir ajustes" })).not.toBeInTheDocument();
  });

  it("retries loading when the family request fails", async () => {
    useSession(buildSession());
    mockApi.getFamily
      .mockRejectedValueOnce(new ApiError("boom", 500))
      .mockResolvedValueOnce(detail);

    render(<HomePage />);

    expect(await screen.findByRole("alert")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));

    expect(await screen.findByText("Familia Pérez")).toBeInTheDocument();
    expect(mockApi.getFamily).toHaveBeenCalledTimes(2);
  });

  it("auto-hides the setup card after 30 seconds and marks it seen once", async () => {
    jest.useFakeTimers();
    try {
      useSession(buildSession());
      mockApi.getFamily.mockResolvedValue(completeDetail);
      mockApi.markSetupCardSeen.mockResolvedValue(undefined);

      render(<HomePage />);
      await act(async () => {
        await Promise.resolve();
        await Promise.resolve();
      });

      expect(screen.getByText("Puesta en marcha")).toBeInTheDocument();
      expect(mockApi.markSetupCardSeen).toHaveBeenCalledTimes(1);

      await act(async () => {
        jest.advanceTimersByTime(29_999);
      });
      expect(screen.getByText("Puesta en marcha")).toBeInTheDocument();

      await act(async () => {
        jest.advanceTimersByTime(1);
      });
      await act(async () => {
        jest.advanceTimersByTime(250);
      });

      expect(screen.queryByText("Puesta en marcha")).not.toBeInTheDocument();
      expect(mockApi.markSetupCardSeen).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });

  it("uses the completed invite copy without a member count", async () => {
    useSession(buildSession());
    mockApi.getFamily.mockResolvedValue(completeDetail);

    render(<HomePage />);

    expect(await screen.findByText("Integrantes agregados")).toBeInTheDocument();
    expect(screen.queryByText(/Ya son/)).not.toBeInTheDocument();
  });

  it("reappears in the open home after the family drops to one member and allows marking again", async () => {
    jest.useFakeTimers();
    try {
      useSession(buildSession());
      mockApi.getFamily.mockResolvedValue(completeDetail);
      mockApi.markSetupCardSeen.mockResolvedValue(undefined);

      render(<HomePage />);
      await act(async () => {
        await Promise.resolve();
        await Promise.resolve();
      });

      expect(screen.getByText("Puesta en marcha")).toBeInTheDocument();
      expect(screen.getByText("Integrantes agregados")).toBeInTheDocument();
      expect(mockApi.markSetupCardSeen).toHaveBeenCalledTimes(1);

      await act(async () => {
        jest.advanceTimersByTime(30_250);
      });
      expect(screen.queryByText("Puesta en marcha")).not.toBeInTheDocument();

      const socket = FakeWebSocket.instances[0];
      expect(socket).toBeDefined();
      await act(async () => {
        socket.open();
        socket.receive({ type: "ready", protocol: 1, family_id: "family-1" });
      });

      mockApi.getFamily.mockResolvedValue({ ...detail, puesta_en_marcha_vista: false });
      await act(async () => {
        socket.receive({ type: "family.changed", family_id: "family-1" });
        await Promise.resolve();
        await Promise.resolve();
      });

      expect(screen.getByText("Puesta en marcha")).toBeInTheDocument();
      expect(screen.getByText("Agregar integrantes a tu familia")).toBeInTheDocument();
      expect(screen.getByText("2 de 3 pasos completados")).toBeInTheDocument();
      expect(mockApi.markSetupCardSeen).toHaveBeenCalledTimes(1);

      mockApi.getFamily.mockResolvedValue(completeDetail);
      await act(async () => {
        window.dispatchEvent(new Event("focus"));
        await Promise.resolve();
        await Promise.resolve();
      });

      expect(screen.getByText("Integrantes agregados")).toBeInTheDocument();
      expect(mockApi.markSetupCardSeen).toHaveBeenCalledTimes(2);

      await act(async () => {
        jest.advanceTimersByTime(30_250);
      });
      expect(screen.queryByText("Puesta en marcha")).not.toBeInTheDocument();
    } finally {
      jest.useRealTimers();
    }
  });

  it("hides the setup card when it was already seen", async () => {
    jest.useFakeTimers();
    try {
      useSession(buildSession());
      mockApi.getFamily.mockResolvedValue({
        ...completeDetail,
        puesta_en_marcha_vista: true,
      });

      render(<HomePage />);
      await act(async () => {
        await Promise.resolve();
        await Promise.resolve();
      });

      expect(screen.getByText("Familia Pérez")).toBeInTheDocument();
      expect(screen.queryByText("Puesta en marcha")).not.toBeInTheDocument();
      expect(mockApi.markSetupCardSeen).not.toHaveBeenCalled();

      await act(async () => {
        jest.advanceTimersByTime(30_250);
      });
      expect(screen.queryByText("Puesta en marcha")).not.toBeInTheDocument();
    } finally {
      jest.useRealTimers();
    }
  });

  it("has no accessibility violations on the home setup card", async () => {
    useSession(buildSession());
    mockApi.getFamily.mockResolvedValue(completeDetail);

    const { container } = render(<HomePage />);
    await screen.findByText("Familia Pérez");

    const accessibility = await axe(container);
    expect(accessibility.violations).toHaveLength(0);
  });
});

describe("web account settings", () => {
  it("deletes the account from settings after confirmation", async () => {
    useSession(buildSession());
    mockApi.deleteAccount.mockResolvedValue(undefined);

    render(<SettingsPage />);

    expect(screen.queryByText("Cerrar sesión")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Eliminar cuenta" }));
    expect(
      screen.getByText(
        "¿Quieres eliminar tu cuenta? Perderás el acceso de inmediato y no podrás deshacerlo.",
      ),
    ).toBeInTheDocument();
    expect(mockSession.clearSession).not.toHaveBeenCalled();

    const buttons = screen.getAllByRole("button", { name: "Eliminar cuenta" });
    fireEvent.click(buttons[buttons.length - 1]);

    await waitFor(() => expect(mockApi.deleteAccount).toHaveBeenCalledTimes(1));
    expect(mockSession.clearSession).toHaveBeenCalledTimes(1);
    expect(mockRouter.replace).toHaveBeenCalledWith("/auth/login");
  });

  it("keeps the session and shows an error when deleting fails", async () => {
    useSession(buildSession());
    mockApi.deleteAccount.mockRejectedValue(new ApiError("boom", 500));

    render(<SettingsPage />);

    fireEvent.click(screen.getByRole("button", { name: "Eliminar cuenta" }));
    const buttons = screen.getAllByRole("button", { name: "Eliminar cuenta" });
    fireEvent.click(buttons[buttons.length - 1]);

    expect(
      await screen.findByText("No pudimos eliminar tu cuenta. Inténtalo de nuevo."),
    ).toBeInTheDocument();
    expect(mockSession.clearSession).not.toHaveBeenCalled();
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });

  it("offers logout from the profile with confirmation", async () => {
    useSession(buildSession());

    render(<ProfilePage />);

    fireEvent.click(screen.getByRole("button", { name: "Cerrar sesión" }));
    expect(screen.getByText("¿Quieres cerrar sesión en este dispositivo?")).toBeInTheDocument();
    expect(mockSession.clearSession).not.toHaveBeenCalled();

    const buttons = screen.getAllByRole("button", { name: "Cerrar sesión" });
    fireEvent.click(buttons[buttons.length - 1]);

    await waitFor(() => expect(mockSession.clearSession).toHaveBeenCalledTimes(1));
    expect(mockRouter.replace).toHaveBeenCalledWith("/auth/login");
  });
});
