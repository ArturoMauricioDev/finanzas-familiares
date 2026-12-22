import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import { AppState } from "react-native";

import { api, ApiError, refreshSession } from "../lib/api";
import * as auth from "../lib/auth";
import * as session from "../lib/session";
import { useFamilyDraft } from "../lib/store/familyDraft";
import { useAuthGuard } from "../hooks/useAuthGuard";
import { useIdTokenAuthRequest } from "expo-auth-session/providers/google";

import LoginScreen from "../app/(auth)/auth/login";
import ProfileSetupScreen from "../app/(onboarding)/profile/setup";
import FamilySelectScreen from "../app/(onboarding)/family/select";
import FamilyCreateScreen from "../app/(onboarding)/family/create";
import InviteScreen from "../app/(onboarding)/invite/index";
import FamilyMembersScreen from "../app/(app)/(tabs)/family/members";
import HomeScreen from "../app/(app)/(tabs)/index";
import ProfileScreen from "../app/(app)/(tabs)/profile";
import SettingsScreen from "../app/(app)/settings";
import { LocaleProvider } from "../components/providers/LocaleProvider";
import { setLocalePreference } from "../lib/preferences";

const mockRouter = { push: jest.fn(), replace: jest.fn() };
const mockParams: { token?: string } = {};
const mockFocusEffects: (() => void | (() => void))[] = [];

jest.mock("expo-router", () => {
  const React = jest.requireActual("react");
  return {
    useRouter: () => mockRouter,
    usePathname: () => "/test",
    useLocalSearchParams: () => mockParams,
    useFocusEffect: (effect: () => void | (() => void)) => {
      React.useEffect(() => {
        mockFocusEffects.push(effect);
        const cleanup = effect();
        return () => {
          const index = mockFocusEffects.indexOf(effect);
          if (index >= 0) mockFocusEffects.splice(index, 1);
          if (typeof cleanup === "function") cleanup();
        };
      }, [effect]);
    },
  };
});

jest.mock("expo-auth-session", () => ({
  makeRedirectUri: () => "finanzasfamiliares://auth/login",
}));

jest.mock("expo-auth-session/providers/google", () => ({
  useIdTokenAuthRequest: jest.fn(),
}));

jest.mock("expo-web-browser", () => ({
  maybeCompleteAuthSession: jest.fn(),
}));

jest.mock("../lib/auth", () => ({
  GOOGLE_WEB_CLIENT_ID: "test-web-client",
  GOOGLE_ANDROID_CLIENT_ID: "test-android-client",
  GOOGLE_IOS_CLIENT_ID: "test-ios-client",
  GOOGLE_REDIRECT_URI: "",
  signInWithGoogle: jest.fn(),
}));

jest.mock("../lib/session", () => ({
  getSession: jest.fn(),
  applyTokenResponse: jest.fn(),
  applyFamilyCreated: jest.fn(),
  applyInvitationJoined: jest.fn(),
  updateSession: jest.fn(),
  clearSession: jest.fn(),
  getPendingInviteToken: jest.fn(async () => null),
  savePendingInviteToken: jest.fn(async () => {}),
  clearPendingInviteToken: jest.fn(async () => {}),
  getPendingInviteCode: jest.fn(async () => null),
  savePendingInviteCode: jest.fn(async () => {}),
  clearPendingInviteCode: jest.fn(async () => {}),
  applyFamilyLeft: jest.fn(),
  sessionNeedsRefresh: jest.fn(() => false),
  getAccessToken: jest.fn(async () => "access"),
}));

jest.mock("../lib/api", () => {
  const actual = jest.requireActual("../lib/api");
  return {
    ...actual,
    getApiBaseUrl: jest.fn(() => "http://localhost:8000"),
    refreshSession: jest.fn(),
    api: {
      signInWithGoogle: jest.fn(),
      updateProfile: jest.fn(),
      deleteAccount: jest.fn(),
      createFamily: jest.fn(),
      getFamily: jest.fn(),
      markSetupCardSeen: jest.fn(),
      getMovementSummary: jest.fn(),
      listNotifications: jest.fn(),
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

jest.mock("../hooks/useAuthGuard", () => ({
  useAuthGuard: jest.fn(),
}));

const mockApi = api as jest.Mocked<typeof api>;
const mockAuth = auth as jest.Mocked<typeof auth>;
const mockSession = session as jest.Mocked<typeof session>;
const mockUseAuthGuard = useAuthGuard as jest.Mock;
const mockUseIdTokenAuthRequest = useIdTokenAuthRequest as jest.Mock;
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

beforeEach(async () => {
  jest.clearAllMocks();
  FakeWebSocket.instances = [];
  mockFocusEffects.length = 0;
  (globalThis as { WebSocket?: unknown }).WebSocket = FakeWebSocket;
  mockApi.listInvitations.mockResolvedValue([]);
  mockApi.markSetupCardSeen.mockResolvedValue(undefined);
  mockApi.listNotifications.mockResolvedValue({ items: [], unread_count: 0 });
  mockApi.getMovementSummary.mockResolvedValue({
    period: "2026-12",
    scope: "family",
    editable: true,
    totals: { income: "0.00", expense: "0.00", balance: "0.00" },
    family_totals: { income: "0.00", expense: "0.00", balance: "0.00" },
    by_category: [],
    last_movement: null,
  });
  delete mockParams.token;
  mockSession.getSession.mockResolvedValue(null);
  mockSession.getPendingInviteCode.mockResolvedValue(null);
  mockSession.getPendingInviteCode.mockResolvedValue(null);
  mockUseIdTokenAuthRequest.mockReturnValue([{}, null, jest.fn()]);
  await useFamilyDraft.persist.clearStorage();
  useFamilyDraft.setState({
    step: 1,
    nombre: "",
    moneda: "",
    rolFamiliar: "padre",
    hydrated: false,
  });
});

describe("mobile onboarding flows", () => {
  it("signs in with Google and redirects to profile setup", async () => {
    const nextSession = buildSession({ needs_profile_setup: true, needs_family_setup: true });
    mockUseIdTokenAuthRequest.mockReturnValue([
      {},
      { type: "success", params: { id_token: "mobile-token" } },
      jest.fn(),
    ]);
    mockAuth.signInWithGoogle.mockResolvedValue({
      access_token: "access",
      refresh_token: "refresh",
      token_type: "bearer",
      user: nextSession.user,
      needs_profile_setup: true,
      needs_family_setup: true,
    });
    mockSession.applyTokenResponse.mockResolvedValue(nextSession);

    await render(<LoginScreen />);

    await waitFor(() => expect(mockAuth.signInWithGoogle).toHaveBeenCalledWith("mobile-token"));
    expect(mockRouter.replace).toHaveBeenCalledWith("/profile/setup");
  });

  it("sends invited users to the invite flow after signing in", async () => {
    const nextSession = buildSession({ needs_family_setup: true });
    mockUseIdTokenAuthRequest.mockReturnValue([
      {},
      { type: "success", params: { id_token: "mobile-token" } },
      jest.fn(),
    ]);
    mockAuth.signInWithGoogle.mockResolvedValue({
      access_token: "access",
      refresh_token: "refresh",
      token_type: "bearer",
      user: nextSession.user,
      needs_profile_setup: false,
      needs_family_setup: true,
    });
    mockSession.applyTokenResponse.mockResolvedValue(nextSession);
    mockSession.getPendingInviteCode.mockResolvedValue("invite-token");

    await render(<LoginScreen />);

    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith("/invite"));
  });

  it("keeps the first-run order and never lands on Home before there is a family", async () => {
    const nextSession = buildSession({ needs_profile_setup: true, needs_family_setup: true });
    mockUseIdTokenAuthRequest.mockReturnValue([
      {},
      { type: "success", params: { id_token: "mobile-token" } },
      jest.fn(),
    ]);
    mockAuth.signInWithGoogle.mockResolvedValue({
      access_token: "access",
      refresh_token: "refresh",
      token_type: "bearer",
      user: nextSession.user,
      needs_profile_setup: true,
      needs_family_setup: true,
    });
    mockSession.applyTokenResponse.mockResolvedValue(nextSession);

    await render(<LoginScreen />);

    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith("/profile/setup"));
    expect(mockRouter.replace).not.toHaveBeenCalledWith("/");
    expect(mockRouter.replace).not.toHaveBeenCalledWith("/family/select");
  });

  it("preserves the pending invitation code through login and skips family selection", async () => {
    const nextSession = buildSession({ needs_family_setup: true });
    mockUseIdTokenAuthRequest.mockReturnValue([
      {},
      { type: "success", params: { id_token: "mobile-token" } },
      jest.fn(),
    ]);
    mockAuth.signInWithGoogle.mockResolvedValue({
      access_token: "access",
      refresh_token: "refresh",
      token_type: "bearer",
      user: nextSession.user,
      needs_profile_setup: false,
      needs_family_setup: true,
    });
    mockSession.applyTokenResponse.mockResolvedValue(nextSession);
    mockSession.getPendingInviteCode.mockResolvedValue("invite-code");

    await render(<LoginScreen />);

    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith("/invite"));
    expect(mockSession.getPendingInviteCode).toHaveBeenCalled();
    expect(mockRouter.replace).not.toHaveBeenCalledWith("/family/select");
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

    await render(<ProfileSetupScreen />);
    await fireEvent.changeText(screen.getByPlaceholderText("ana"), "Ana");
    await fireEvent.press(screen.getByText("Guardar y continuar"));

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
    mockSession.getPendingInviteCode.mockResolvedValue("invite-token");
    mockApi.updateProfile.mockResolvedValue({
      id: "user-1",
      nombre_visualizacion: "Ana",
      foto_avatar: "https://example.com/ana.png",
      family_id: null,
      role: null,
    });

    await render(<ProfileSetupScreen />);
    await fireEvent.changeText(screen.getByPlaceholderText("ana"), "Ana");
    await fireEvent.press(screen.getByText("Guardar y continuar"));

    await waitFor(() => expect(mockApi.updateProfile).toHaveBeenCalled());
    expect(mockRouter.replace).toHaveBeenCalledWith("/invite");
  });

  it("offers create as the primary action when there is no pending code", async () => {
    useSession(buildSession({ needs_family_setup: true }));
    mockSession.getPendingInviteCode.mockResolvedValue(null);

    await render(<FamilySelectScreen />);
    await waitFor(() => expect(screen.getByText("Crear mi familia")).toBeTruthy());
    await fireEvent.press(screen.getByText("Crear mi familia"));
    await fireEvent.press(screen.getByRole("button", { name: "Tengo un código" }));

    expect(mockRouter.push).toHaveBeenCalledWith("/family/create");
    expect(mockRouter.push).toHaveBeenCalledWith("/invite");
    expect(screen.queryByText(/próxima entrega/)).toBeNull();
  });

  it("offers join as the primary action when an invitation code is pending", async () => {
    useSession(buildSession({ needs_family_setup: true }));
    mockSession.getPendingInviteCode.mockResolvedValue("ABCD1234");

    await render(<FamilySelectScreen />);
    await waitFor(() => expect(screen.getByText("Tu código está listo")).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: "Unirme con mi código" }));

    expect(mockRouter.push).toHaveBeenCalledWith("/invite");
  });

  it("creates a family stepping through the wizard and stores the refreshed tokens", async () => {
    useSession(buildSession({ needs_family_setup: true }));
    mockApi.createFamily.mockResolvedValue({
      family,
      membership: { role: "admin", estado: "activo" },
      tokens: { access_token: "new-access", refresh_token: "new-refresh", token_type: "bearer" },
    });

    await render(<FamilyCreateScreen />);

    expect(
      await screen.findByText(
        "Crea tu familia, invita a sus integrantes y mantén todo organizado en un solo lugar.",
      ),
    ).toBeTruthy();
    expect(screen.queryByText(/La moneda se elige ahora/)).toBeNull();

    const name = await screen.findByPlaceholderText("Ej. Familia Pérez");
    await fireEvent.changeText(name, "Familia Pérez");
    await fireEvent.press(screen.getByRole("button", { name: "Continuar" }));

    expect(
      await screen.findByText(
        "La moneda se elige ahora y se aplica a todos los registros de la familia. No se puede cambiar después.",
      ),
    ).toBeTruthy();
    await waitFor(() => expect(screen.getByText("Moneda local (ISO 4217)")).toBeTruthy());
    await waitFor(() => expect(useFamilyDraft.getState().moneda).not.toBe(""));
    await fireEvent.press(screen.getByRole("button", { name: "Continuar" }));

    await waitFor(() => expect(screen.getByText("Revisa antes de crear")).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: "Crear familia" }));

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

  it("keeps the wizard values when going back", async () => {
    useSession(buildSession({ needs_family_setup: true }));

    await render(<FamilyCreateScreen />);

    const name = await screen.findByPlaceholderText("Ej. Familia Pérez");
    await fireEvent.changeText(name, "Familia Pérez");
    await fireEvent.press(screen.getByRole("button", { name: "Continuar" }));
    await waitFor(() => expect(screen.getByText("Moneda local (ISO 4217)")).toBeTruthy());
    await waitFor(() => expect(useFamilyDraft.getState().moneda).not.toBe(""));
    await fireEvent.press(screen.getByRole("button", { name: "Continuar" }));
    await waitFor(() => expect(screen.getByText("Revisa antes de crear")).toBeTruthy());

    await fireEvent.press(screen.getByRole("button", { name: "Atrás" }));
    await waitFor(() => expect(screen.getByText("Moneda local (ISO 4217)")).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: "Atrás" }));
    await waitFor(() =>
      expect(screen.getByPlaceholderText("Ej. Familia Pérez").props.value).toBe("Familia Pérez"),
    );
  });

  it("joins a family with an invitation code", async () => {
    mockSession.getPendingInviteCode.mockResolvedValue("ABCD1234");
    useSession(buildSession({ needs_family_setup: true }));
    mockApi.joinFamilyByCode.mockResolvedValue({
      family_id: "family-1",
      role: "member",
      estado: "activo",
      tokens: { access_token: "join-access", refresh_token: "join-refresh", token_type: "bearer" },
    });

    await render(<InviteScreen />);
    expect(screen.getByPlaceholderText("Ej. ABCD-1234").props.value).toBe("ABCD1234");
    await fireEvent.changeText(screen.getByPlaceholderText("Ej. ABCD-1234"), "abcd-1234");
    expect(mockSession.savePendingInviteCode).toHaveBeenCalledWith("ABCD1234");
    await fireEvent.press(screen.getByText("Unirme a la familia"));

    await waitFor(() =>
      expect(mockApi.joinFamilyByCode).toHaveBeenCalledWith({
        codigo: "ABCD1234",
      }),
    );
    expect(mockSession.applyInvitationJoined).toHaveBeenCalled();
    expect(mockSession.clearPendingInviteCode).toHaveBeenCalled();
    expect(mockRouter.replace).toHaveBeenCalledWith("/");
  });

  it("prefills a saved invitation code", async () => {
    useSession(buildSession({ needs_family_setup: true }));
    mockSession.getPendingInviteCode.mockResolvedValue("SAVED123");

    await render(<InviteScreen />);

    await waitFor(() =>
      expect(screen.getByPlaceholderText("Ej. ABCD-1234").props.value).toBe("SAVED123"),
    );
  });

  it("shows an inline translated error for an expired invitation code", async () => {
    mockSession.getPendingInviteCode.mockResolvedValue("ABCD1234");
    useSession(buildSession({ needs_family_setup: true }));
    mockApi.joinFamilyByCode.mockRejectedValue(
      new ApiError(400, "errors.details.invitationCodeExpired"),
    );

    await render(<InviteScreen />);
    await fireEvent.press(screen.getByText("Unirme a la familia"));

    await waitFor(() =>
      expect(screen.getByText("Este código de invitación ha caducado.")).toBeTruthy(),
    );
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
    await render(<FamilyMembersScreen />);

    await screen.findByText("Familia Pérez");
    await fireEvent.press(screen.getByRole("button", { name: "Invitar" }));
    await fireEvent.press(screen.getByRole("button", { name: "Rol de la persona que invitas: Hijo" }));
    const hijoSelf = screen.getByRole("button", { name: "Hijo" });
    expect(hijoSelf.props.accessibilityState).toMatchObject({ selected: true });
    await fireEvent.press(screen.getByRole("button", { name: "Madre" }));
    await fireEvent.press(screen.getByText("Generar invitación"));
    await waitFor(() =>
      expect(mockApi.createInvitation).toHaveBeenCalledWith({
        rolFamiliar: "madre",
      }),
    );
    expect(screen.getByText("ABCD-1234")).toBeTruthy();
    expect(await screen.findByText("Invitación para: Madre")).toBeTruthy();
    expect(
      screen.getByText("Invitación generada. Comparte el código con tu familia.").props
        .accessibilityLiveRegion,
    ).toBe("polite");
    expect(screen.queryByText(/invite\?token=/)).toBeNull();

    await fireEvent.press(screen.getAllByRole("button", { name: "Promover" })[0]);
    await waitFor(() => expect(mockApi.promoteMember).toHaveBeenCalledWith("user-2"));
    expect(await screen.findByText("Miembro promovido a administrador.")).toBeTruthy();

    expect(screen.getAllByRole("button", { name: "Expulsar" })).toHaveLength(1);
    await fireEvent.press(screen.getByRole("button", { name: "Expulsar" }));
    expect(screen.getByText("¿Dar de baja a Marta del grupo?")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Dar de baja" }));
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

    await render(<FamilyMembersScreen />);

    await screen.findByText("Familia Pérez");
    expect(screen.queryByRole("button", { name: "Expulsar" })).toBeNull();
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

    await render(<FamilyMembersScreen />);
    await screen.findByText("Familia Pérez");

    expect(
      screen.getByRole("button", { name: "Promover" }).props.accessibilityState,
    ).toMatchObject({ disabled: true });
    expect(screen.queryByRole("button", { name: "Revocar administración" })).toBeNull();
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

    await render(<FamilyMembersScreen />);
    await screen.findByText("Familia Pérez");
    await fireEvent.press(screen.getByRole("button", { name: "Revocar administración" }));
    expect(
      screen.getByText("¿Revocar la administración de Luis? Seguirá formando parte de la familia."),
    ).toBeTruthy();
    const confirmButtons = screen.getAllByRole("button", { name: "Revocar administración" });
    await fireEvent.press(confirmButtons[confirmButtons.length - 1]);
    await waitFor(() => expect(mockApi.revokeAdmin).toHaveBeenCalledWith("user-2"));
    expect(await screen.findByText("Administración revocada.")).toBeTruthy();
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

    await render(<FamilyMembersScreen />);
    await screen.findByText("Familia Pérez");
    expect(screen.queryByRole("button", { name: "Revocar administración" })).toBeNull();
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

    await render(<FamilyMembersScreen />);

    await screen.findByText("Familia Pérez");
    await fireEvent.press(screen.getByRole("button", { name: "Editar mi perfil" }));
    expect(mockRouter.push).toHaveBeenCalledWith("/profile/edit");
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

    await render(<FamilyMembersScreen />);

    await waitFor(() => expect(mockApi.listInvitations).toHaveBeenCalled());
    expect(screen.queryByText("Invitaciones")).toBeNull();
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

    await render(<FamilyMembersScreen />);

    expect(await screen.findByText("Invitaciones")).toBeTruthy();
    expect(screen.getByText("ABCD-1234")).toBeTruthy();
    expect(screen.getByText("Invitación para: Abuela")).toBeTruthy();
  });

  it("removes an accepted invitation through the 30 s fallback", async () => {
    const previousAppState = (AppState as { currentState: string | null | undefined }).currentState ?? null;
    (AppState as { currentState: string | null }).currentState = "active";
    const refreshCallbacks: (() => void)[] = [];
    const setIntervalSpy = jest.spyOn(global, "setInterval").mockImplementation(((
      handler: Parameters<typeof setInterval>[0],
    ) => {
      if (typeof handler === "function") refreshCallbacks.push(() => handler());
      return 1 as unknown as ReturnType<typeof setInterval>;
    }) as typeof setInterval);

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

      await render(<FamilyMembersScreen />);
      expect(await screen.findByText("ABCD-1234")).toBeTruthy();
      expect(setIntervalSpy).toHaveBeenCalledWith(expect.any(Function), 30000);
      expect(setIntervalSpy.mock.calls.some(([, delay]) => delay === 5000)).toBe(false);
      expect(screen.queryByText("Luis")).toBeNull();
      expect(refreshCallbacks.length).toBeGreaterThanOrEqual(2);

      await act(async () => {
        for (const refresh of refreshCallbacks) refresh();
        await new Promise((resolve) => setTimeout(resolve, 250));
      });

      expect(screen.queryByText("ABCD-1234")).toBeNull();
      expect(await screen.findByText("Luis")).toBeTruthy();
    } finally {
      (AppState as { currentState: string | null }).currentState = previousAppState;
      setIntervalSpy.mockRestore();
    }
  });

  it("removes the invitation card when the realtime channel signals invitations.changed", async () => {
    const previousAppState =
      (AppState as { currentState: string | null | undefined }).currentState ?? null;
    (AppState as { currentState: string | null }).currentState = "active";

    try {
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
          rol_familiar: "hijo",
          usado: false,
          expira_en: "2027-12-03T00:00:00Z",
        },
      ]);

      await render(<FamilyMembersScreen />);
      expect(await screen.findByText("ABCD-1234")).toBeTruthy();

      await waitFor(() => expect(FakeWebSocket.instances).toHaveLength(1));
      const socket = FakeWebSocket.instances[0];
      expect(socket.url).toBe("ws://localhost:8000/api/v1/ws/family");

      await act(async () => {
        socket.open();
        socket.receive({ type: "ready", protocol: 1, family_id: "family-1" });
        await new Promise((resolve) => setTimeout(resolve, 250));
      });
      expect(screen.getByText("ABCD-1234")).toBeTruthy();

      const callsBefore = mockApi.listInvitations.mock.calls.length;
      mockApi.listInvitations.mockResolvedValue([]);

      await act(async () => {
        socket.receive({ type: "invitations.changed", family_id: "family-1" });
      });

      await waitFor(() => expect(screen.queryByText("ABCD-1234")).toBeNull());
      expect(mockApi.listInvitations.mock.calls.length).toBeGreaterThan(callsBefore);
    } finally {
      (AppState as { currentState: string | null }).currentState = previousAppState;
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

    await render(<FamilyMembersScreen />);

    expect(await screen.findByText("No pudimos cargar las invitaciones.")).toBeTruthy();
    mockApi.listInvitations.mockResolvedValueOnce([]);
    await fireEvent.press(screen.getByText("Reintentar"));
    await waitFor(() => expect(mockApi.listInvitations).toHaveBeenCalledTimes(2));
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

    await render(<FamilyMembersScreen />);
    await screen.findByText("Familia Pérez");
    await fireEvent.press(screen.getByRole("button", { name: "Invitar" }));

    expect(screen.queryByLabelText("Vínculo familiar: Selecciona un vínculo")).toBeNull();
    await fireEvent.press(
      screen.getByRole("button", { name: "Rol de la persona que invitas: Hijo" }),
    );
    expect(screen.getByRole("button", { name: "Padre" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Otro" })).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Otro" }));

    await fireEvent.press(screen.getByText("Generar invitación"));
    await waitFor(() => expect(mockApi.createInvitation).not.toHaveBeenCalled());
    expect(screen.getByText("Elige el vínculo familiar para continuar.")).toBeTruthy();

    await fireEvent.press(
      screen.getByRole("button", { name: "Vínculo familiar: Selecciona un vínculo" }),
    );
    await fireEvent.press(screen.getByRole("button", { name: "Abuela" }));
    await fireEvent.press(screen.getByText("Generar invitación"));
    await waitFor(() =>
      expect(mockApi.createInvitation).toHaveBeenCalledWith({
        rolFamiliar: "abuela",
      }),
    );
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

    await render(<FamilyMembersScreen />);
    await screen.findByText("Familia Pérez");
    await fireEvent.press(screen.getByRole("button", { name: "Invitar" }));
    await fireEvent.press(
      screen.getByRole("button", { name: "Rol de la persona que invitas: Hijo" }),
    );
    await fireEvent.press(screen.getByRole("button", { name: "Otro" }));
    await fireEvent.press(
      screen.getByRole("button", { name: "Vínculo familiar: Selecciona un vínculo" }),
    );
    await fireEvent.press(screen.getByRole("button", { name: "Otro" }));
    await fireEvent.press(screen.getByText("Generar invitación"));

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

    await render(<FamilyMembersScreen />);
    await screen.findByText("Familia Pérez");

    expect(screen.queryByRole("button", { name: "Invitar" })).toBeNull();
    expect(screen.queryByText("Invitaciones")).toBeNull();
    expect(screen.queryByText("Generar invitación")).toBeNull();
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

    await render(<FamilyMembersScreen />);
    await screen.findByText("Familia Pérez");

    expect(
      screen.getByRole("button", { name: "Invitar" }).props.accessibilityState,
    ).toMatchObject({ disabled: true });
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

    await render(<FamilyMembersScreen />);
    await screen.findByText("Familia Pérez");

    expect(await screen.findByText("Miembro")).toBeTruthy();
    expect(screen.queryByText("hija")).toBeNull();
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

    await render(<FamilyMembersScreen />);
    await screen.findByText("Familia Pérez");

    await fireEvent.press(screen.getByRole("button", { name: "Eliminar familia" }));
    const buttons = screen.getAllByRole("button", { name: "Eliminar familia" });
    await fireEvent.press(buttons[buttons.length - 1]);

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

    await render(<FamilyMembersScreen />);
    await screen.findByText("Familia Pérez");

    await fireEvent.press(screen.getByRole("button", { name: "Abandonar familia" }));
    const buttons = screen.getAllByRole("button", { name: "Abandonar familia" });
    await fireEvent.press(buttons[buttons.length - 1]);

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

    await render(<FamilyMembersScreen />);

    await waitFor(() => expect(mockRefreshSession).toHaveBeenCalled());
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith("/family/select"));
  });

  it("offers logout from the profile with confirmation", async () => {
    useSession(
      buildSession({
        user: { ...buildSession().user, family_id: "family-1", role: "admin" },
      }),
    );

    await render(<ProfileScreen />);

    await fireEvent.press(screen.getByText("Cerrar sesión"));
    expect(screen.getByText("¿Quieres cerrar sesión en este dispositivo?")).toBeTruthy();
    expect(mockSession.clearSession).not.toHaveBeenCalled();

    const confirmButtons = screen.getAllByRole("button", { name: "Cerrar sesión" });
    await fireEvent.press(confirmButtons[confirmButtons.length - 1]);

    await waitFor(() => expect(mockSession.clearSession).toHaveBeenCalledTimes(1));
    expect(mockRouter.replace).toHaveBeenCalledWith("/auth/login");
  });
});

describe("mobile account settings", () => {
  it("deletes the account from settings after confirmation", async () => {
    useSession(buildSession({ user: { ...buildSession().user, family_id: "family-1", role: "admin" } }));
    mockApi.deleteAccount.mockResolvedValue(undefined);

    await render(<SettingsScreen />);

    expect(screen.queryByText("Cerrar sesión")).toBeNull();

    await fireEvent.press(screen.getByText("Eliminar cuenta"));
    expect(
      screen.getByText(
        "¿Quieres eliminar tu cuenta? Perderás el acceso de inmediato y no podrás deshacerlo.",
      ),
    ).toBeTruthy();
    expect(mockSession.clearSession).not.toHaveBeenCalled();

    const confirmButtons = screen.getAllByRole("button", { name: "Eliminar cuenta" });
    await fireEvent.press(confirmButtons[confirmButtons.length - 1]);

    await waitFor(() => expect(mockApi.deleteAccount).toHaveBeenCalledTimes(1));
    expect(mockSession.clearSession).toHaveBeenCalledTimes(1);
    expect(mockRouter.replace).toHaveBeenCalledWith("/auth/login");
  });

  it("keeps the session and shows an error when deleting fails", async () => {
    useSession(buildSession({ user: { ...buildSession().user, family_id: "family-1", role: "admin" } }));
    mockApi.deleteAccount.mockRejectedValue(new ApiError("boom", 500));

    await render(<SettingsScreen />);

    await fireEvent.press(screen.getByText("Eliminar cuenta"));
    const confirmButtons = screen.getAllByRole("button", { name: "Eliminar cuenta" });
    await fireEvent.press(confirmButtons[confirmButtons.length - 1]);

    await waitFor(() =>
      expect(screen.getByText("No pudimos eliminar tu cuenta. Inténtalo de nuevo.")).toBeTruthy(),
    );
    expect(mockSession.clearSession).not.toHaveBeenCalled();
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });

  it("deletes the pending invitation code after a confirmation that names its role", async () => {
    useSession(buildSession({ user: { ...buildSession().user, role: "admin" } }));
    mockApi.getFamily.mockResolvedValue({
      family,
      members: [
        {
          user_id: "user-1",
          nombre_visualizacion: "Ana",
          foto_avatar: null,
          role: "admin",
          rol_familiar: "madre",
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

    await render(<FamilyMembersScreen />);

    expect(await screen.findByText("Invitación para: Abuela")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Eliminar código" }));
    expect(
      screen.getByText("¿Eliminar el código para Abuela? Dejará de funcionar."),
    ).toBeTruthy();
    const confirmButtons = screen.getAllByRole("button", { name: "Eliminar código" });
    await fireEvent.press(confirmButtons[confirmButtons.length - 1]);

    await waitFor(() =>
      expect(mockApi.cancelInvitation).toHaveBeenCalledWith("invitation-1"),
    );
    expect(await screen.findByText("Código eliminado.")).toBeTruthy();
    await waitFor(() => expect(screen.queryByText("ABCD-1234")).toBeNull());
  });

  it("renders a member with a long name on a single line with its actions", async () => {
    const longName = "Alejandra María de los Ángeles Fernández de Córdoba";
    useSession(buildSession({ user: { ...buildSession().user, role: "admin" } }));
    mockApi.getFamily.mockResolvedValue({
      family,
      members: [
        {
          user_id: "user-1",
          nombre_visualizacion: longName,
          foto_avatar: null,
          role: "admin",
          rol_familiar: "madre",
          parentesco: null,
          estado: "activo",
        },
      ],
      member_count: 1,
      puesta_en_marcha_vista: false,
    });
    mockApi.listInvitations.mockResolvedValue([]);

    await render(<FamilyMembersScreen />);

    const name = await screen.findByText(longName);
    expect(name.props.numberOfLines).toBe(1);
    expect(screen.getByRole("button", { name: "Editar mi perfil" })).toBeTruthy();
  });
});

describe("mobile home setup card", () => {
  const completeDetail = {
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
  };

  it("does not show the removed family, profile or settings shortcuts on Home", async () => {
    useSession(buildSession());
    mockApi.getFamily.mockResolvedValue(completeDetail);

    await render(<HomeScreen />);

    expect(await screen.findByText("Familia Pérez")).toBeTruthy();
    expect(screen.getByText("Puesta en marcha")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Ver familia" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Editar perfil" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Abrir ajustes" })).toBeNull();
  });

  it("auto-hides the setup card after 30 seconds and marks it seen once", async () => {
    jest.useFakeTimers();
    try {
      useSession(buildSession());
      mockApi.getFamily.mockResolvedValue(completeDetail);

      await render(<HomeScreen />);
      await act(async () => {
        await Promise.resolve();
        await Promise.resolve();
      });

      expect(screen.getByText("Puesta en marcha")).toBeTruthy();
      expect(screen.getByText("Integrantes agregados")).toBeTruthy();
      expect(mockApi.markSetupCardSeen).toHaveBeenCalledTimes(1);

      await act(async () => {
        jest.advanceTimersByTime(29_999);
      });
      expect(screen.getByText("Puesta en marcha")).toBeTruthy();

      await act(async () => {
        jest.advanceTimersByTime(1);
      });
      await act(async () => {
        jest.advanceTimersByTime(250);
      });

      expect(screen.queryByText("Puesta en marcha")).toBeNull();
      expect(mockApi.markSetupCardSeen).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });

  it("does not show the setup card when it was already seen", async () => {
    useSession(buildSession());
    mockApi.getFamily.mockResolvedValue({
      ...completeDetail,
      puesta_en_marcha_vista: true,
    });

    await render(<HomeScreen />);

    await waitFor(() => expect(screen.getByText("Familia Pérez")).toBeTruthy());
    expect(screen.queryByText("Puesta en marcha")).toBeNull();
    expect(mockApi.markSetupCardSeen).not.toHaveBeenCalled();
  });

  it("keeps showing the setup card while a step is pending", async () => {
    jest.useFakeTimers();
    try {
      useSession(buildSession());
      mockApi.getFamily.mockResolvedValue({
        ...completeDetail,
        members: [completeDetail.members[0]],
        member_count: 1,
        puesta_en_marcha_vista: true,
      });

      await render(<HomeScreen />);
      await act(async () => {
        await Promise.resolve();
        await Promise.resolve();
      });

      expect(screen.getByText("Puesta en marcha")).toBeTruthy();
      expect(screen.getByText("Agregar integrantes a tu familia")).toBeTruthy();
      await act(async () => {
        jest.advanceTimersByTime(60_000);
      });
      expect(screen.getByText("Puesta en marcha")).toBeTruthy();
      expect(mockApi.markSetupCardSeen).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  it("reappears in the open home after the family drops to one member and allows marking again", async () => {
    jest.useFakeTimers();
    const previousAppState =
      (AppState as { currentState: string | null | undefined }).currentState ?? null;
    (AppState as { currentState: string | null }).currentState = "active";
    const appStateListeners: ((state: string) => void)[] = [];
    const appStateMock = AppState.addEventListener as unknown as jest.Mock;
    const originalAppStateImpl = appStateMock.getMockImplementation() as
      | (typeof AppState.addEventListener)
      | undefined;
    appStateMock.mockImplementation(((event: string, handler: (state: string) => void) => {
      if (event === "change") appStateListeners.push(handler);
      return { remove: jest.fn() } as ReturnType<typeof AppState.addEventListener>;
    }) as typeof AppState.addEventListener);

    try {
      useSession(buildSession());
      mockApi.getFamily.mockResolvedValue(completeDetail);

      await render(<HomeScreen />);
      await act(async () => {
        await Promise.resolve();
        await Promise.resolve();
      });

      expect(screen.getByText("Puesta en marcha")).toBeTruthy();
      expect(screen.getByText("Integrantes agregados")).toBeTruthy();
      expect(mockApi.markSetupCardSeen).toHaveBeenCalledTimes(1);

      await act(async () => {
        jest.advanceTimersByTime(30_250);
      });
      expect(screen.queryByText("Puesta en marcha")).toBeNull();

      const pendingDetail = {
        ...completeDetail,
        members: [completeDetail.members[0]],
        member_count: 1,
        puesta_en_marcha_vista: false,
      };

      mockApi.getFamily.mockResolvedValue(pendingDetail);
      await act(async () => {
        for (const listener of [...appStateListeners]) listener("active");
        await Promise.resolve();
        await Promise.resolve();
      });

      expect(screen.getByText("Puesta en marcha")).toBeTruthy();
      expect(screen.getByText("Agregar integrantes a tu familia")).toBeTruthy();
      expect(mockApi.markSetupCardSeen).toHaveBeenCalledTimes(1);

      mockApi.getFamily.mockResolvedValue(completeDetail);
      await act(async () => {
        for (const effect of [...mockFocusEffects]) effect();
        await Promise.resolve();
        await Promise.resolve();
      });

      expect(screen.getByText("Integrantes agregados")).toBeTruthy();
      expect(mockApi.markSetupCardSeen).toHaveBeenCalledTimes(2);

      await act(async () => {
        jest.advanceTimersByTime(30_250);
      });
      expect(screen.queryByText("Puesta en marcha")).toBeNull();

      const socket = FakeWebSocket.instances[0];
      expect(socket).toBeDefined();
      await act(async () => {
        socket.open();
        socket.receive({ type: "ready", protocol: 1, family_id: "family-1" });
      });

      mockApi.getFamily.mockResolvedValue(pendingDetail);
      await act(async () => {
        socket.receive({ type: "family.changed", family_id: "family-1" });
        await Promise.resolve();
        await Promise.resolve();
      });

      expect(screen.getByText("Puesta en marcha")).toBeTruthy();
      expect(screen.getByText("Agregar integrantes a tu familia")).toBeTruthy();
    } finally {
      if (originalAppStateImpl) {
        appStateMock.mockImplementation(originalAppStateImpl);
      } else {
        appStateMock.mockImplementation((() => ({
          remove: jest.fn(),
        })) as typeof AppState.addEventListener);
      }
      (AppState as { currentState: string | null }).currentState = previousAppState;
      jest.useRealTimers();
    }
  });

  it("shows the third step copy in English", async () => {
    useSession(buildSession());
    mockApi.getFamily.mockResolvedValue(completeDetail);
    await setLocalePreference("en");

    try {
      const { unmount } = await render(
        <LocaleProvider>
          <HomeScreen />
        </LocaleProvider>,
      );

      expect(await screen.findByText("Members added")).toBeTruthy();
      expect(screen.queryByText(/already .* in the family/)).toBeNull();
      unmount();

      mockApi.getFamily.mockResolvedValue({
        ...completeDetail,
        members: [completeDetail.members[0]],
        member_count: 1,
        puesta_en_marcha_vista: false,
      });
      await render(
        <LocaleProvider>
          <HomeScreen />
        </LocaleProvider>,
      );

      expect(await screen.findByText("Add members to your family")).toBeTruthy();
    } finally {
      await setLocalePreference("es");
    }
  });
});
