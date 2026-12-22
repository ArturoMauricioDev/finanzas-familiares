import { expect, test } from "../fixtures/test";

/** 002 · Escenario 10 (teclado) y 003 · T032/T049 (foco y diálogos). */
test.describe("Accesibilidad (teclado)", () => {
  test("el enlace de salto lleva el foco al contenido principal", async ({ openAs }) => {
    const page = await openAs("admin", { path: "/family/members" });
    await expect(page.getByRole("heading", { level: 1, name: "Familia E2E" })).toBeVisible();

    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => document.activeElement?.textContent?.trim())).toBe(
      "Saltar al contenido principal",
    );

    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/#main-content$/);
    expect(await page.evaluate(() => document.activeElement?.id)).toBe("main-content");
  });

  test("Escape cierra el diálogo y devuelve el foco al disparador", async ({ openAs }) => {
    const page = await openAs("admin", { path: "/settings" });
    const trigger = page.getByRole("button", { name: "Eliminar cuenta" });

    await trigger.click();
    await expect(page.getByRole("dialog")).toBeVisible();
    expect(
      await page.evaluate(() => Boolean(document.activeElement?.closest("dialog"))),
    ).toBe(true);

    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
    expect(await page.evaluate(() => document.activeElement?.textContent?.trim())).toBe(
      "Eliminar cuenta",
    );
  });

  test("el wizard mueve el foco al encabezado de cada paso", async ({ openAs }) => {
    const page = await openAs("familyless", { path: "/family/create" });

    await page.getByLabel("Nombre de la familia").fill("Familia Foco");
    await page.getByRole("button", { name: "Continuar" }).click();

    await expect(
      page.getByRole("heading", { name: "Elige la moneda de la familia" }),
    ).toBeFocused();

    await page.getByRole("button", { name: "Continuar" }).click();
    await expect(page.getByRole("heading", { name: "Tu rol en la familia" })).toBeFocused();
  });

  test("las flechas cambian la pestaña Gastos/Ingresos del alta", async ({ openAs }) => {
    const page = await openAs("admin", { path: "/movements/new" });
    await page.getByRole("tab", { name: "Gastos" }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("tab", { name: "Ingresos" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  test("la X de cancelar del wizard es alcanzable con Tab y expone su nombre", async ({
    openAs,
  }) => {
    const page = await openAs("admin", { path: "/movements/new" });
    const cancel = page.getByRole("button", { name: "Cancelar" });

    await expect(cancel).toBeVisible();
    for (let index = 0; index < 20; index += 1) {
      await page.keyboard.press("Tab");
      if (await cancel.evaluate((element) => element === document.activeElement)) break;
    }
    await expect(cancel).toBeFocused();
    await expect(cancel).toHaveAccessibleName("Cancelar");
  });

  test("Nueva categoría y Ajustes se abren con teclado y Escape devuelve el foco", async ({
    openAs,
  }) => {
    const page = await openAs("admin", { path: "/movements/new" });
    const createTrigger = page.getByRole("button", { name: "Nueva categoría" });
    await expect(createTrigger).toBeVisible();

    await createTrigger.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("heading", { name: "Nueva categoría" })).toBeFocused();
    await expect(dialog.getByRole("button", { name: "Archivar" })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(createTrigger).toBeFocused();

    const settingsTrigger = page.getByRole("button", { name: "Ajustes" });
    await settingsTrigger.focus();
    await page.keyboard.press("Enter");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("heading", { name: "Ajustes" })).toBeFocused();
    await expect(dialog.getByRole("button", { name: "Archivar" })).toHaveCount(0);
    const editTrigger = dialog.getByRole("button", { name: "Editar" }).first();
    await expect(editTrigger).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Eliminar" }).first()).toBeVisible();

    await editTrigger.click();
    const editDialog = page.getByRole("dialog", { name: "Editar categoría" });
    await expect(editDialog).toBeVisible();
    await expect(editDialog.getByRole("heading", { name: "Editar categoría" })).toBeVisible();
    await expect(editDialog.getByLabel("Nombre")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(editDialog).toBeHidden();
    await expect(editTrigger).toBeFocused();

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(settingsTrigger).toBeFocused();
  });

  test("las flechas cambian el tema dentro del grupo de radios", async ({ openAs }) => {
    const page = await openAs("admin", { path: "/settings" });

    await page.getByRole("radio", { name: "Sistema" }).focus();
    await page.keyboard.press("ArrowDown");
    await expect(page.getByRole("radio", { name: "Claro" })).toBeChecked();
    await page.keyboard.press("ArrowDown");
    await expect(page.getByRole("radio", { name: "Oscuro" })).toBeChecked();
  });

  test("salir del wizard pide confirmación y Escape no descarta", async ({ openAs }) => {
    const page = await openAs("familyless", { path: "/family/create" });
    await page.getByLabel("Nombre de la familia").fill("Familia Escape");

    await page.getByRole("button", { name: "Salir" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();

    await expect(page.getByLabel("Nombre de la familia")).toHaveValue("Familia Escape");
  });
});
