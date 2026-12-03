/**
 * Offline queue for *new* movements only (spec 004, US6 / contracts/offline-sync.md).
 *
 * Entries live in localStorage keyed by the signed-in user so two accounts on
 * the same browser never read each other's queue. Each entry carries a
 * `client_id` that makes the retry idempotent: the backend deduplicates on it.
 */

import type { Movement, MovementInput } from "@/lib/types";

export const QUEUE_STORAGE_KEY = "kitho.finance.queue.v1";

export type QueueStatus = "pending" | "syncing" | "orphan";

/**
 * Movement data captured on the device. `category_nombre` and `product_nombre`
 * are copies for display when the catalog changes while offline; they are not
 * sent to the API.
 */
export type QueuePayload = Omit<MovementInput, "client_id"> & {
  category_nombre?: string | null;
  product_nombre?: string | null;
};

export interface QueueEntry {
  client_id: string;
  payload: QueuePayload;
  created_at: string;
  attempts: number;
  status: QueueStatus;
  next_attempt_at: number;
  last_error?: string | null;
  orphan_reason?: string | null;
}

interface QueueState {
  version: 1;
  byUser: Record<string, QueueEntry[]>;
}

export interface QueueApi {
  createMovement(payload: MovementInput): Promise<Movement>;
}

export interface SyncResult {
  synced: string[];
  orphaned: string[];
  pending: string[];
}

const BASE_BACKOFF_MS = 5_000;
const MAX_BACKOFF_MS = 5 * 60_000;

export function backoffFor(attempts: number): number {
  return Math.min(MAX_BACKOFF_MS, BASE_BACKOFF_MS * 2 ** Math.max(0, attempts - 1));
}

export function createClientId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
    const random = (Math.random() * 16) | 0;
    const value = char === "x" ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}

function readState(storage: Storage): QueueState {
  try {
    const raw = storage.getItem(QUEUE_STORAGE_KEY);
    if (!raw) return { version: 1, byUser: {} };
    const parsed = JSON.parse(raw) as QueueState;
    if (!parsed || typeof parsed !== "object" || !parsed.byUser) {
      return { version: 1, byUser: {} };
    }
    return { version: 1, byUser: parsed.byUser };
  } catch {
    return { version: 1, byUser: {} };
  }
}

function writeState(storage: Storage, state: QueueState): void {
  storage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(state));
}

function defaultStorage(): Storage | null {
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
}

export function listEntries(
  userId: string,
  storage: Storage | null = defaultStorage(),
): QueueEntry[] {
  if (!storage) return [];
  return readState(storage).byUser[userId] ?? [];
}

export function enqueue(
  userId: string,
  payload: QueuePayload,
  storage: Storage | null = defaultStorage(),
  now: number = Date.now(),
): QueueEntry | null {
  if (!storage) return null;
  const state = readState(storage);
  const current = state.byUser[userId] ?? [];
  const entry: QueueEntry = {
    client_id: createClientId(),
    payload,
    created_at: new Date(now).toISOString(),
    attempts: 0,
    status: "pending",
    next_attempt_at: now,
    last_error: null,
    orphan_reason: null,
  };
  state.byUser[userId] = [...current, entry];
  writeState(storage, state);
  return entry;
}

export function removeEntry(
  userId: string,
  clientId: string,
  storage: Storage | null = defaultStorage(),
): void {
  if (!storage) return;
  const state = readState(storage);
  state.byUser[userId] = (state.byUser[userId] ?? []).filter(
    (entry) => entry.client_id !== clientId,
  );
  writeState(storage, state);
}

export function updateEntry(
  userId: string,
  clientId: string,
  patch: Partial<QueueEntry>,
  storage: Storage | null = defaultStorage(),
): QueueEntry | null {
  if (!storage) return null;
  const state = readState(storage);
  let updated: QueueEntry | null = null;
  state.byUser[userId] = (state.byUser[userId] ?? []).map((entry) => {
    if (entry.client_id !== clientId) return entry;
    updated = { ...entry, ...patch };
    return updated;
  });
  writeState(storage, state);
  return updated;
}

export function pendingCount(
  userId: string,
  storage: Storage | null = defaultStorage(),
): number {
  return listEntries(userId, storage).filter((entry) => entry.status === "pending").length;
}

export function orphanCount(
  userId: string,
  storage: Storage | null = defaultStorage(),
): number {
  return listEntries(userId, storage).filter((entry) => entry.status === "orphan").length;
}

function isNetworkError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    (error as { status?: unknown }).status === 0
  );
}

function isOrphanError(error: unknown): boolean {
  const key = (error as { messageKey?: string | null } | null)?.messageKey ?? null;
  return (
    key === "errors.details.categoryNotAvailable" ||
    key === "errors.details.categoryArchived" ||
    key === "errors.details.productNotAvailable" ||
    key === "errors.details.periodClosed"
  );
}

function isDuplicateError(error: unknown): boolean {
  return (
    (error as { messageKey?: string | null } | null)?.messageKey ===
    "errors.details.duplicateMovement"
  );
}

/** The API only accepts the MovementInput fields, not the display-only names. */
function toMovementInput(payload: QueuePayload): Omit<MovementInput, "client_id"> {
  return {
    tipo: payload.tipo,
    monto: payload.monto,
    category_id: payload.category_id,
    ...(payload.product_id !== undefined ? { product_id: payload.product_id } : {}),
    fecha: payload.fecha,
    nota: payload.nota ?? null,
    ...(payload.allow_duplicate !== undefined
      ? { allow_duplicate: payload.allow_duplicate }
      : {}),
  };
}

function orphanReason(error: unknown): "period_closed" | "category_unavailable" {
  return (error as { messageKey?: string | null } | null)?.messageKey ===
    "errors.details.periodClosed"
    ? "period_closed"
    : "category_unavailable";
}

/**
 * Flushes due entries. Idempotent: repeated runs reuse the stored `client_id`,
 * so an already-persisted movement resolves as a duplicate and leaves the queue.
 */
export async function syncQueue(
  userId: string,
  api: QueueApi,
  storage: Storage | null = defaultStorage(),
  now: number = Date.now(),
): Promise<SyncResult> {
  const result: SyncResult = { synced: [], orphaned: [], pending: [] };
  if (!storage) return result;

  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    for (const entry of listEntries(userId, storage)) {
      if (entry.status === "pending") result.pending.push(entry.client_id);
    }
    return result;
  }

  for (const entry of listEntries(userId, storage)) {
    if (entry.status !== "pending") continue;
    if (entry.next_attempt_at > now) {
      result.pending.push(entry.client_id);
      continue;
    }

    updateEntry(userId, entry.client_id, { status: "syncing" }, storage);
    try {
      await api.createMovement({ ...toMovementInput(entry.payload), client_id: entry.client_id });
      removeEntry(userId, entry.client_id, storage);
      result.synced.push(entry.client_id);
    } catch (error) {
      if (isDuplicateError(error)) {
        removeEntry(userId, entry.client_id, storage);
        result.synced.push(entry.client_id);
        continue;
      }
      if (isOrphanError(error)) {
        updateEntry(
          userId,
          entry.client_id,
          {
            status: "orphan",
            last_error: (error as { messageKey?: string | null }).messageKey ?? null,
            orphan_reason: orphanReason(error),
          },
          storage,
        );
        result.orphaned.push(entry.client_id);
        continue;
      }
      const attempts = entry.attempts + 1;
      updateEntry(
        userId,
        entry.client_id,
        {
          status: "pending",
          attempts,
          next_attempt_at: now + backoffFor(attempts),
          last_error: isNetworkError(error)
            ? "offline"
            : ((error as { messageKey?: string | null }).messageKey ?? "unknown"),
        },
        storage,
      );
      result.pending.push(entry.client_id);
    }
  }

  return result;
}