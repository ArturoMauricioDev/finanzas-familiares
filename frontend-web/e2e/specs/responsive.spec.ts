import {
  expect,
  expectNoHorizontalScroll,
  expectNoNestedCards,
  expectRowsAtMostTwoLines,
  primaryNavs,
  test,
} from "../fixtures/test";

const WIDTHS = [320, 375, 599, 600, 768, 839, 840, 1024, 1440];

/**
 * 002 · Escenario 4 y 003 · T032 (parte web).
 * >=840 sidebar · 600–839 rail · <600 tabs inferiores.
 */
test.describe("Navegación responsive", () => {
  for (const width of WIDTHS) {
    test(`a ${width}px no hay scroll horizontal y la navegación es la correcta`, async ({
      openAs,
    }) => {
      const page = await openAs("admin", {
        path: "/family/members",
        context: { viewport: { width, height: 900 } },
      });
      await expect(page.getByRole("heading", { level: 1, name: "Familia E2E" })).toBeVisible();
      await expectNoHorizontalScroll(page);

      const navs = primaryNavs(page);
      const [sidebar, rail, bottom] = [navs.nth(0), navs.nth(1), navs.nth(2)];

      if (width >= 840) {
        await expect(sidebar).toBeVisible();
        await expect(rail).toBeHidden();
        await expect(bottom).toBeHidden();
      } else if (width >= 600) {
        await expect(sidebar).toBeHidden();
        await expect(rail).toBeVisible();
        await expect(bottom).toBeHidden();
      } else {
        await expect(sidebar).toBeHidden();
        await expect(rail).toBeHidden();
        await expect(bottom).toBeVisible();
      }

      const current = page.locator('a[aria-current="page"]:visible');
      await expect(current).toHaveCount(1);
      await expect(current).toHaveAccessibleName("Familia");
    });
  }

  test("en móvil web hay cuatro pestañas y Ajustes no es una de ellas", async ({ openAs }) => {
    const page = await openAs("admin", {
      path: "/family/members",
      context: { viewport: { width: 375, height: 812 } },
    });
    const bottom = primaryNavs(page).nth(2);
    await expect(bottom.getByRole("link")).toHaveCount(4);
    await expect(bottom.getByRole("link", { name: "Ajustes" })).toHaveCount(0);
    await expect(bottom.getByRole("link", { name: "Inicio" })).toBeVisible();
    await expect(bottom.getByRole("link", { name: "Movimientos" })).toBeVisible();
    await expect(bottom.getByRole("link", { name: "Familia" })).toBeVisible();
    await expect(bottom.getByRole("link", { name: "Perfil" })).toBeVisible();
  });

  test("Ajustes y Perfil no desbordan a 320px", async ({ openAs }) => {
    for (const path of ["/settings", "/profile", "/"]) {
      const page = await openAs("admin", {
        path,
        context: { viewport: { width: 320, height: 640 } },
      });
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expectNoHorizontalScroll(page);
    }
  });
});

/**
 * 004 · FR-052/SC-010. Las pantallas finance no deben desbordar en los anchos
 * objetivo ni perder su encabezado.
 */
test.describe("Movimientos responsive", () => {
  const financeRoutes = [
    { path: "/movements", heading: "Movimientos" },
    { path: "/movements/new", heading: "Nuevo movimiento" },
    { path: "/movements/categories", heading: "Categorías" },
    { path: "/notifications", heading: "Perfil" },
  ];

  for (const width of [320, 375, 768, 1024, 1440]) {
    for (const route of financeRoutes) {
      test(`${route.heading} a ${width}px no desborda`, async ({ openAs }) => {
        const page = await openAs("admin", {
          path: route.path,
          context: { viewport: { width, height: 900 } },
        });
        await expect(page.getByRole("heading", { level: 1, name: route.heading })).toBeVisible();
        await expectNoHorizontalScroll(page);
      });
    }
  }

  test("los diálogos de Nueva categoría y Ajustes no desbordan a 320px", async ({ openAs }) => {
    const page = await openAs("admin", {
      path: "/movements/new",
      context: { viewport: { width: 320, height: 640 } },
    });

    for (const label of ["Nueva categoría", "Ajustes"]) {
      const trigger = page.getByRole("button", { name: label });
      await expect(trigger).toBeVisible();
      const fitsWidth = await trigger.evaluate((el) => {
        const container = el.parentElement!;
        return (
          Math.abs(el.getBoundingClientRect().width - container.getBoundingClientRect().width) <= 1
        );
      });
      expect(fitsWidth, `${label} debe ocupar el ancho del contenedor`).toBe(true);
      await trigger.click();
      const dialog = page.getByRole("dialog");
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole("heading", { name: label })).toBeVisible();
      await expectNoHorizontalScroll(page);
      const overflow = await dialog.evaluate(
        (element) => element.scrollWidth - element.clientWidth,
      );
      expect(overflow, "el diálogo no debe tener scroll horizontal").toBeLessThanOrEqual(1);
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
    }
  });
});

/**
 * 003 · Enmienda 2026-12-01 (FR-028/FR-054).
 * La fila de integrante mantiene identidad y acciones en la misma línea en web, como en móvil.
 */
test.describe("Fila única de integrantes en web", () => {
  for (const width of WIDTHS) {
    test(`a ${width}px la identidad y las acciones comparten fila`, async ({ openAs }) => {
      const page = await openAs("admin", {
        path: "/family/members",
        context: { viewport: { width, height: 900 } },
      });
      await expect(page.getByRole("heading", { level: 1, name: "Familia E2E" })).toBeVisible();

      const row = page.locator("li").filter({ hasText: "Beto Miembro" });
      await expect(row).toBeVisible();
      await expect(row.getByRole("button", { name: "Promover" })).toBeVisible();
      await expect(row.getByRole("button", { name: "Expulsar" })).toBeVisible();

      const identity = await row.locator(":scope > div").nth(0).boundingBox();
      const actions = await row.locator(":scope > div").nth(1).boundingBox();
      expect(identity).not.toBeNull();
      expect(actions).not.toBeNull();

      const overlap =
        Math.min(identity!.y + identity!.height, actions!.y + actions!.height) -
        Math.max(identity!.y, actions!.y);
      expect(overlap, "identidad y acciones deben compartir la misma línea").toBeGreaterThan(0);

      await expectNoHorizontalScroll(page);
    });
  }
});

const TYPE_SCALE_TOKENS = [
  "display-large",
  "display-medium",
  "display-small",
  "headline-large",
  "headline-medium",
  "headline-small",
  "title-large",
  "title-medium",
  "title-small",
  "body-large",
  "body-medium",
  "body-small",
  "label-large",
  "label-medium",
  "label-small",
];

async function doubleTextScale(page: import("@playwright/test").Page) {
  await page.evaluate((scales) => {
    const root = document.documentElement;
    for (const scale of scales) {
      for (const suffix of ["size", "line-height"]) {
        const prop = `--md-sys-typescale-${scale}-${suffix}`;
        const value = getComputedStyle(root).getPropertyValue(prop).trim();
        const match = /^(\d+(?:\.\d+)?)px$/.exec(value);
        if (match) root.style.setProperty(prop, `${Number(match[1]) * 2}px`);
      }
    }
  }, TYPE_SCALE_TOKENS);
}

/**
 * 003 · T032 (web): los anchos objetivo no anidan cards ni desbordan;
 * las filas de lista no superan dos líneas.
 */
test.describe("T032 · Reflow, cards y filas", () => {
  for (const width of [375, 768, 1024, 1440]) {
    test(`a ${width}px sin cards anidadas, sin desborde y filas de hasta dos líneas`, async ({
      openAs,
    }) => {
      const routes: Array<{ identity: "admin" | "familyless"; path: string; ready: string }> = [
        { identity: "admin", path: "/", ready: "Inicio" },
        { identity: "admin", path: "/family/members", ready: "Familia E2E" },
        { identity: "admin", path: "/settings", ready: "Ajustes" },
        { identity: "familyless", path: "/family/select", ready: "Empecemos por tu familia" },
        { identity: "familyless", path: "/family/create", ready: "Crear familia" },
      ];

      for (const route of routes) {
        const page = await openAs(route.identity, {
          path: route.path,
          context: { viewport: { width, height: 900 } },
        });
        await expect(page.getByRole("heading", { level: 1, name: route.ready })).toBeVisible();
        await expectNoHorizontalScroll(page);
        await expectNoNestedCards(page);
        await expectRowsAtMostTwoLines(page);
      }
    });
  }

  test("texto al 200% a 375px no desborda ni anida cards", async ({ openAs }) => {
    const page = await openAs("admin", {
      path: "/family/members",
      context: { viewport: { width: 375, height: 900 } },
    });
    await expect(page.getByRole("heading", { level: 1, name: "Familia E2E" })).toBeVisible();

    await doubleTextScale(page);
    await expectNoHorizontalScroll(page);
    await expectNoNestedCards(page);

    const home = await openAs("solo", {
      path: "/",
      context: { viewport: { width: 375, height: 900 } },
    });
    await expect(home.getByRole("heading", { level: 1, name: "Inicio" })).toBeVisible();
    await doubleTextScale(home);
    await expectNoHorizontalScroll(home);
    await expectNoNestedCards(home);

    const create = await openAs("familyless", {
      path: "/family/create",
      context: { viewport: { width: 375, height: 900 } },
    });
    await expect(create.getByRole("heading", { level: 1, name: "Crear familia" })).toBeVisible();
    await doubleTextScale(create);
    await expectNoHorizontalScroll(create);
    await expectNoNestedCards(create);
  });

  test("con movimiento reducido a 375px no desborda ni anida cards", async ({ openAs }) => {
    const page = await openAs("solo", {
      path: "/",
      context: { viewport: { width: 375, height: 900 }, reducedMotion: "reduce" },
    });
    await expect(page.getByRole("heading", { level: 1, name: "Inicio" })).toBeVisible();
    await expectNoHorizontalScroll(page);
    await expectNoNestedCards(page);
    await expectRowsAtMostTwoLines(page);

    const motionDisabledMs = await page.evaluate(() => {
      const probe = document.createElement("div");
      probe.style.transitionDuration = "var(--md-sys-motion-duration-medium)";
      document.body.appendChild(probe);
      const duration = getComputedStyle(probe).transitionDuration;
      probe.remove();
      const value = Number.parseFloat(duration);
      return duration.endsWith("ms") ? value : value * 1000;
    });
    expect(motionDisabledMs).toBeLessThanOrEqual(0.01);
  });

  for (const width of [375, 768, 1024, 1440]) {
    test(`zoom 200% (${width}px → ${Math.max(320, Math.round(width / 2))} CSS px) sin desborde`, async ({
      openAs,
    }) => {
      const effectiveWidth = Math.max(320, Math.round(width / 2));
      for (const route of [
        { path: "/", ready: "Inicio" },
        { path: "/family/members", ready: "Familia E2E" },
        { path: "/family/create", ready: "Crear familia" },
      ]) {
        const identity = route.path === "/family/create" ? "familyless" : "admin";
        const page = await openAs(identity, {
          path: route.path,
          context: { viewport: { width: effectiveWidth, height: 700 } },
        });
        await expect(page.getByRole("heading", { level: 1, name: route.ready })).toBeVisible();
        await expectNoHorizontalScroll(page);
        await expectNoNestedCards(page);
      }
    });
  }
});

/**
 * 003 · T049 (web): el wizard de 3 pasos cabe en 375/768/1024/1440.
 */
test.describe("T049 · Wizard responsive", () => {
  for (const width of [375, 768, 1024, 1440]) {
    test(`los tres pasos caben a ${width}px`, async ({ openAs }) => {
      const page = await openAs("familyless", {
        path: "/family/create",
        context: { viewport: { width, height: 900 } },
      });

      await expect(
        page.getByRole("heading", { level: 1, name: "Crear familia" }),
      ).toBeVisible();
      await expectNoHorizontalScroll(page);
      await expectNoNestedCards(page);

      await page.getByLabel("Nombre de la familia").fill(`Familia ${width}`);
      await page.getByRole("button", { name: "Continuar" }).click();
      await expect(
        page.getByRole("heading", { name: "Elige la moneda de la familia" }),
      ).toBeVisible();
      await expectNoHorizontalScroll(page);
      await expectNoNestedCards(page);

      await page.getByRole("button", { name: "Continuar" }).click();
      await expect(page.getByRole("heading", { name: "Tu rol en la familia" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Crear familia" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Atrás" })).toBeVisible();
      await expectNoHorizontalScroll(page);
      await expectNoNestedCards(page);
    });
  }
});
