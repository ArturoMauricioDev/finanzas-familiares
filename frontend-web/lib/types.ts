export interface UserAuthInfo {
  id: string;
  email: string;
  nombre_visualizacion: string | null;
  foto_avatar: string | null;
  family_id: string | null;
  role: string | null;
}

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  user: UserAuthInfo;
  needs_profile_setup: boolean;
  needs_family_setup: boolean;
}

export interface SessionResponse {
  user: UserAuthInfo;
  needs_profile_setup: boolean;
  needs_family_setup: boolean;
}

export interface UserResponse {
  id: string;
  nombre_visualizacion: string | null;
  foto_avatar: string | null;
  family_id: string | null;
  role: string | null;
}

export interface Family {
  id: string;
  nombre: string;
  moneda_local: string;
  creado_por: string;
  fecha_creacion: string;
  estado?: "activo" | "eliminado";
}

export interface Member {
  user_id: string;
  nombre_visualizacion: string | null;
  foto_avatar: string | null;
  role?: string;
  rol_familiar?: string;
  rol_permiso?: string;
  parentesco: string | null;
  estado: string;
  created_at?: string;
}

export interface FamilyDetail {
  family: Family;
  members: Member[];
  member_count: number;
  puesta_en_marcha_vista: boolean;
}

export interface Tokens {
  access_token: string;
  refresh_token: string;
  token_type: string;
}

export interface FamilyCreateResponse {
  family: Family;
  membership: { role: string; rol_familiar?: string; estado: string };
  tokens: Tokens;
}

export type FamilyRole =
  | "padre"
  | "madre"
  | "hijo"
  | "hija"
  | "tio"
  | "tia"
  | "abuelo"
  | "abuela"
  | "sobrino"
  | "sobrina"
  | "otro";

export interface Invitation {
  invitation_id: string;
  codigo: string;
  rol_familiar?: FamilyRole | null;
  expira_en: string;
  usado: boolean;
  estado?: "activa" | "usada" | "expirada";
  token?: string;
}

export interface JoinInvitationResponse {
  family_id: string;
  role: string;
  rol_familiar?: FamilyRole | null;
  estado: string;
  tokens: Tokens;
}

export interface FamilyLifecycleResponse {
  success: boolean;
  family_id?: string | null;
  tokens?: Tokens;
}

// --- Finance (spec 004) ---------------------------------------------------

export type MovementType = "expense" | "income";

export interface Category {
  id: string;
  tipo: MovementType;
  nombre: string;
  icono: string;
  color_rol: string;
  orden: number;
  seed_key: string | null;
  archived_at: string | null;
  product_count: number;
}

export interface Product {
  id: string;
  category_id: string;
  nombre: string;
}

export interface CategoryBrief {
  id: string;
  nombre: string;
  icono: string;
}

export interface AuthorBrief {
  user_id: string;
  nombre_visualizacion: string | null;
}

export interface Movement {
  id: string;
  tipo: MovementType;
  monto: string;
  category: CategoryBrief;
  product: { id: string; nombre: string } | null;
  fecha: string;
  nota: string | null;
  author: AuthorBrief;
  client_id: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface MovementTotals {
  income: string;
  expense: string;
  balance: string;
}

export interface MovementDay {
  fecha: string;
  totals: MovementTotals;
  movements: Movement[];
}

export interface MovementListResponse {
  period: string;
  scope: "family" | "self";
  editable: boolean;
  days: MovementDay[];
  totals: MovementTotals;
  family_totals: MovementTotals;
  total_count: number;
  limit: number;
  offset: number;
  has_more: boolean;
}

export interface CategoryBreakdown {
  category: CategoryBrief;
  income: string;
  expense: string;
  total: string;
}

export interface MovementSummaryResponse {
  period: string;
  scope: "family" | "self";
  editable: boolean;
  totals: MovementTotals;
  family_totals: MovementTotals;
  by_category: CategoryBreakdown[];
  last_movement: Movement | null;
}

export interface MonthStatus {
  period: string;
  editable: boolean;
  closed: boolean;
  grace_ends_on: string | null;
  can_close: boolean;
}

export interface NotificationItem {
  id: string;
  type: string;
  period: string | null;
  payload: Record<string, unknown>;
  read_at: string | null;
  created_at: string;
}

export interface NotificationListResponse {
  items: NotificationItem[];
  unread_count: number;
}

export interface MovementInput {
  tipo: MovementType;
  monto: string;
  category_id: string;
  product_id?: string | null;
  fecha: string;
  nota?: string | null;
  client_id?: string;
  allow_duplicate?: boolean;
}
