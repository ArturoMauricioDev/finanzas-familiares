import { API_URL } from "./env";
import { ApiError, ConfigurationError, resolveError } from "./errors";
import {
  applyTokenResponse,
  clearSession,
  getAccessToken,
  getSession,
  type SessionState,
} from "./session";
import type {
  Category,
  FamilyCreateResponse,
  FamilyDetail,
  FamilyLifecycleResponse,
  FamilyRole,
  Invitation,
  JoinInvitationResponse,
  MonthStatus,
  Movement,
  MovementInput,
  MovementListResponse,
  MovementSummaryResponse,
  MovementType,
  NotificationItem,
  NotificationListResponse,
  Product,
  PushToken,
  TokenResponse,
  UserResponse,
} from "./types";

export function getApiBaseUrl(): string {
  const configured = API_URL?.trim();
  if (!configured) {
    throw new ConfigurationError("errors.details.missingMobileApiUrl");
  }
  return configured.replace(/\/$/, "");
}

function toQuery(params: Record<string, string | number | boolean | undefined | null>): string {
  const pairs: string[] = [];
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "" || value === false) continue;
    pairs.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
  }
  return pairs.length ? `?${pairs.join("&")}` : "";
}

export type UnauthorizedHandler = () => void;

let unauthorizedHandler: UnauthorizedHandler | null = null;

export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = handler;
}

export function clearUnauthorizedHandler(handler: UnauthorizedHandler): void {
  if (unauthorizedHandler === handler) {
    unauthorizedHandler = null;
  }
}

function notifyUnauthorized(): void {
  unauthorizedHandler?.();
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  authenticated = true,
  allowRefresh = true,
): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set("Content-Type", "application/json");

  if (authenticated) {
    const token = await getAccessToken();
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }
  }

  const baseUrl = getApiBaseUrl();

  let response: Response;
  try {
    response = await fetch(`${baseUrl}/api/v1${path}`, {
      ...options,
      headers,
    });
  } catch {
    const descriptor = resolveError(0);
    throw new ApiError(0, descriptor.key, descriptor.fallback);
  }

  const text = await response.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!response.ok) {
    if (response.status === 401 && authenticated && allowRefresh) {
      const refreshed = await refreshSession();
      if (refreshed) {
        return request<T>(path, options, authenticated, false);
      }
    }

    if (response.status === 401 && authenticated) {
      await clearSession();
      notifyUnauthorized();
    }

    const detail =
      typeof data === "object" && data !== null && "detail" in data
        ? (data as { detail: unknown }).detail
        : undefined;
    const code =
      typeof detail === "object" && detail !== null && "code" in detail
        ? String((detail as { code: unknown }).code)
        : undefined;
    const descriptor = resolveError(response.status, detail);
    throw new ApiError(response.status, descriptor.key, descriptor.fallback, code);
  }

  return data as T;
}

let refreshPromise: Promise<SessionState | null> | null = null;

export function refreshSession(): Promise<SessionState | null> {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const session = await getSession();
        if (!session?.refresh_token) {
          await clearSession();
          return null;
        }

        const data = await request<TokenResponse>(
          "/auth/refresh",
          { method: "POST", body: JSON.stringify({ refresh_token: session.refresh_token }) },
          false,
          false,
        );
        return applyTokenResponse(data);
      } catch {
        await clearSession();
        return null;
      }
    })().finally(() => {
      refreshPromise = null;
    });
  }

  return refreshPromise;
}

export const api = {
  signInWithGoogle(idToken: string): Promise<TokenResponse> {
    return request<TokenResponse>(
      "/auth/google",
      { method: "POST", body: JSON.stringify({ id_token: idToken }) },
      false,
    );
  },

  updateProfile(payload: {
    nombre_visualizacion: string;
    foto_avatar: string;
  }): Promise<UserResponse> {
    return request<UserResponse>("/users/me/profile", {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },

  deleteAccount(): Promise<void> {
    return request<void>("/users/me", { method: "DELETE" });
  },

  createFamily(payload: {
    nombre: string;
    moneda_local: string;
    rol_familiar?: string;
  }): Promise<FamilyCreateResponse> {
    return request<FamilyCreateResponse>("/families", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  getFamily(): Promise<FamilyDetail> {
    return request<FamilyDetail>("/families/me");
  },

  markSetupCardSeen(): Promise<void> {
    return request<void>("/families/me/puesta-en-marcha/seen", {
      method: "POST",
    });
  },

  createInvitation(payload: { rolFamiliar: FamilyRole }): Promise<Invitation> {
    return request<Invitation>("/families/me/invitations", {
      method: "POST",
      body: JSON.stringify({
        rol_familiar: payload.rolFamiliar,
      }),
    });
  },

  listInvitations(): Promise<Invitation[]> {
    return request<Invitation[]>("/families/me/invitations");
  },

  cancelInvitation(invitationId: string): Promise<void> {
    return request<void>(`/families/me/invitations/${encodeURIComponent(invitationId)}`, {
      method: "DELETE",
    });
  },

  getInvitation(invitationId: string): Promise<Invitation> {
    return request<Invitation>(`/families/me/invitations/${encodeURIComponent(invitationId)}`);
  },

  joinFamilyByCode(payload: { codigo: string }): Promise<JoinInvitationResponse> {
    return request<JoinInvitationResponse>("/invitations/join", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  joinInvitation(payload: { token: string }): Promise<JoinInvitationResponse> {
    return api.joinFamilyByCode({ codigo: payload.token });
  },

  leaveFamily(): Promise<FamilyLifecycleResponse> {
    return request<FamilyLifecycleResponse>("/families/me/leave", {
      method: "POST",
    });
  },

  deleteFamily(): Promise<FamilyLifecycleResponse> {
    return request<FamilyLifecycleResponse>("/families/me", {
      method: "DELETE",
    });
  },

  promoteMember(userId: string): Promise<{ success: boolean }> {
    return request<{ success: boolean }>(`/families/me/members/${userId}/promote`, {
      method: "POST",
    });
  },

  revokeAdmin(userId: string): Promise<{ success: boolean }> {
    return request<{ success: boolean }>(
      `/families/me/members/${userId}/revoke-admin`,
      {
        method: "POST",
      },
    );
  },

  removeMember(userId: string): Promise<{ success: boolean }> {
    return request<{ success: boolean }>(`/families/me/members/${userId}`, {
      method: "DELETE",
    });
  },

  listCategories(params?: {
    tipo?: MovementType;
    includeArchived?: boolean;
  }): Promise<{ items: Category[] }> {
    const qs = toQuery({
      tipo: params?.tipo,
      include_archived: params?.includeArchived ? "true" : undefined,
    });
    return request<{ items: Category[] }>(`/categories${qs}`);
  },

  createProduct(categoryId: string, nombre: string): Promise<Product> {
    return request<Product>(`/categories/${encodeURIComponent(categoryId)}/products`, {
      method: "POST",
      body: JSON.stringify({ nombre }),
    });
  },

  createCategory(payload: {
    tipo: MovementType;
    nombre: string;
    icono: string;
    color_rol: string;
  }): Promise<Category> {
    return request<Category>("/categories", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  updateCategory(
    categoryId: string,
    payload: { nombre?: string; icono?: string; color_rol?: string },
  ): Promise<Category> {
    return request<Category>(`/categories/${encodeURIComponent(categoryId)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  archiveCategory(categoryId: string): Promise<Category> {
    return request<Category>(`/categories/${encodeURIComponent(categoryId)}/archive`, {
      method: "POST",
    });
  },

  listProducts(categoryId: string, q?: string): Promise<{ items: Product[] }> {
    const qs = toQuery({ q });
    return request<{ items: Product[] }>(
      `/categories/${encodeURIComponent(categoryId)}/products${qs}`,
    );
  },

  createMovement(payload: MovementInput): Promise<Movement> {
    return request<Movement>("/movements", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  updateMovement(movementId: string, payload: Partial<MovementInput>): Promise<Movement> {
    return request<Movement>(`/movements/${encodeURIComponent(movementId)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  deleteMovement(movementId: string): Promise<void> {
    return request<void>(`/movements/${encodeURIComponent(movementId)}`, {
      method: "DELETE",
    });
  },

  restoreMovement(movementId: string): Promise<Movement> {
    return request<Movement>(`/movements/${encodeURIComponent(movementId)}/restore`, {
      method: "POST",
    });
  },

  getMovement(movementId: string): Promise<Movement> {
    return request<Movement>(`/movements/${encodeURIComponent(movementId)}`);
  },

  listMonths(count = 2): Promise<{ items: MonthStatus[] }> {
    return request<{ items: MonthStatus[] }>(`/months${toQuery({ count })}`);
  },

  closeMonth(period: string): Promise<MonthStatus> {
    return request<MonthStatus>(`/months/${encodeURIComponent(period)}/close`, {
      method: "POST",
    });
  },

  listNotifications(): Promise<NotificationListResponse> {
    return request<NotificationListResponse>("/notifications");
  },

  markNotificationRead(notificationId: string): Promise<NotificationItem> {
    return request<NotificationItem>(
      `/notifications/${encodeURIComponent(notificationId)}/read`,
      { method: "POST" },
    );
  },

  markAllNotificationsRead(): Promise<NotificationListResponse> {
    return request<NotificationListResponse>("/notifications/read-all", { method: "POST" });
  },

  registerPushToken(payload: {
    token: string;
    platform: "web" | "ios" | "android";
  }): Promise<PushToken> {
    return request<PushToken>("/notifications/push-tokens", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  deletePushToken(token: string): Promise<void> {
    return request<void>(`/notifications/push-tokens/${encodeURIComponent(token)}`, {
      method: "DELETE",
    });
  },

  listMovements(params?: {
    period?: string;
    categoryId?: string;
    productId?: string;
    authorUserId?: string;
    q?: string;
    limit?: number;
    offset?: number;
  }): Promise<MovementListResponse> {
    const qs = toQuery({
      period: params?.period,
      category_id: params?.categoryId,
      product_id: params?.productId,
      author_user_id: params?.authorUserId,
      q: params?.q,
      limit: params?.limit,
      offset: params?.offset,
    });
    return request<MovementListResponse>(`/movements${qs}`);
  },

  getMovementSummary(period?: string): Promise<MovementSummaryResponse> {
    const qs = toQuery({ period });
    return request<MovementSummaryResponse>(`/movements/summary${qs}`);
  },
};

export { ApiError, ConfigurationError };

export const signInWithGoogle = api.signInWithGoogle;
