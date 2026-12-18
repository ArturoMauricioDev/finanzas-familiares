import {
  allowDuplicate,
  backoffFor,
  enqueue,
  listEntries,
  orphanCount,
  pendingCount,
  QUEUE_STORAGE_KEY,
  removeEntry,
  syncQueue,
  updateEntry,
  type QueueStorage,
} from "../lib/finance/offline-queue";

function memoryStorage(): QueueStorage {
  const map = new Map<string, string>();
  return {
    getItem: async (key: string) => map.get(key) ?? null,
    setItem: async (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

const payload = {
  tipo: "expense" as const,
  monto: "250.00",
  category_id: "cat-1",
  fecha: "2026-11-20",
  nota: null,
};

const movement = {
  id: "mov-1",
  tipo: "expense" as const,
  monto: "250.00",
  category: { id: "cat-1", nombre: "Comida", icono: "utensils" },
  product: null,
  fecha: "2026-11-20",
  nota: null,
  author: { user_id: "u1", nombre_visualizacion: "Ana" },
  client_id: null,
  created_at: "2026-11-20T10:00:00Z",
  updated_at: "2026-11-20T10:00:00Z",
  deleted_at: null,
};

const online = async () => true;

describe("mobile offline movement queue", () => {
  it("isolates entries per user and reports pending/orphan counts", async () => {
    const storage = memoryStorage();
    await enqueue("user-a", payload, storage, 1_000);
    await enqueue("user-b", payload, storage, 1_000);

    expect(await pendingCount("user-a", storage)).toBe(1);
    expect(await pendingCount("user-b", storage)).toBe(1);
    expect(await orphanCount("user-a", storage)).toBe(0);
    expect(await listEntries("user-c", storage)).toHaveLength(0);
    expect(await storage.getItem(QUEUE_STORAGE_KEY)).not.toBeNull();
  });

  it("sends the stored client_id and clears the entry on success", async () => {
    const storage = memoryStorage();
    const entry = await enqueue("user-a", payload, storage, 1_000);
    const api = { createMovement: jest.fn().mockResolvedValue(movement) };

    const result = await syncQueue("user-a", api, storage, 1_000, online);

    expect(api.createMovement).toHaveBeenCalledWith({
      ...payload,
      client_id: entry.client_id,
    });
    expect(result.synced).toEqual([entry.client_id]);
    expect(await listEntries("user-a", storage)).toHaveLength(0);
  });

  it("keeps a duplicate response queued for explicit resolution", async () => {
    const storage = memoryStorage();
    const entry = await enqueue("user-a", payload, storage, 1_000);
    const api = {
      createMovement: jest
        .fn()
        .mockRejectedValue({ status: 409, messageKey: "errors.details.duplicateMovement" }),
    };

    const result = await syncQueue("user-a", api, storage, 1_000, online);

    expect(result.synced).toEqual([]);
    expect(result.orphaned).toEqual([entry.client_id]);
    const [queued] = await listEntries("user-a", storage);
    expect(queued.status).toBe("orphan");
    expect(queued.orphan_reason).toBe("duplicate");
  });

  it("re-queues a duplicate as pending when the user chooses to save anyway", async () => {
    const storage = memoryStorage();
    const entry = await enqueue("user-a", payload, storage, 1_000);
    await allowDuplicate("user-a", entry.client_id, storage, 2_000);

    const [queued] = await listEntries("user-a", storage);
    expect(queued.status).toBe("pending");
    expect(queued.orphan_reason).toBeNull();
    expect(queued.payload.allow_duplicate).toBe(true);
    expect(queued.next_attempt_at).toBe(2_000);
  });

  it("retries an entry left syncing by an interrupted sync", async () => {
    const storage = memoryStorage();
    const entry = await enqueue("user-a", payload, storage, 1_000);
    await updateEntry("user-a", entry.client_id, { status: "syncing" }, storage);
    const api = { createMovement: jest.fn().mockResolvedValue(movement) };

    const result = await syncQueue("user-a", api, storage, 2_000, online);

    expect(api.createMovement).toHaveBeenCalledWith({
      ...payload,
      client_id: entry.client_id,
    });
    expect(result.synced).toEqual([entry.client_id]);
    expect(await listEntries("user-a", storage)).toHaveLength(0);
  });

  it("backs off after a network failure and retries only when due", async () => {
    const storage = memoryStorage();
    const entry = await enqueue("user-a", payload, storage, 1_000);
    const api = { createMovement: jest.fn().mockRejectedValue({ status: 0 }) };

    const first = await syncQueue("user-a", api, storage, 1_000, online);
    expect(first.pending).toEqual([entry.client_id]);
    const [afterFailure] = await listEntries("user-a", storage);
    expect(afterFailure.attempts).toBe(1);
    expect(afterFailure.next_attempt_at).toBe(1_000 + backoffFor(1));

    await syncQueue("user-a", api, storage, 1_000 + backoffFor(1) - 1, online);
    expect(api.createMovement).toHaveBeenCalledTimes(1);

    await syncQueue("user-a", api, storage, 1_000 + backoffFor(1), online);
    expect(api.createMovement).toHaveBeenCalledTimes(2);
    expect((await listEntries("user-a", storage))[0].attempts).toBe(2);
  });

  it("keeps entries pending without touching the API when offline", async () => {
    const storage = memoryStorage();
    const entry = await enqueue("user-a", payload, storage, 1_000);
    const api = { createMovement: jest.fn() };

    const result = await syncQueue("user-a", api, storage, 1_000, async () => false);

    expect(api.createMovement).not.toHaveBeenCalled();
    expect(result.pending).toEqual([entry.client_id]);
    expect(await pendingCount("user-a", storage)).toBe(1);
  });

  it("marks entries orphaned when the category is no longer available", async () => {
    const storage = memoryStorage();
    const entry = await enqueue("user-a", payload, storage, 1_000);
    const api = {
      createMovement: jest
        .fn()
        .mockRejectedValue({ status: 422, messageKey: "errors.details.categoryNotAvailable" }),
    };

    const result = await syncQueue("user-a", api, storage, 1_000, online);

    expect(result.orphaned).toEqual([entry.client_id]);
    const [orphan] = await listEntries("user-a", storage);
    expect(orphan.status).toBe("orphan");
    expect(orphan.orphan_reason).toBe("category_unavailable");
    expect(await orphanCount("user-a", storage)).toBe(1);
    expect(await pendingCount("user-a", storage)).toBe(0);
  });

  it("marks period_closed entries with a distinct reason", async () => {
    const storage = memoryStorage();
    const entry = await enqueue("user-a", payload, storage, 1_000);
    const api = {
      createMovement: jest
        .fn()
        .mockRejectedValue({ status: 409, messageKey: "errors.details.periodClosed" }),
    };

    const result = await syncQueue("user-a", api, storage, 1_000, online);

    expect(result.orphaned).toEqual([entry.client_id]);
    const [orphan] = await listEntries("user-a", storage);
    expect(orphan.status).toBe("orphan");
    expect(orphan.orphan_reason).toBe("period_closed");
  });

  it("preserves the chosen product and drops display names when syncing", async () => {
    const storage = memoryStorage();
    const entry = await enqueue(
      "user-a",
      {
        ...payload,
        product_id: "prod-1",
        category_nombre: "Comida",
        product_nombre: "Pan",
      },
      storage,
      1_000,
    );
    const api = { createMovement: jest.fn().mockResolvedValue(movement) };

    await syncQueue("user-a", api, storage, 1_000, online);

    const sent = api.createMovement.mock.calls[0][0];
    expect(sent).toMatchObject({ product_id: "prod-1", client_id: entry.client_id });
    expect(sent).not.toHaveProperty("category_nombre");
    expect(sent).not.toHaveProperty("product_nombre");
  });

  it("removes entries explicitly and grows the backoff exponentially", async () => {
    const storage = memoryStorage();
    const entry = await enqueue("user-a", payload, storage, 1_000);
    await removeEntry("user-a", entry.client_id, storage);
    expect(await listEntries("user-a", storage)).toHaveLength(0);

    expect(backoffFor(1)).toBe(5_000);
    expect(backoffFor(3)).toBe(20_000);
    expect(backoffFor(99)).toBe(5 * 60_000);
  });
});