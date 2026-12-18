import { expect, test } from "../fixtures/test";
import { API_URL, loadSeed } from "../fixtures/seed";

function authHeaders(token: string) {
  return { Authorization: `Bearer ${token}` };
}

async function seedExpense(
  request: import("@playwright/test").APIRequestContext,
  note: string,
  monto = "123.45",
): Promise<{ id: string }> {
  const admin = loadSeed().users.admin;
  const categories = await request.get(`${API_URL}/api/v1/categories?tipo=expense`, {
    headers: authHeaders(admin.access_token),
  });
  expect(categories.status(), await categories.text()).toBe(200);
  const category = (await categories.json()).items[0] as { id: string };

  const response = await request.post(`${API_URL}/api/v1/movements`, {
    headers: authHeaders(admin.access_token),
    data: {
      tipo: "expense",
      monto,
      category_id: category.id,
      fecha: new Date().toISOString().slice(0, 10),
      nota: note,
      allow_duplicate: true,
    },
  });
  expect(response.status(), await response.text()).toBe(201);
  const movement = (await response.json()) as { id: string };
  return { id: movement.id };
}

async function fetchMovement(
  request: import("@playwright/test").APIRequestContext,
  id: string,
): Promise<{ nota: string | null; monto: string }> {
  const admin = loadSeed().users.admin;
  const response = await request.get(`${API_URL}/api/v1/movements/${id}`, {
    headers: authHeaders(admin.access_token),
  });
  expect(response.status(), await response.text()).toBe(200);
  return (await response.json()) as { nota: string | null; monto: string };
}

test.describe("Movimientos (e2e)", () => {
  test("registra un gasto desde la interfaz y lo muestra en el historial", async ({
    openAs,
  }) => {
    const note = `E2E alta ${Date.now()}`;
    const page = await openAs("admin", { path: "/movements/new" });

    await page.getByRole("button", { name: "Alimentación" }).click();
    await page.getByRole("button", { name: "Mostrar descripción" }).click();
    await page.getByPlaceholder("Ej. Compra semanal").fill(note);
    await page.getByRole("button", { name: "Continuar" }).click();
    for (const digit of "2500") {
      await page.getByRole("button", { name: digit, exact: true }).click();
    }
    await page.getByRole("button", { name: "Confirmar monto" }).click();

    await expect(page).toHaveURL(/\/movements$/);
    await expect(page.getByText(note)).toBeVisible();
  });

  test("vuelve con Atrás y cancela con la X del wizard en cualquier paso", async ({
    openAs,
  }) => {
    const note = `E2E borrador ${Date.now()}`;
    const page = await openAs("admin", { path: "/movements/new" });

    const cancel = page.getByRole("button", { name: "Cancelar" });
    await expect(cancel).toBeVisible();
    await expect(cancel).toHaveAccessibleName("Cancelar");
    await expect(page.getByText("Cancelar", { exact: true }).filter({ visible: true })).toHaveCount(0);
    const box = await cancel.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);

    // Paso 1: la X cancela sin pedir confirmación.
    await cancel.click();
    await expect(page).toHaveURL(/\/movements$/);

    // Paso 2: Atrás vuelve al paso 1; la X cancela desde aquí.
    await page.getByRole("button", { name: "Nuevo movimiento" }).click();
    await page.getByRole("button", { name: "Alimentación" }).click();
    await expect(page.getByRole("button", { name: "Atrás" })).toBeVisible();
    await page.getByRole("button", { name: "Mostrar descripción" }).click();
    await page.getByPlaceholder("Ej. Compra semanal").fill(note);
    await page.getByRole("button", { name: "Atrás" }).click();
    await expect(page.getByRole("button", { name: "Alimentación" })).toBeVisible();
    await page.getByRole("button", { name: "Alimentación" }).click();
    await page.getByRole("button", { name: "Mostrar descripción" }).click();
    await expect(page.getByPlaceholder("Ej. Compra semanal")).toHaveValue(note);
    await page.getByRole("button", { name: "Cancelar" }).click();
    await expect(page).toHaveURL(/\/movements$/);
    await expect(page.getByText(note)).toHaveCount(0);

    // Paso 3: Atrás conserva los valores y la X descarta el borrador.
    await page.getByRole("button", { name: "Nuevo movimiento" }).click();
    await page.getByRole("button", { name: "Alimentación" }).click();
    await page.getByRole("button", { name: "Continuar" }).click();
    await expect(page.getByRole("button", { name: "Atrás" })).toBeVisible();
    await page.getByRole("button", { name: "Atrás" }).click();
    await expect(page.getByRole("heading", { name: "Fecha y detalles" })).toBeVisible();
    await page.getByRole("button", { name: "Continuar" }).click();
    await expect(page.getByRole("button", { name: "Confirmar monto" })).toBeVisible();
    await page.getByRole("button", { name: "Cancelar" }).click();
    await expect(page).toHaveURL(/\/movements$/);
  });

  test("en edición Atrás retrocede y la X cancela sin guardar", async ({
    openAs,
    request,
  }) => {
    const note = `E2E edición ${Date.now()}`;
    const movement = await seedExpense(request, note, "456.78");
    const page = await openAs("admin", { path: `/movements/${movement.id}` });

    const cancel = page.getByRole("button", { name: "Cancelar" }).filter({ visible: true });
    await expect(cancel).toBeVisible();
    await expect(cancel).toHaveAccessibleName("Cancelar");

    await page.getByRole("button", { name: "Continuar" }).click();
    await expect(page.getByRole("button", { name: "Atrás" })).toBeVisible();
    await page.getByRole("button", { name: "Atrás" }).click();
    await expect(page.getByRole("button", { name: "Continuar" })).toBeEnabled();
    await page.getByRole("button", { name: "Continuar" }).click();
    await page.getByRole("button", { name: "Continuar" }).click();
    await expect(page.getByRole("button", { name: "Confirmar monto" })).toBeVisible();
    await page.getByRole("button", { name: "Cancelar" }).filter({ visible: true }).click();

    await expect(page).toHaveURL(/\/movements$/);
    await expect.poll(async () => (await fetchMovement(request, movement.id)).nota).toBe(note);
  });

  test("la X se deshabilita mientras se guarda una edición", async ({ openAs, request }) => {
    const note = `E2E guardando ${Date.now()}`;
    const movement = await seedExpense(request, note, "78.90");
    const page = await openAs("admin", { path: `/movements/${movement.id}` });

    await page.getByRole("button", { name: "Continuar" }).click();
    await page.getByRole("button", { name: "Continuar" }).click();
    await expect(page.getByRole("button", { name: "Confirmar monto" })).toBeVisible();

    await page.route(`**/api/v1/movements/${movement.id}`, async (route) => {
      if (route.request().method() === "PATCH") {
        await new Promise((resolve) => setTimeout(resolve, 1_000));
      }
      await route.continue();
    });

    await page.getByRole("button", { name: "Confirmar monto" }).click();
    await expect(page.getByRole("button", { name: "Cancelar" }).filter({ visible: true })).toBeDisabled();
    await expect(page).toHaveURL(/\/movements$/, { timeout: 15_000 });
    await expect(page.getByText(note)).toBeVisible();
  });

  test("muestra el historial agrupado con los movimientos creados", async ({
    openAs,
    request,
  }) => {
    const note = `E2E historial ${Date.now()}`;
    await seedExpense(request, note, "321.00");

    const page = await openAs("admin", { path: "/movements" });

    await expect(page.getByRole("heading", { level: 1, name: "Movimientos" })).toBeVisible();
    await expect(page.getByText(note)).toBeVisible();
  });

  test("guarda sin conexión y sincroniza al recuperar la red", async ({ openAs, request }) => {
    const note = `E2E offline ${Date.now()}`;
    const page = await openAs("admin", { path: "/movements/new" });

    await page.route("**/api/v1/movements", (route) => route.abort());
    await page.getByRole("button", { name: "Alimentación" }).click();
    await page.getByRole("button", { name: "Mostrar descripción" }).click();
    await page.getByPlaceholder("Ej. Compra semanal").fill(note);
    await page.getByRole("button", { name: "Continuar" }).click();
    for (const digit of "1500") {
      await page.getByRole("button", { name: digit, exact: true }).click();
    }
    await page.getByRole("button", { name: "Confirmar monto" }).click();

    await expect(page.getByText("Guardado en el dispositivo.")).toBeVisible();

    await page.unroute("**/api/v1/movements");
    await page.goto("/movements");

    const admin = loadSeed().users.admin;
    await expect
      .poll(
        async () => {
          const response = await request.get(
            `${API_URL}/api/v1/movements?q=${encodeURIComponent(note)}`,
            { headers: authHeaders(admin.access_token) },
          );
          if (!response.ok()) return 0;
          return (await response.json()).total_count as number;
        },
        { timeout: 20_000 },
      )
      .toBeGreaterThan(0);
  });

  test("el cierre de mes solo se ofrece durante la ventana de gracia", async ({ openAs }) => {
    const page = await openAs("admin", { path: "/movements" });
    await expect(page.getByRole("heading", { level: 1, name: "Movimientos" })).toBeVisible();

    const day = new Date().getDate();
    const closeButton = page.getByRole("button", { name: "Cierre de mes" });
    if (day <= 7) {
      await expect(closeButton).toBeVisible();
    } else {
      await expect(closeButton).toHaveCount(0);
    }
  });
});