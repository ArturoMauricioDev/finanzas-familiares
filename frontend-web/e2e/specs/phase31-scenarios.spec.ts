import type { Page } from "@playwright/test";

import { expect, test, type OpenAs } from "../fixtures/test";
import {
  createFamilyViaApi,
  createInvitationViaApi,
  fetchFamilyViaApi,
  joinWithCodeViaApi,
} from "../fixtures/api";
import { actor, API_URL, type Identity, type SessionState } from "../fixtures/seed";

function authHeaders(session: SessionState) {
  return { Authorization: `Bearer ${session.access_token}` };
}

async function openInLocale(
  openAs: OpenAs,
  session: Identity | SessionState,
  locale: "es" | "en",
  path: string,
) {
  if (locale === "es") return openAs(session, { path });
  return openAs(session, {
    path,
    localStorage: { kitho_locale: "en" },
    cookies: [{ name: "kitho_locale", value: "en" }],
  });
}

async function generateInvitationFromDialog(
  page: Page,
  labels: {
    invite: string;
    role: string;
    relationship: string;
    generate: string;
    close: string;
  },
  role: "otro" | "hijo",
  relation?: "tio" | "abuelo" | "sobrina" | "otro",
): Promise<string> {
  await page.getByRole("button", { name: labels.invite, exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await dialog.getByLabel(labels.role).selectOption(role);
  if (relation) {
    await dialog.getByLabel(labels.relationship).selectOption(relation);
  }
  await dialog.getByRole("button", { name: labels.generate }).click();
  await expect(dialog.locator("p.select-all")).toBeVisible();
  const code = (await dialog.locator("p.select-all").innerText()).replace(/[^A-Za-z0-9]/g, "");
  await dialog.getByRole("button", { name: labels.close }).click();
  return code;
}

/**
 * 003 · T033 (web) · Escenarios 2b, 2c y 7 de quickstart.md en español e inglés.
 *
 * La verificación usa el stub de Google y sesiones sembradas; el consentimiento
 * real con Google no se automatiza.
 */
test.describe("T033 · Escenarios 2b, 2c y 7", () => {
  test("2b · Tío y Abuelo se eligen en el segundo nivel, entran como miembros y no piden texto", async ({
    openAs,
    request,
  }) => {
    const admin = await createFamilyViaApi(request, actor(16), {
      nombre: "Familia Roles",
    });
    const memberTio = actor(17);
    const memberAbuelo = actor(18);

    const pageEs = await openAs(admin.session, { path: "/family/members" });
    await expect(
      pageEs.getByRole("heading", { level: 1, name: "Familia Roles" }),
    ).toBeVisible();
    const tioCode = await generateInvitationFromDialog(
      pageEs,
      {
        invite: "Invitar",
        role: "Rol de la persona que invitas",
        relationship: "Vínculo familiar",
        generate: "Generar invitación",
        close: "Cerrar",
      },
      "otro",
      "tio",
    );

    const pageEn = await openInLocale(openAs, admin.session, "en", "/family/members");
    await expect(
      pageEn.getByRole("heading", { level: 1, name: "Familia Roles" }),
    ).toBeVisible();
    const abueloCode = await generateInvitationFromDialog(
      pageEn,
      {
        invite: "Invite",
        role: "Role of the person you invite",
        relationship: "Family relationship",
        generate: "Generate invitation",
        close: "Close",
      },
      "otro",
      "abuelo",
    );

    // Sin campo de texto libre: el vínculo se elige del catálogo en ambos niveles.
    const esDialog = await openAs(admin.session, { path: "/family/members" });
    await esDialog.getByRole("button", { name: "Invitar", exact: true }).click();
    const dialog = esDialog.getByRole("dialog");
    await dialog.getByLabel("Rol de la persona que invitas").selectOption("otro");
    await expect(dialog.getByLabel("Vínculo familiar")).toBeVisible();
    await expect(dialog.getByRole("textbox")).toHaveCount(0);

    const joinEs = await openAs(memberTio, { path: "/invite" });
    await joinEs.getByLabel("Código de invitación").fill(tioCode);
    await joinEs.getByRole("button", { name: "Unirme a la familia" }).click();
    await expect(joinEs).toHaveURL(/\/$/, { timeout: 20_000 });

    const joinEn = await openInLocale(openAs, memberAbuelo, "en", "/invite");
    await expect(joinEn.getByRole("heading", { level: 1, name: "Join with a code" })).toBeVisible();
    await joinEn.getByLabel("Invitation code").fill(abueloCode);
    await joinEn.getByRole("button", { name: "Join the family" }).click();
    await expect(joinEn).toHaveURL(/\/$/, { timeout: 20_000 });
    await expect(joinEn.getByRole("heading", { level: 1, name: "Home" })).toBeVisible();

    const { body } = await fetchFamilyViaApi(request, admin.session);
    expect(body).not.toBeNull();
    const tio = body!.members.find((entry) => entry.user_id === memberTio.user.id);
    const abuelo = body!.members.find((entry) => entry.user_id === memberAbuelo.user.id);
    expect(tio?.role).toBe("member");
    expect(abuelo?.role).toBe("member");
    expect(tio?.rol_familiar).toBe("tio");
    expect(abuelo?.rol_familiar).toBe("abuelo");

    const list = await openInLocale(openAs, admin.session, "en", "/family/members");
    const tioName = memberTio.user.nombre_visualizacion ?? "";
    const abueloName = memberAbuelo.user.nombre_visualizacion ?? "";
    await expect(list.locator("li").filter({ hasText: tioName })).toContainText("Uncle");
    await expect(list.locator("li").filter({ hasText: abueloName })).toContainText("Grandfather");

    // El campo histórico `parentesco` se ignora y no se persiste (contrato vigente).
    const legacy = await request.post(`${API_URL}/api/v1/families/me/invitations`, {
      headers: authHeaders(admin.session),
      data: { rol_familiar: "tio", parentesco: "Cuñada" },
    });
    expect(legacy.status()).toBe(201);
    const legacyBody = await legacy.json();
    expect(legacyBody.rol_familiar).toBe("tio");
    expect(legacyBody.parentesco).toBeUndefined();
  });

  test("2c · Otro exige Vínculo familiar, lo oculta al cambiar a Hijo y no envía parentesco", async ({
    openAs,
    request,
  }) => {
    const admin = await createFamilyViaApi(request, actor(19), {
      nombre: "Familia Vínculo E2E",
    });
    const session = admin.session;

    const page = await openAs(session, { path: "/family/members" });
    await expect(
      page.getByRole("heading", { level: 1, name: "Familia Vínculo E2E" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Invitar", exact: true }).click();
    let dialog = page.getByRole("dialog");
    await dialog.getByLabel("Rol de la persona que invitas").selectOption("otro");
    const relation = dialog.getByLabel("Vínculo familiar");
    await expect(relation).toBeVisible();
    await relation.focus();
    await expect(relation).toBeFocused();

    await dialog.getByRole("button", { name: "Generar invitación" }).click();
    await expect(dialog.getByText("Elige el vínculo familiar para continuar.")).toBeVisible();
    await expect(dialog.locator("p.select-all")).toHaveCount(0);

    await relation.selectOption("otro");
    await dialog.getByRole("button", { name: "Generar invitación" }).click();
    await expect(dialog.getByText("Invitación para: Otro")).toBeVisible();
    await expect(dialog.locator("p.select-all")).toBeVisible();
    await dialog.getByRole("button", { name: "Cerrar" }).click();

    await page.getByRole("button", { name: "Invitar", exact: true }).click();
    dialog = page.getByRole("dialog");
    await dialog.getByLabel("Rol de la persona que invitas").selectOption("otro");
    await expect(dialog.getByLabel("Vínculo familiar")).toBeVisible();
    await dialog.getByLabel("Rol de la persona que invitas").selectOption("hijo");
    await expect(dialog.getByLabel("Vínculo familiar")).toHaveCount(0);

    const payloadPromise = page.waitForRequest(
      (req) =>
        req.method() === "POST" && req.url().endsWith("/api/v1/families/me/invitations"),
    );
    await dialog.getByRole("button", { name: "Generar invitación" }).click();
    const payload = (await payloadPromise).postDataJSON() as Record<string, unknown>;
    expect(payload).toEqual({ rol_familiar: "hijo" });
    await dialog.getByRole("button", { name: "Cerrar" }).click();

    const pageEn = await openInLocale(openAs, session, "en", "/family/members");
    await expect(
      pageEn.getByRole("heading", { level: 1, name: "Familia Vínculo E2E" }),
    ).toBeVisible();
    await pageEn.getByRole("button", { name: "Invite", exact: true }).click();
    const dialogEn = pageEn.getByRole("dialog");
    await dialogEn.getByLabel("Role of the person you invite").selectOption("otro");
    const relationEn = dialogEn.getByLabel("Family relationship");
    await expect(relationEn).toBeVisible();
    await dialogEn.getByRole("button", { name: "Generate invitation" }).click();
    await expect(dialogEn.getByText("Choose the relationship to continue.")).toBeVisible();
    await relationEn.selectOption("otro");
    await dialogEn.getByRole("button", { name: "Generate invitation" }).click();
    await expect(dialogEn.getByText("Invitation for: Other")).toBeVisible();
    await dialogEn.getByLabel("Role of the person you invite").selectOption("hijo");
    await expect(dialogEn.getByLabel("Family relationship")).toHaveCount(0);
  });

  test("7 · Copy cálido en español e inglés sin claves crudas", async ({ openAs }) => {
    for (const locale of ["es", "en"] as const) {
      const es = locale === "es";

      const familyless = await openInLocale(openAs, "familyless", locale, "/family/select");
      await expect(
        familyless.getByRole("heading", {
          level: 1,
          name: es ? "Empecemos por tu familia" : "Start with your family",
        }),
      ).toBeVisible();
      await expect(
        familyless.getByRole("link", { name: es ? "Crear mi familia" : "Create my family" }),
      ).toBeVisible();
      await expect(familyless.getByText(/Crear grupo|Create group/i)).toHaveCount(0);

      const create = await openInLocale(openAs, "familyless", locale, "/family/create");
      await expect(
        create.getByRole("heading", { level: 1, name: es ? "Crear familia" : "Create family" }),
      ).toBeVisible();
      await expect(create.getByText(/Crear grupo|Create group/i)).toHaveCount(0);
      await create
        .getByLabel(es ? "Nombre de la familia" : "Family name")
        .fill("Familia Copy");
      await create.getByRole("button", { name: es ? "Continuar" : "Continue" }).click();
      await expect(
        create.getByRole("heading", {
          name: es ? "Elige la moneda de la familia" : "Choose the family currency",
        }),
      ).toBeVisible();
      await create.getByRole("button", { name: es ? "Continuar" : "Continue" }).click();
      await expect(
        create.getByRole("heading", {
          name: es ? "Tu rol en la familia" : "Your role in the family",
        }),
      ).toBeVisible();
      await expect(
        create.getByRole("button", { name: es ? "Crear familia" : "Create family" }),
      ).toBeVisible();

      const home = await openInLocale(openAs, "solo", locale, "/");
      await expect(
        home.getByRole("heading", { level: 1, name: es ? "Inicio" : "Home" }),
      ).toBeVisible();
      await expect(
        home.getByText(
          es ? "Agregar integrantes a tu familia" : "Add members to your family",
          { exact: true },
        ),
      ).toBeVisible();
      await expect(home.getByText(/Invita a tu familia|Invite your family/i)).toHaveCount(0);
    }
  });
});

/**
 * 003 · Escenarios 13 y 14 de quickstart.md (parte web).
 */
test.describe("Escenario 13 · Puesta en marcha", () => {
  test("con un paso pendiente permanece visible pasados 30 s", async ({ openAs }) => {
    const page = await openAs("solo", {});
    await page.clock.install();
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: "Inicio" })).toBeVisible();
    await expect(
      page.getByRole("heading", { level: 2, name: "Puesta en marcha", exact: true }),
    ).toBeVisible();
    await expect(page.getByText("Agregar integrantes a tu familia")).toBeVisible();
    await expect(page.getByText("2 de 3 pasos completados")).toBeVisible();

    await page.clock.fastForward(35_000);
    await expect(
      page.getByRole("heading", { level: 2, name: "Puesta en marcha", exact: true }),
    ).toBeVisible();
  });

  test("con los tres pasos completos se auto-oculta a los 30 s, marca vista y se rearma al quedar 1", async ({
    openAs,
    request,
  }) => {
    const admin = await createFamilyViaApi(request, actor(20), {
      nombre: "Familia Puesta en Marcha",
    });
    const member = actor(21);
    const invitation = await createInvitationViaApi(request, admin.session, {
      rol_familiar: "hijo",
    });
    const memberSession = await joinWithCodeViaApi(request, member, invitation.codigo);

    const setupHeading = (target: Page) =>
      target.getByRole("heading", { level: 2, name: "Puesta en marcha", exact: true });

    const page = await openAs(admin.session, {});
    await page.clock.install();
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: "Inicio" })).toBeVisible();
    await expect(setupHeading(page)).toBeVisible();
    await expect(page.getByText("3 de 3 pasos completados")).toBeVisible();

    await page.clock.fastForward(29_000);
    await expect(setupHeading(page)).toBeVisible();
    await page.clock.fastForward(2_000);
    await expect(setupHeading(page)).toHaveCount(0);

    const marked = await fetchFamilyViaApi(request, admin.session);
    expect(marked.body?.puesta_en_marcha_vista).toBe(true);

    // La marca es por persona: la otra cuenta de la misma familia aún la ve.
    const memberPage = await openInLocale(openAs, memberSession, "es", "/");
    await expect(memberPage.getByRole("heading", { level: 1, name: "Inicio" })).toBeVisible();
    await expect(setupHeading(memberPage)).toBeVisible();

    const revisited = await openAs(admin.session, { path: "/" });
    await expect(revisited.getByRole("heading", { level: 1, name: "Inicio" })).toBeVisible();
    await expect(setupHeading(revisited)).toHaveCount(0);

    const remove = await request.delete(
      `${API_URL}/api/v1/families/me/members/${memberSession.user.id}`,
      { headers: authHeaders(admin.session) },
    );
    expect(remove.status()).toBe(200);

    const rearmed = await fetchFamilyViaApi(request, admin.session);
    expect(rearmed.body?.member_count).toBe(1);
    expect(rearmed.body?.puesta_en_marcha_vista).toBe(false);

    const afterRemove = await openAs(admin.session, { path: "/" });
    await expect(afterRemove.getByRole("heading", { level: 1, name: "Inicio" })).toBeVisible();
    await expect(setupHeading(afterRemove)).toBeVisible();
    await expect(afterRemove.getByText("Agregar integrantes a tu familia")).toBeVisible();
  });

  test("si falla la marca (sin conexión) la tarjeta se vuelve a mostrar al recuperar la red", async ({
    openAs,
    request,
  }) => {
    const admin = await createFamilyViaApi(request, actor(22), {
      nombre: "Familia Sin Red",
    });
    const member = actor(23);
    const invitation = await createInvitationViaApi(request, admin.session, {
      rol_familiar: "hijo",
    });
    await joinWithCodeViaApi(request, member, invitation.codigo);

    const setupHeading = (target: Page) =>
      target.getByRole("heading", { level: 2, name: "Puesta en marcha", exact: true });

    const offline = await openAs(admin.session, {});
    await offline.route("**/puesta-en-marcha/seen", (route) => route.abort());
    await offline.clock.install();
    await offline.goto("/");
    await expect(setupHeading(offline)).toBeVisible();
    await offline.clock.fastForward(32_000);
    await expect(setupHeading(offline)).toHaveCount(0);

    const stillUnseen = await fetchFamilyViaApi(request, admin.session);
    expect(stillUnseen.body?.puesta_en_marcha_vista).toBe(false);

    const online = await openAs(admin.session, { path: "/" });
    await expect(online.getByRole("heading", { level: 1, name: "Inicio" })).toBeVisible();
    await expect(setupHeading(online)).toBeVisible();
  });
});

test.describe("Escenario 14 · Alineación del bloque Invitaciones", () => {
  test("título, insignia y X quedan centrados en una línea a 320/375/768/1024/1440", async ({
    openAs,
    request,
  }) => {
    const admin = await createFamilyViaApi(request, actor(11), {
      nombre: "Familia Invitaciones",
    });
    await createInvitationViaApi(request, admin.session, { rol_familiar: "hijo" });

    for (const width of [320, 375, 768, 1024, 1440]) {
      const page = await openAs(admin.session, {
        path: "/family/members",
        context: { viewport: { width, height: 900 } },
      });
      await expect(
        page.getByRole("heading", { level: 1, name: "Familia Invitaciones" }),
      ).toBeVisible();

      const invitations = page
        .locator("section")
        .filter({ has: page.getByRole("heading", { name: "Invitaciones" }) });
      const title = invitations.getByText("Código de invitación", { exact: true }).first();
      const badge = invitations.getByText("Activa", { exact: true }).first();
      const cancel = invitations.getByRole("button", { name: "Cancelar invitación" }).first();

      await expect(title).toBeVisible();
      await expect(badge).toBeVisible();
      await expect(cancel).toBeVisible();

      const [titleBox, badgeBox, cancelBox] = await Promise.all([
        title.boundingBox(),
        badge.boundingBox(),
        cancel.boundingBox(),
      ]);
      expect(titleBox).not.toBeNull();
      expect(badgeBox).not.toBeNull();
      expect(cancelBox).not.toBeNull();

      const center = (box: { y: number; height: number }) => box.y + box.height / 2;
      expect(
        Math.abs(center(titleBox!) - center(badgeBox!)),
        `título e insignia centrados a ${width}px`,
      ).toBeLessThanOrEqual(2);
      expect(
        Math.abs(center(titleBox!) - center(cancelBox!)),
        `título y X centrados a ${width}px`,
      ).toBeLessThanOrEqual(2);

      const titleStyle = await title.evaluate((element) => {
        const style = getComputedStyle(element);
        return {
          whiteSpace: style.whiteSpace,
          overflow: style.overflow,
          textOverflow: style.textOverflow,
        };
      });
      expect(titleStyle).toEqual({
        whiteSpace: "nowrap",
        overflow: "hidden",
        textOverflow: "ellipsis",
      });

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(1);
    }
  });

  test("el resto de usos de Badge sigue visible en Home", async ({ openAs }) => {
    const page = await openAs("solo", { path: "/" });
    await expect(page.getByRole("heading", { level: 1, name: "Inicio" })).toBeVisible();
    await expect(page.getByText("Integrantes: 1", { exact: true })).toBeVisible();
    await expect(page.getByText("Moneda: MXN", { exact: true })).toBeVisible();
    await expect(page.getByText("Pendiente", { exact: true })).toBeVisible();
  });
});
