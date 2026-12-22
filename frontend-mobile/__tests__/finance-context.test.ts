import { api } from "../lib/api";
import {
  invalidateCategories,
  refreshCategories,
  resetFinanceContextForTests,
} from "../lib/finance/context";
import type { Category } from "../lib/types";

jest.mock("../lib/api", () => ({
  ...jest.requireActual("../lib/api"),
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

describe("mobile finance catalog context", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetFinanceContextForTests();
  });

  it("refetches fresh categories instead of returning an in-flight stale list after invalidate", async () => {
    let resolveStale!: (value: { items: Category[] }) => void;
    const stale = new Promise<{ items: Category[] }>((resolve) => {
      resolveStale = resolve;
    });
    const fresh = [category("cat-food", "Alimentación")];
    mockedListCategories.mockReturnValueOnce(stale).mockResolvedValueOnce({ items: fresh });

    const pending = refreshCategories("user-1");
    await invalidateCategories("user-1");
    resolveStale({ items: [...fresh, category("cat-old", "Antigua")] });

    await expect(pending).resolves.toEqual(fresh);
    expect(mockedListCategories).toHaveBeenCalledTimes(2);
  });
});
