import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

import type { Page } from "@playwright/test";

import { expect, test } from "../fixtures/test";

/**
 * T171 (spec 004, SC-011): mide la apertura del wizard de alta con
 * `performance.mark` y cuenta peticiones reales.
 *
 * - Frío / línea base: entrar directo a `/movements/new` sin caché de finanzas.
 * - Caliente / resultado: abrir `/movements` (precalienta familia y catálogo) y
 *   pulsar **Nuevo movimiento**.
 *
 * El umbral de tiempo no se fija en el test (la máquina varía); las cifras se
 * registran en `specs/004-registro-gastos-ingresos/quickstart.md`. Sí se exige
 * lo determinista: ≤ 2 peticiones por apertura y una sola de catálogo al
 * alternar Gastos/Ingresos.
 */

const FAMILY_PATH = "/api/v1/families/me";
const CATEGORIES_PATH = "/api/v1/categories";
const READY_MARK = "kitho:wizard:step1-ready";
const START_MARK = "kitho:perf:start";
const CACHE_PREFIX = "kitho.finance.";

interface RequestCounts {
  family: number;
  categories: number;
}

function trackRequests(page: Page): RequestCounts {
  const counts: RequestCounts = { family: 0, categories: 0 };
  page.on("request", (request) => {
    if (request.method() !== "GET") return;
    const { pathname } = new URL(request.url());
    if (pathname === FAMILY_PATH) counts.family += 1;
    if (pathname === CATEGORIES_PATH) counts.categories += 1;
  });
  return counts;
}

function resetCounts(counts: RequestCounts): void {
  counts.family = 0;
  counts.categories = 0;
}

async function clearFinanceCache(page: Page): Promise<void> {
  await page.evaluate((prefix) => {
    for (const key of Object.keys(window.localStorage)) {
      if (key.startsWith(prefix)) window.localStorage.removeItem(key);
    }
  }, CACHE_PREFIX);
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? Math.round((sorted[middle - 1] + sorted[middle]) / 2)
    : sorted[middle];
}

async function warmOpen(page: Page, counts: RequestCounts): Promise<number> {
  const before = await page.evaluate(
    (markName) => performance.getEntriesByName(markName).length,
    READY_MARK,
  );
  resetCounts(counts);
  await page.evaluate((markName) => performance.mark(markName), START_MARK);
  await page.getByRole("button", { name: "Nuevo movimiento" }).click();
  await page.waitForFunction(
    ({ markName, beforeCount }) =>
      performance.getEntriesByName(markName).length > beforeCount,
    { markName: READY_MARK, beforeCount: before },
  );
  return page.evaluate(
    ({ startName, readyName }) => {
      const start = performance.getEntriesByName(startName).at(-1)?.startTime ?? 0;
      const ready = performance.getEntriesByName(readyName).at(-1)?.startTime ?? 0;
      return Math.round(ready - start);
    },
    { startName: START_MARK, readyName: READY_MARK },
  );
}

test.describe("Rendimiento del wizard (T171)", () => {
  test("mide apertura fría y caliente y cuenta peticiones del alta", async ({ openAs }) => {
    const page = await openAs("admin", {});
    const counts = trackRequests(page);
    const runs = 3;

    // Línea base: sin caché de finanzas, entrada directa a la ruta del alta.
    const coldMs: number[] = [];
    const coldCounts: RequestCounts[] = [];
    for (let index = 0; index < runs; index += 1) {
      resetCounts(counts);
      if (index === 0) {
        await page.goto("/movements/new");
      } else {
        await clearFinanceCache(page);
        await page.reload();
      }
      await page.waitForFunction(
        (markName) => performance.getEntriesByName(markName).length > 0,
        READY_MARK,
      );
      await expect(page.getByRole("button", { name: "Alimentación" })).toBeVisible();
      coldCounts.push({ ...counts });
      const elapsed = await page.evaluate(
        ({ readyName }) => {
          const ready = performance.getEntriesByName(readyName).at(-1)?.startTime ?? 0;
          const navigation = performance.getEntriesByType("navigation")[0]?.startTime ?? 0;
          return Math.round(ready - navigation);
        },
        { readyName: READY_MARK },
      );
      coldMs.push(elapsed);
    }

    // Resultado: historial precalienta el contexto compartido y luego se abre el alta.
    await clearFinanceCache(page);
    await page.goto("/movements");
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("button", { name: "Nuevo movimiento" })).toBeVisible();

    const warmMs: number[] = [];
    const warmCounts: RequestCounts[] = [];
    let toggleCategoriesCount = 0;
    for (let index = 0; index < runs; index += 1) {
      warmMs.push(await warmOpen(page, counts));
      warmCounts.push({ ...counts });

      if (index === 0) {
        // Cambiar de pestaña no debe volver a pedir el catálogo.
        resetCounts(counts);
        await page.getByRole("tab", { name: "Ingresos" }).click();
        await page.getByRole("tab", { name: "Gastos" }).click();
        await page.getByRole("tab", { name: "Ingresos" }).click();
        await page.waitForTimeout(500);
        toggleCategoriesCount = counts.categories;
        await expect(page.getByRole("button", { name: "Salario" })).toBeVisible();
      }

      await page.getByRole("button", { name: "Cancelar" }).click();
      await expect(page).toHaveURL(/\/movements$/);
    }

    for (const run of [...coldCounts, ...warmCounts]) {
      expect(run.family, "una petición de familia por apertura").toBeLessThanOrEqual(1);
      expect(run.categories, "una petición de catálogo por apertura").toBeLessThanOrEqual(1);
      expect(run.family + run.categories, "≤ 2 peticiones por apertura").toBeLessThanOrEqual(2);
    }
    expect(toggleCategoriesCount, "cambiar de pestaña no repite GET /categories").toBe(0);

    const result = {
      measuredAt: new Date().toISOString(),
      runs,
      coldMsBaseline: coldMs,
      coldMedianMs: median(coldMs),
      coldRequests: coldCounts,
      warmMsResult: warmMs,
      warmMedianMs: median(warmMs),
      warmRequests: warmCounts,
      toggleCategoriesRequests: toggleCategoriesCount,
    };
    const outputPath = path.resolve(process.cwd(), "e2e/.artifacts/perf-wizard.json");
    mkdirSync(path.dirname(outputPath), { recursive: true });
    writeFileSync(outputPath, `${JSON.stringify(result, null, 2)}\n`);
    console.log(`PERF_WIZARD ${JSON.stringify(result)}`);
  });
});
