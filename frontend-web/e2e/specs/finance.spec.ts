import { expect, expectNoHorizontalScroll, test } from "../fixtures/test";
import { API_URL, loadSeed } from "../fixtures/seed";

function authHeaders(token: string) {
  return { Authorization: `Bearer ${token}` };
}

async function expectNoHorizontalOverflow(container: import("@playwright/test").Locator) {
  const overflow = await container.evaluate(
    (element) => element.scrollWidth - element.clientWidth,
  );
  expect(overflow, "el contenido no debe tener scroll horizontal").toBeLessThanOrEqual(1);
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

  test("gestiona categorías desde el paso 1 sin perder el borrador y conserva el filtro", async ({
    openAs,
  }) => {
    const page = await openAs("admin", { path: "/movements" });
    await expect(page.getByRole("heading", { level: 1, name: "Movimientos" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Categorías" })).toHaveCount(0);
    await expect(page.getByLabel("Categoría")).toHaveCount(0);
    await expect(page.getByLabel("Buscar por descripción o producto")).toHaveCount(0);
    const filterButton = page.getByRole("button", { name: "Filtros" });
    await expect(filterButton).toHaveAttribute("aria-expanded", "false");
    await filterButton.click();
    const categoryFilter = page.getByLabel("Categoría");
    await expect(categoryFilter).toBeVisible();
    await expect(page.getByRole("button", { name: "Filtros" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    await categoryFilter.selectOption({ label: "Alimentación" });
    await expect(page.getByRole("button", { name: "Filtros (activos)" })).toBeVisible();
    await expect(page.getByLabel("Producto", { exact: true })).toBeEnabled();

    await page.getByRole("button", { name: "Filtros (activos)" }).click();
    await expect(page.getByLabel("Categoría")).toHaveCount(0);
    await expect(page.getByLabel("Buscar por descripción o producto")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Filtros (activos)" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );

    await page.getByRole("button", { name: "Nuevo movimiento" }).click();
    await expect(page.getByRole("button", { name: "Nueva categoría" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Ajustes" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Otros" })).toHaveCount(0);
    const grid = page.getByRole("group", { name: "Elige una categoría" });
    await expect(grid.getByRole("button", { name: "Nueva categoría" })).toHaveCount(0);
    await expect(grid.getByRole("button", { name: "Ajustes" })).toHaveCount(0);

    const createAction = page.getByRole("button", { name: "Nueva categoría" });
    const settingsAction = page.getByRole("button", { name: "Ajustes" });
    const actionsLayout = await createAction.evaluate((createEl) => {
      const container = createEl.parentElement!;
      const settingsEl = container.children[1] as HTMLElement | undefined;
      const containerRect = container.getBoundingClientRect();
      const createRect = createEl.getBoundingClientRect();
      const settingsRect = settingsEl?.getBoundingClientRect();
      return {
        direction: getComputedStyle(container).flexDirection,
        containerWidth: containerRect.width,
        createWidth: createRect.width,
        createHeight: createRect.height,
        createTop: createRect.top,
        settingsWidth: settingsRect?.width ?? null,
        settingsTop: settingsRect?.top ?? null,
      };
    });
    expect(actionsLayout.direction).toBe("column");
    expect(actionsLayout.createWidth).toBeGreaterThan(0);
    expect(Math.abs(actionsLayout.createWidth - actionsLayout.containerWidth)).toBeLessThan(1);
    expect(actionsLayout.settingsWidth).not.toBeNull();
    expect(Math.abs(actionsLayout.settingsWidth! - actionsLayout.containerWidth)).toBeLessThan(1);
    expect(actionsLayout.settingsTop).not.toBeNull();
    expect(actionsLayout.settingsTop!).toBeGreaterThanOrEqual(
      actionsLayout.createTop + actionsLayout.createHeight - 1,
    );

    const food = page.getByRole("button", { name: "Alimentación" });
    await expect(food).toHaveAttribute("title", "Alimentación");
    const lines = food.locator(":scope > span");
    await expect(lines).toHaveCount(2);
    await expect(lines.nth(1)).toHaveClass(/truncate/);
    await expect(lines.nth(1)).toHaveText("Alimentación");
    const iconBox = await lines.nth(0).boundingBox();
    const nameBox = await lines.nth(1).boundingBox();
    expect(iconBox).not.toBeNull();
    expect(nameBox).not.toBeNull();
    expect(nameBox!.y).toBeGreaterThan(iconBox!.y);

    await food.click();
    await page.getByRole("button", { name: "Mostrar descripción" }).click();
    const note = `Borrador categorías ${Date.now()}`;
    await page.getByPlaceholder("Ej. Compra semanal").fill(note);
    await page.getByRole("button", { name: "Atrás" }).click();

    await page.getByRole("button", { name: "Nueva categoría" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("heading", { name: "Nueva categoría" })).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Alimentación" })).toHaveCount(0);
    await expect(dialog.getByRole("button", { name: "Editar" })).toHaveCount(0);
    await expect(dialog.getByRole("button", { name: "Eliminar" })).toHaveCount(0);
    await expect(dialog.getByRole("button", { name: "Archivar" })).toHaveCount(0);
    await expect(dialog.getByRole("button", { name: "Nueva categoría" })).toHaveCount(0);
    await expect(dialog.getByRole("tab", { name: "Gastos" })).toHaveAttribute(
      "aria-selected",
      "true",
    );

    const categoryName = `E2E Categoría ${Date.now()}`;
    await dialog.getByLabel("Nombre").fill(categoryName);
    await dialog.getByRole("button", { name: "Guardar categoría" }).click();
    await expect(dialog).toBeHidden();

    await expect(page.getByRole("button", { name: categoryName })).toBeVisible();
    await expect(page.getByRole("tab", { name: "Gastos" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await food.click();
    await page.getByRole("button", { name: "Mostrar descripción" }).click();
    await expect(page.getByPlaceholder("Ej. Compra semanal")).toHaveValue(note);
  });

  test("Ajustes muestra filas, trunca nombres largos y elimina lógicamente sin Archivar", async ({
    openAs,
    request,
  }) => {
    const admin = loadSeed().users.admin;
    const suffix = Date.now().toString().slice(-6);
    const categoryName = `Súper despensa familiar ${suffix}`;
    const created = await request.post(`${API_URL}/api/v1/categories`, {
      headers: authHeaders(admin.access_token),
      data: {
        tipo: "expense",
        nombre: categoryName,
        icono: "tag",
        color_rol: "secondary",
      },
    });
    expect(created.status(), await created.text()).toBe(201);
    const category = (await created.json()) as { id: string };
    const note = `E2E histórico ${suffix}`;
    const movementResponse = await request.post(`${API_URL}/api/v1/movements`, {
      headers: authHeaders(admin.access_token),
      data: {
        tipo: "expense",
        monto: "199.50",
        category_id: category.id,
        fecha: new Date().toISOString().slice(0, 10),
        nota: note,
        allow_duplicate: true,
      },
    });
    expect(movementResponse.status(), await movementResponse.text()).toBe(201);
    const movement = (await movementResponse.json()) as { id: string };

    const page = await openAs("admin", {
      path: "/movements/new",
      context: { viewport: { width: 320, height: 640 } },
    });
    const card = page.getByRole("button", { name: categoryName });
    await expect(card).toBeVisible();
    await expect(card).toHaveAttribute("title", categoryName);
    const cardName = card.locator(":scope > span").last();
    await expect(cardName).toHaveClass(/truncate/);
    expect(await cardName.evaluate((element) => getComputedStyle(element).textOverflow)).toBe(
      "ellipsis",
    );
    expect(
      await cardName.evaluate((element) => element.scrollWidth > element.clientWidth),
    ).toBe(true);

    await page.getByRole("button", { name: "Ajustes" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("heading", { name: "Ajustes" })).toBeVisible();
    await expectNoHorizontalScroll(page);
    await expectNoHorizontalOverflow(dialog);
    await expect(dialog.getByRole("button", { name: "Archivar" })).toHaveCount(0);
    await expect(dialog.getByRole("button", { name: "Nueva categoría" })).toHaveCount(0);

    const row = dialog.locator("li").filter({ hasText: categoryName });
    await expect(row).toBeVisible();
    await expect(row.getByText(categoryName, { exact: true })).toHaveAttribute(
      "title",
      categoryName,
    );
    await expect(row.getByText("Sin productos")).toBeVisible();
    const editButton = row.getByRole("button", { name: "Editar" });
    await expect(editButton).toBeVisible();
    await expect(row.getByRole("button", { name: "Eliminar" })).toBeVisible();
    const editBox = await editButton.boundingBox();
    expect(editBox).not.toBeNull();
    expect(editBox!.width).toBeGreaterThanOrEqual(44);
    expect(editBox!.height).toBeGreaterThanOrEqual(44);
    const visualBox = await editButton.locator("span").boundingBox();
    expect(visualBox).not.toBeNull();
    expect(visualBox!.width).toBeLessThanOrEqual(32);
    expect(visualBox!.height).toBeLessThanOrEqual(32);
    const iconBox = await editButton.locator("svg").boundingBox();
    expect(iconBox).not.toBeNull();
    expect(iconBox!.width).toBeLessThanOrEqual(18);

    await editButton.click();
    const editDialog = page.getByRole("dialog", { name: "Editar categoría" });
    await expect(editDialog).toBeVisible();
    await expect(editDialog.getByRole("heading", { name: "Editar categoría" })).toBeVisible();
    const editName = editDialog.getByLabel("Nombre");
    await expect(editName).toHaveValue(categoryName);
    await expect(editName).toBeFocused();
    await editName.fill("No guardar");
    await editDialog.getByRole("button", { name: "Cancelar" }).click();
    await expect(editDialog).toBeHidden();
    await expect(row).toContainText(categoryName);
    await expect(editButton).toBeFocused();

    const editedName = `Editada ${suffix}`;
    await editButton.click();
    await expect(editDialog).toBeVisible();
    await editDialog.getByLabel("Nombre").fill(editedName);
    await editDialog.getByRole("button", { name: "Coche" }).click();
    await editDialog.getByRole("button", { name: "Principal" }).click();
    await editDialog.getByRole("button", { name: "Guardar" }).click();
    await expect(editDialog).toBeHidden();
    await expect(dialog.locator("li").filter({ hasText: editedName })).toBeVisible();

    const categoriesResponse = await request.get(`${API_URL}/api/v1/categories?tipo=expense`, {
      headers: authHeaders(admin.access_token),
    });
    expect(categoriesResponse.status(), await categoriesResponse.text()).toBe(200);
    const updatedCategory = (await categoriesResponse.json()).items.find(
      (item: { id: string }) => item.id === category.id,
    ) as { nombre: string; icono: string; color_rol: string };
    expect(updatedCategory).toMatchObject({
      nombre: editedName,
      icono: "car",
      color_rol: "primary",
    });

    const editedRow = dialog.locator("li").filter({ hasText: editedName });
    await editedRow.getByRole("button", { name: "Eliminar" }).click();

    const confirmation = editedRow.filter({ hasText: `¿Eliminar «${editedName}»?` });
    await expect(confirmation).toBeVisible();
    await expect(confirmation).toContainText(
      "Dejará de ofrecerse para nuevos registros; su historial y sus totales se conservan.",
    );
    await confirmation.getByRole("button", { name: "Eliminar" }).click();
    await expect(editedRow).toHaveCount(0);
    await dialog.getByRole("button", { name: "Cerrar" }).click();
    await expect(dialog).toBeHidden();

    await expect(page.getByRole("button", { name: editedName })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Otros" })).toHaveCount(0);

    await page.getByRole("button", { name: "Ajustes" }).click();
    const reopened = page.getByRole("dialog", { name: "Ajustes" });
    await expect(reopened).toBeVisible();
    await expect(reopened.locator("li").filter({ hasText: editedName })).toHaveCount(0);
    await reopened.getByRole("button", { name: "Cerrar" }).click();
    await expect(reopened).toBeHidden();

    const preserved = await request.get(`${API_URL}/api/v1/movements/${movement.id}`, {
      headers: authHeaders(admin.access_token),
    });
    expect(preserved.status(), await preserved.text()).toBe(200);
    const stored = (await preserved.json()) as {
      monto: string;
      category: { nombre: string };
    };
    expect(stored.category.nombre).toBe(editedName);
    expect(stored.monto).toBe("199.50");

    await page.goto("/movements");
    await expect(page.getByText(note)).toBeVisible();
    await expect(page.getByText(editedName)).toBeVisible();
    await page.getByRole("button", { name: "Filtros" }).click();
    await expect(
      page.getByLabel("Categoría").locator("option").filter({ hasText: editedName }),
    ).toHaveCount(0);
  });

  test("un miembro no ve Nueva categoría ni Ajustes y el gestor directo explica adminOnly", async ({
    openAs,
  }) => {
    const page = await openAs("member", { path: "/movements" });
    await expect(page.getByRole("heading", { level: 1, name: "Movimientos" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Categorías" })).toHaveCount(0);
    await expect(page.getByLabel("Categoría")).toHaveCount(0);
    await page.getByRole("button", { name: "Filtros" }).click();
    await expect(page.getByLabel("Categoría")).toBeVisible();
    await expect(page.getByLabel("Integrante")).toHaveCount(0);

    await page.getByRole("button", { name: "Nuevo movimiento" }).click();
    await expect(page.getByRole("button", { name: "Alimentación" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Nueva categoría" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Ajustes" })).toHaveCount(0);

    await page.goto("/movements/categories");
    await expect(
      page.getByText("Solo quien administra la familia puede gestionar el catálogo."),
    ).toBeVisible();
  });
});