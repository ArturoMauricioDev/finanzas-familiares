export type FamilyRealtimeScope = "family" | "invitations";

export type FamilyRealtimeMessage =
  | { type: "ready"; protocol: number; family_id: string }
  | { type: "pong" }
  | { type: "family.changed"; family_id: string }
  | { type: "invitations.changed"; family_id: string }
  | { type: string; [key: string]: unknown };

export function getFamilyRealtimeUrl(apiBaseUrl: string): string {
  const normalized = apiBaseUrl.trim().replace(/\/$/, "");
  if (!normalized) {
    throw new Error("Missing API base URL");
  }
  return `${normalized.replace(/^http/i, "ws")}/api/v1/ws/family`;
}

export function parseFamilyRealtimeMessage(raw: unknown): FamilyRealtimeMessage | null {
  let parsed: unknown = raw;
  if (typeof raw === "string") {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!parsed || typeof parsed !== "object") return null;
  const type = (parsed as { type?: unknown }).type;
  if (typeof type !== "string" || !type) return null;
  return parsed as FamilyRealtimeMessage;
}
