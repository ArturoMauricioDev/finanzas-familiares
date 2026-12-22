#!/usr/bin/env node
/**
 * T171 (spec 004, SC-011): mide la apertura del wizard en el export web de la
 * app móvil usando `performance.mark` y contando peticiones reales.
 *
 * Es un proxy reproducible del código móvil (mismo MovementForm, contexto de
 * finanzas y capa de red) para entornos sin adb/emulador/Maestro. El binario
 * nativo debe medirse en un dispositivo con las mismas marcas.
 *
 * Requisitos:
 *   1. Stack E2E levantado y sembrado (`docker-compose.e2e.yml`, puerto 8001).
 *   2. Export web de móvil en /tmp/kitho-mobile-web (o `EXPO_WEB_DIR`):
 *      EXPO_PUBLIC_API_URL=http://localhost:8001 \
 *      EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=e2e-stub.apps.googleusercontent.com \
 *      pnpm exec expo export --platform web --output-dir /tmp/kitho-mobile-web
 *
 * Uso: `node scripts/measure-wizard-web.mjs` desde `frontend-mobile`.
 */
import { createRequire } from "node:module";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "../..");
const require = createRequire(path.join(repoRoot, "frontend-web/package.json"));
const { chromium } = require("@playwright/test");

const ROOT = process.env.EXPO_WEB_DIR ?? "/tmp/kitho-mobile-web";
const PORT = Number(process.env.MOBILE_PERF_PORT ?? 3100);
const ORIGIN = `http://127.0.0.1:${PORT}`;
const RUNS = Number(process.env.MOBILE_PERF_RUNS ?? 3);
const SEED_PATH = path.join(repoRoot, "backend/.e2e/seed.json");
const READY_MARK = "kitho:wizard:step1-ready";
const START_MARK = "kitho:perf:start";

if (!fs.existsSync(path.join(ROOT, "index.html"))) {
  console.error(
    `No hay export web en ${ROOT}. Genera el export de Expo web (ver cabecera del script).`,
  );
  process.exit(1);
}
if (!fs.existsSync(SEED_PATH)) {
  console.error(
    `No existe ${SEED_PATH}. Levanta el stack E2E, migra y ejecuta scripts.seed_e2e --reset.`,
  );
  process.exit(1);
}

const seed = JSON.parse(fs.readFileSync(SEED_PATH, "utf8"));
const session = seed.users.admin;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ttf": "font/ttf",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".wav": "audio/wav",
  ".ico": "image/x-icon",
};

const server = http.createServer((req, res) => {
  const url = new URL(req.url ?? "/", ORIGIN);
  let file = path.join(ROOT, decodeURIComponent(url.pathname));
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    file = path.join(ROOT, "index.html");
  }
  res.writeHead(200, { "content-type": MIME[path.extname(file)] ?? "application/octet-stream" });
  res.end(fs.readFileSync(file));
});
await new Promise((resolve) => server.listen(PORT, "127.0.0.1", resolve));

const storageState = {
  cookies: [],
  origins: [
    {
      origin: ORIGIN,
      localStorage: [
        { name: "finanzas_familiares_session", value: JSON.stringify(session) },
      ],
    },
  ],
};

const browser = await chromium.launch({ headless: true });

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? Math.round((sorted[middle - 1] + sorted[middle]) / 2)
    : sorted[middle];
}

async function openPage() {
  const context = await browser.newContext({
    storageState,
    viewport: { width: 390, height: 844 },
    locale: "es-ES",
    timezoneId: "Europe/Madrid",
  });
  const page = await context.newPage();
  const counts = { family: 0, categories: 0 };
  page.on("request", (request) => {
    if (request.method() !== "GET") return;
    const { pathname } = new URL(request.url());
    if (pathname === "/api/v1/families/me") counts.family += 1;
    if (pathname === "/api/v1/categories") counts.categories += 1;
  });
  return { context, page, counts };
}

function assertCounts(counts, label) {
  if (counts.family > 1 || counts.categories > 1 || counts.family + counts.categories > 2) {
    throw new Error(
      `${label}: se esperaban ≤ 2 peticiones (1 familia + 1 catálogo), recibidas ${JSON.stringify(counts)}`,
    );
  }
}

try {
  const coldMs = [];
  const coldCounts = [];
  for (let index = 0; index < RUNS; index += 1) {
    const { context, page, counts } = await openPage();
    await page.goto(`${ORIGIN}/movements/new`);
    await page.waitForFunction(
      (mark) => performance.getEntriesByName(mark).length > 0,
      READY_MARK,
      { timeout: 30_000 },
    );
    coldMs.push(
      await page.evaluate(
        (readyMark) => {
          const ready = performance.getEntriesByName(readyMark).at(-1)?.startTime ?? 0;
          const navigation = performance.getEntriesByType("navigation")[0]?.startTime ?? 0;
          return Math.round(ready - navigation);
        },
        READY_MARK,
      ),
    );
    assertCounts(counts, "apertura fría");
    coldCounts.push({ ...counts });
    await context.close();
  }

  const warmMs = [];
  const warmCounts = [];
  let toggleCategories = 0;
  for (let index = 0; index < RUNS; index += 1) {
    const { context, page, counts } = await openPage();
    await page.goto(`${ORIGIN}/movements`);
    await page.waitForLoadState("networkidle");
    const addButton = page
      .getByRole("button", { name: "Registrar movimiento" })
      .first();
    await addButton.waitFor();

    // Contexto limpio (solo la sesión): el historial calienta familia y
    // catálogo y desde aquí se cuenta solo lo que dispara el alta.
    counts.family = 0;
    counts.categories = 0;

    const before = await page.evaluate(
      (mark) => performance.getEntriesByName(mark).length,
      READY_MARK,
    );
    await page.evaluate((mark) => performance.mark(mark), START_MARK);
    await addButton.click();
    await page.waitForFunction(
      ({ mark, count }) => performance.getEntriesByName(mark).length > count,
      { mark: READY_MARK, count: before },
    );
    warmMs.push(
      await page.evaluate(
        ({ startMark, readyMark }) => {
          const start = performance.getEntriesByName(startMark).at(-1)?.startTime ?? 0;
          const ready = performance.getEntriesByName(readyMark).at(-1)?.startTime ?? 0;
          return Math.round(ready - start);
        },
        { startMark: START_MARK, readyMark: READY_MARK },
      ),
    );
    assertCounts(counts, "apertura caliente");
    warmCounts.push({ ...counts });

    if (index === 0) {
      counts.categories = 0;
      await page.getByRole("tab", { name: "Ingresos" }).click();
      await page.getByRole("tab", { name: "Gastos" }).click();
      await page.getByRole("tab", { name: "Ingresos" }).click();
      await page.waitForTimeout(500);
      toggleCategories = counts.categories;
      if (toggleCategories !== 0) {
        throw new Error(`Cambiar de pestaña repitió GET /categories (${toggleCategories})`);
      }
    }
    await context.close();
  }

  const result = {
    platform: "mobile (Expo web export)",
    measuredAt: new Date().toISOString(),
    runs: RUNS,
    coldMsBaseline: coldMs,
    coldMedianMs: median(coldMs),
    coldRequests: coldCounts,
    warmMsResult: warmMs,
    warmMedianMs: median(warmMs),
    warmRequests: warmCounts,
    toggleCategoriesRequests: toggleCategories,
  };
  console.log(JSON.stringify(result, null, 2));
} finally {
  await browser.close();
  server.close();
}