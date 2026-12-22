import { api } from "../lib/api";
import {
  invalidateCategories,
  refreshCategories,
  resetFinanceContextForTests,
} from "../lib/finance/context";
import type { Category } from "../lib/types";

jest.mock("../lib/api", () => ({
  api: { listCategories: jest.fn() },
}));

const mockedListCategories = api.listCategories as jest.Mock;

function category(id: string, nombre: string): Category {
  return {
    id,
    tipo: "expense",
    nombre,
    icono: "tag",
    color_rol: "primary",
    orden: 0,
    seed_key: null,
    archived_at: null,
    product_count: 0,
  };
}

describe("finance catalog context", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetFinanceContextForTests();
    window.localStorage.clear();
  });

  it("refetches fresh categories instead of returning an in-flight stale list after invalidate", async () => {
    let resolveStale!: (value: { items: Category[] }) => void;
    const stale = new Promise<{ items: Category[] }>((resolve) => {
      resolveStale = resolve;
    });
    const fresh = [category("cat-food", "Alimentación")];
    mockedListCategories.mockReturnValueOnce(stale).mockResolvedValueOnce({ items: fresh });

    const pending = refreshCategories("user-1");
    invalidateCategories("user-1");
    resolveStale({ items: [...fresh, category("cat-old", "Antigua")] });

    await expect(pending).resolves.toEqual(fresh);
    expect(mockedListCategories).toHaveBeenCalledTimes(2);
  });

  it("starts a fresh request after invalidate even if an older request is still in flight", async () => {
    let resolveOld!: (value: { items: Category[] }) => void;
    const oldRequest = new Promise<{ items: Category[] }>((resolve) => {
      resolveOld = resolve;
    });
    const fresh = [category("cat-food", "Alimentación")];
    mockedListCategories
      .mockReturnValueOnce(oldRequest)
      .mockResolvedValue({ items: fresh });

    const pendingOld = refreshCategories("user-1");
    invalidateCategories("user-1");
    const pendingNew = refreshCategories("user-1");

    await expect(pendingNew).resolves.toEqual(fresh);
    resolveOld({ items: [...fresh, category("cat-old", "Antigua")] });
    await expect(pendingOld).resolves.toEqual(fresh);
  });
});
