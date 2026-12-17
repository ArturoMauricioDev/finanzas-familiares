# UX Gate — Ciclo de vida de la familia (B2 ampliado)

**Feature**: [spec.md](./spec.md) · **Plan**: [plan.md](./plan.md) · **Actualizado**: 2026-12-16
**Referencia**: `.opencode/skills/kitho-ux/SKILL.md`, `docs/ux-playbook.md`
**Pantallas alcanzadas**: Miembros (roles tío/abuelo/otro, vínculo condicional, generar y mostrar
código), Unirse con código, Elegir familia, Crear familia, Home. Login y perfil vienen de B1 y se
revisan como regresión.

## 1. Objetivo y jerarquía

- [x] Objetivo del usuario en una frase: invitar a alguien declarando su rol (incluidos tío,
      abuelo u otro), o entrar con un código y quedar con el rol que te dieron.
- [x] Se cumple en <10 s desde que abre la pantalla: **sí** (invitar: un selector + un botón;
      unirse: un campo + un botón).
- [x] Acción primaria (una sola): "Generar invitación" (Miembros) · "Unirme a la familia" (unirse) ·
      "Crear familia" (elección y creación).
- [x] Acciones secundarias: "Volver a selección de grupo", "Reintentar", copiar/compartir código.
- [x] Acciones destructivas: ninguna en este corte. Expulsar/abandonar/eliminar familia
      permanecen en D y ya tienen confirmación que nombra el objeto.
- [x] Copy cálido: **Crear familia** (no "crear grupo") y **Agregar integrantes a tu familia** (no
      "Invita a tu familia").

## 2. Estados (marcar implementado o justificar omisión)

| Estado | Cubierto | Nota |
| --- | --- | --- |
| Carga inicial | ☑ | `Loading` con `role="status"` / `accessibilityLiveRegion` |
| Carga de acción (control, no pantalla) | ☑ | Botón con `loading` y deshabilitado |
| Vacío (con CTA) | ☑ | Sin código activo: explica y ofrece generar (FR-027) |
| Error de carga + reintentar | ☑ | `ErrorMessage` con acción; conserva lo último bueno |
| Error de acción local | ☑ | Error de código junto al campo, no en banner lejano |
| Sin permiso (explicado) | ☑ | No admin: línea que dice quién puede invitar y por qué (FR-015) |
| Éxito local | ☑ | Código generado junto al control; estado "Activo" visible |
| Offline / timeout | ☑ | Mensaje distinto del error de servidor + reintentar |
| Campo condicional (vínculo) | ☑ | Visible y obligatorio solo con rol **Otro**; oculto sin residuo con el resto; error local y anunciado si falta (FR-031) |

## 3. Copy e i18n

- [x] Español e inglés completos; claves nuevas/actualizadas en `shared/i18n/{es,en}.json`
      (`family.inviteRoleLabel`, `inviteRoleHint`, `invitationFor`, `invitationExpires`,
      `invitationExpiresOne`, `inviteKinshipLabel`, `inviteKinshipHint`,
      `inviteKinshipRequired`, `family.createFamily`, `dashboard.checkInvite`).
- [x] Sin jerga de modelo: se usa "Rol de la persona que invitas" y los valores Padre/Madre/Hijo/
      Hija/Tío/Abuelo/Otro; el campo se llama **Vínculo familiar**; nunca `rol_familiar`,
      `rol_permiso` ni `parentesco` como etiqueta visible.
- [x] Consecuencias antes de la acción: el selector explica que padre/madre administran y el resto
      son miembros.
- [x] Copy cálido: **Crear familia** (no "crear grupo") y **Agregar integrantes a tu familia** (no
      "Invita a tu familia").
- [x] Fechas y números con el locale activo: caducidad del código formateada (FR-025).
- [x] Términos consistentes con `specs/002-ui-styles-and-views/spec.md` y `copy-deck-b.md`.

## 4. Accesibilidad (AA)

- [x] Foco visible en todos los interactivos.
- [x] Recorrido completo por teclado; `Esc` cierra diálogos.
- [x] Etiqueta accesible en controles sin texto visible; iconos `aria-hidden`.
- [x] Live region en carga/éxito/error (`role="status"`/`alert`, `accessibilityLiveRegion`).
- [x] Estado seleccionado expuesto en el selector de rol (FR-023).
- [x] Campo **Vínculo familiar** con etiqueta asociada, `aria-required`/`accessibilityState` cuando
      el rol es **Otro**, foco visible y error local anunciado; al ocultarse no deja foco atrapado
      (FR-031).
- [x] Contraste 4.5:1 texto / 3:1 UI y foco con pares `on*`/`*Container` (FR-022).
- [x] Touch ≥ 44 y objetivos no solapados.
- [x] Reduced motion respetado.
- [ ] Zoom 200% y texto grande sin recorte (FR-024). **Parcial web (2026-12-16)**: Playwright
      duplica la escala tipográfica a 375 px y simula el zoom al 200 % reduciendo el viewport
      efectivo en 375/768/1024/1440; no hay scroll horizontal. Sigue pendiente el zoom real del
      navegador y la comprobación visual en iOS/Android con texto grande.

## 5. Sistema visual

- [x] Cero colores, spacing o tipografía fuera de tokens (FR-019).
- [x] Componentes reutilizados de `components/ui` (`Select`, `Field`, `Button`, `Card`,
      `InlineBanner`); sin duplicados.
- [x] Sin temas, paletas ni fuentes paralelas.
- [ ] Responsive verificado: 375 / 768 / 1024 / 1440 (web) e iOS/Android (móvil) (FR-028).
      **Parcial web (2026-12-16)**: `responsive.spec.ts` verifica los cuatro anchos en Home,
      Miembros, Ajustes, Elegir, Crear y el wizard, sin scroll horizontal ni cards anidadas. Sigue
      pendiente iOS/Android con dispositivo/emulador.
- [x] Sin cards dentro de cards ni más de 2 líneas por fila en la lista de integrantes (revisión de
      estructura; **web automatizada el 2026-12-16** con `expectNoNestedCards` y
      `expectRowsAtMostTwoLines`; móvil sigue pendiente).

## 6. Métricas

- [x] Eventos sin PII: `invite_generated`, `invite_shared`, `family_joined`,
      `error_shown`, `error_retry` (`specs/003-ux-audit/metrics.md`).
- [x] Métrica de éxito: 100% de uniones con el rol declarado (SC-003/SC-004).
- [x] Prueba con 5 personas si cambia el Día 1: sí, ronda 1 de `usability-test.md`.

## 7. Veredicto

- [x] Aprobado para implementar
- [ ] Aprobado con observaciones
- [ ] Rechazado

## 8. Crear familia (wizard) — *(US5, implementado 2026-11-25)*

- [x] Objetivo: crear la familia en tres pasos entendiendo consecuencias
- [x] Acción primaria por paso: "Continuar" (1–2) y "Crear familia" (3)
- [x] Secundarias: "Atrás" (sin pérdida), "Salir" (confirmación que nombre el objeto)
- [x] Estados: carga inicial (detección), carga de acción, error de carga (selección manual), error
      local por paso, éxito, offline/timeout; vacío y sin permiso n/a justificados
- [x] Progreso anunciado ("Paso n de 3"), `aria-current`/estado y foco al encabezado del paso
- [x] Copy es/en; sin jerga; consecuencia de la moneda antes del control
- [x] Tokens-only; `Stepper` en `components/ui`; sin cards dentro de cards
- [ ] Métricas: entrada (paso 1), éxito (`family_created`), abandono por paso (sin PII) —
      **diferido**: la instrumentación (Umami) sigue pendiente a nivel global (`audit.md` §5)

**Re-verificado tras el wizard (2026-11-25)**: `zustand` 5.1.0 añadido en web y móvil; `Stepper`
reutilizado de `components/ui`; borrador persistido (`kitho_family_draft`) con `skipHydration` y
rehidratación en el cliente. Web 143 tests y móvil 147 en verde; typecheck y lint sin errores (5
warnings previos de `set-state-in-effect` en móvil); `jest-axe` sin violaciones en los tres pasos;
`check-shared` sincronizado, `check-ui` 109 archivos y `check-contrast` 38 pares en verde.

**Referencia automatizada (2026-11-19)**: backend 55 passed / 2 skipped; web 127 tests; móvil 128
tests; typecheck y lint sin errores (5 warnings previos de `set-state-in-effect` en móvil);
`check-ui` 105 archivos; `check-shared` sincronizado; migración `005` aplicada y revertida;
`jest-axe` sin violaciones en selección de familia, unirse y Miembros (admin).

**Re-verificado tras el cambio de roles (2026-11-20)**: enum ampliado a tío/abuelo/otro con
migración `006` aplicada y revertida en `upgrade`; validación condicional del vínculo cubierta por
pruebas de backend (`422` y persistencia); `jest-axe` sin violaciones con el campo de vínculo
visible; `check-shared` sincronizado, `check-ui` 107 archivos y `check-contrast` 38 pares en verde;
web 130 tests y móvil 131 tests. **Web automatizada el 2026-12-16**: los escenarios 2b, 2c y 7 se
recorren en español e inglés con Playwright y sesiones sembradas (`phase31-scenarios.spec.ts`); el
consentimiento real de Google y el recorrido en móvil siguen siendo manuales (T033).

**Abierto, no bloquea el código**: T032 y T049 (responsive 375/768/1024/1440, zoom 200%,
iOS/Android) y T033 (consentimiento real de Google y móvil) quedan pendientes porque este entorno no
tiene dispositivos. La parte web de las tres está automatizada y registrada en `audit.md` §8.

**Cobertura web automatizada (2026-11-26)**: la suite Playwright (`frontend-web/e2e`, `pnpm test:e2e`)
verifica en Chromium los breakpoints 320/375/599/600/768/839/840/1024/1440 px sin scroll horizontal y
con la navegación correcta, la matriz de estados, la puerta de entrada, tema/idioma, invitación,
moneda, ciclo de vida de la familia, sesión expirada, `axe` (WCAG A/AA) en Login/Miembros/Ajustes/
Inicio/unirse/crear familia/diálogo, teclado (salto al contenido, Escape y foco, wizard, radios),
bundle sin Recharts y Lighthouse de accesibilidad. Sigue siendo **manual**: móvil iOS/Android
(Maestro), VoiceOver/TalkBack y Accessibility Scanner, zoom real al 200 % y la comparación visual del
botón oficial de Google.

**Ampliación web (2026-12-16)**: se suman T032 (375/768/1024/1440, texto al 200 %, zoom equivalente,
movimiento reducido, cards no anidadas y filas de hasta dos líneas), T049 (tres pasos del wizard en
los cuatro anchos), T033 (escenarios 2b, 2c y 7 en es/en con stub de Google) y los escenarios 13/14
(auto-ocultado a 30 s, rearme, marca independiente por persona, fallo de marca sin conexión y
alineación de `InviteCode` a 320/375/768/1024/1440). En la pasada completa, la suite E2E queda en
**128 passed, 2 skipped y 5 fallos previos ajenos a este corte** (offline de movimientos, nav móvil
con 3 pestañas, desborde de 2 px en Movimientos a 320 px y dos estados de invitación obsoletos);
detalle y alcance en `audit.md` §8.

**Observaciones abiertas**: enlace visible a privacidad/términos (UX-02.2). La jerarquía de la
pantalla de elegir familia ya está decidida (contextual, FR-029/FR-030) y se verifica en la ronda 1.

## 10. Enmienda 2026-12-01 — cancelar invitación, orden y fila única

- [x] **Cancelar invitación (FR-052/FR-055)**: en web, cada código pendiente muestra una X con
      etiqueta accesible "Cancelar invitación"; en móvil no hay X y la cancelación es el tercer botón
      **Eliminar código** de la tarjeta. En ambos casos la confirmación nombra el rol ("¿Eliminar el
      código para Abuela?") y explica que el código dejará de funcionar. En móvil los tres botones de
      la invitación (Copiar, Compartir, Eliminar código) van **apilados a ancho completo y
      centrados**. Estados: carga en el control, éxito anunciado junto a la tarjeta y error con
      reintento. Una invitación usada/caducada ya no aparece en la lista, así que no ofrece la acción.
      *(Sustituido el 2026-12-16: móvil vuelve a la X en la cabecera; ver §14.)*
- [x] **Orden por rol (FR-053)**: Integrantes sale padre → madre → hijo/hija → abuelo/abuela →
      tío/tía → sobrino/sobrina → otro → sin rol; empate alfabético con `Intl.Collator` del locale
      activo.
- [x] **Fila única web y móvil (FR-054/FR-028)**: en móvil, sin `flexWrap`, identidad `flex:1,
      minWidth:0` con nombre y rol en una línea (`ellipsizeMode="tail"`) y acciones `flexShrink:0`; en
      web, `<li>` en fila a todos los anchos (sin `flex-col`/`sm:flex-row`), identidad `min-w-0
      flex-1`, nombre y rol `truncate` y acciones `shrink-0 flex-nowrap`. En móvil la X y la flecha
      quedan agrupadas y pegadas a la derecha (`gap` mínimo, `justifyContent: flex-end`). Un nombre
      largo no empuja el lápiz, la flecha ni la X a una segunda fila a 320–1440 px.
- [x] **Modal centrado web (FR-027)**: `Dialog` añade `m-auto` (el preflight de Tailwind anula el
      centrado nativo de `<dialog>`) y `max-h` con scroll interno; prueba Playwright a 768/1024/1440.
- [x] **i18n es/en** (`family.cancelInvitation*` para web; `family.deleteInvitationCode*` para móvil;
      `errors.details.invitationCodeRevoked`, `invitationNotCancellable`, `invitationNotFound`)
      regenerado con `scripts/generate-shared.mjs`.
- [x] **Verificación automatizada**: backend 144 passed / 2 skipped (incluye `204`, idempotencia,
      `403`, `404`, `409`, listado sin revocadas y unión con revocada); web 208 passed con 1 fallo
      **previo y ajeno** (`movement-edit.test.tsx`, spec 004, falla igual con los cambios revertidos);
      móvil 209 passed; typecheck y lint sin errores (19 warnings previos de `set-state-in-effect`
      en móvil); `check-shared` sincronizado, `check-ui` 139 archivos y `check-contrast` 38 pares en
      verde; migración `010` aplicada en el contenedor.
- [ ] **Playwright de centrado**: prueba escrita en `e2e/specs/states.spec.ts`; pendiente de
      ejecutarse porque este entorno no levanta la app web con navegador.

## 11. Enmienda 2026-12-15 — límites gratuitos y administración

- [x] **Límite de integrantes (FR-056)**: máximo 5 integrantes activos. Botón Invitar deshabilitado
      con 5 y copy `family.membersSubtitle` / `family.inviteFullHint` actualizado a 5; backend
      rechaza invitaciones y uniones por encima de 5.
- [x] **Límite de administradores (FR-057)**: máximo 2 administradores activos. Promover se
      deshabilita con 2 administradores y el backend responde `400`; invitaciones padre/madre se
      bloquean con 2 administradores con aviso local.
- [x] **Roles fijos y reglas de administración (FR-058/FR-059)**: `rol_familiar` no cambia al
      promover ni revocar; padre/madre son admin automáticos y permanentes; cualquier admin con cupo
      puede promover; solo un admin padre/madre puede revocar a un admin promovido no padre/madre;
      revocar usa flecha descendente, confirmación que nombra a la persona y se oculta si no aplica.
- [x] **Reasignación y grandfathering (FR-060)**: si queda 0 administradores se promueve al
      integrante activo más antiguo; si queda ≥1 no se toca nada. Familias heredadas por encima de
      límites se conservan sin bajas/degradaciones automáticas y bloquean invitaciones/uniones/
      promociones.
- [x] **Placeholder de perfil (FR-061)**: `profile.displayNamePlaceholder` exactamente `ana` en es/en.
- [x] **Fila móvil de integrantes**: acciones agrupadas y pegadas a la derecha (`gap` mínimo,
      `marginLeft: auto`), sin `flexWrap`; nunca una segunda fila ni desborde con nombre largo.
- [x] **Copy es/en y errores**: claves nuevas de revocación, límite de administradores y detalles de
      error regeneradas con `scripts/generate-shared.mjs`; `check-shared` en verde.
- [x] **Verificación automatizada**: backend `pytest -q` 157 passed / 2 skipped; web y móvil
      typecheck y lint sin errores (solo warnings previos de `set-state-in-effect` en móvil);
      `check-contrast` 38 pares y `check-ui` 139 archivos en verde.

## 12. Enmienda 2026-12-15 — refresco automático de Familia (FR-062, UX-10)

- [x] **Revalidación automática**: web revalida `getFamily` y, para administradores,
      `listInvitations` mientras la pestaña está visible y al recuperar foco; móvil lo hace con
      `AppState.currentState === "active"` y al volver a primer plano. Intervalo de 5 s.
- [x] **Sin parpadeo ni ruido**: la revalidación silenciosa no activa la carga inicial ni reemplaza
      el contenido por errores transitorios; los errores 401/403 de familia mantienen el manejo de
      sesión existente.
- [x] **Invitación aceptada**: al desaparecer un código del listado pendiente se retira también del
      diálogo de invitación y se cierra cualquier confirmación de cancelación asociada; la lista de
      integrantes se actualiza con la persona nueva.
- [x] **Pruebas**: flujos web y móvil simulan el tick de refresco y verifican que el código aceptado
      desaparece y aparece el nuevo integrante sin recargar.

## 13. Enmienda 2026-12-16 — actualización híbrida WebSocket + REST (FR-062...FR-065)

- [x] **Señal, no datos**: el WebSocket `/api/v1/ws/family` solo transporta `auth`, `ping`/`pong`,
      `ready` e invalidaciones `family.changed` / `invitations.changed` con `family_id`. Ningún
      integrante, código, rol ni permiso viaja por el socket; REST sigue siendo la única fuente de
      verdad y no se duplican reglas en cliente.
- [x] **Seguridad**: token en el primer mensaje (≤5 s), nunca en URL ni logs; `Origin` validado si
      existe; cierres `4400`/`4401`/`4403`/`4408` (`1008` origen) y expiración de conexión con
      `4401`; aislamiento estricto por familia.
- [x] **Sin polling de 5 s**: con el socket abierto no hay intervalos de 5 s. Sin socket abierto se
      mantiene un respaldo REST cada 30 s y se reintenta con backoff 1, 2, 4, 8, 16 y máximo 30 s con
      jitter, reiniciado en `ready`.
- [x] **Ciclo de vida**: heartbeat `ping`/`pong` (25 s / 10 s); al ocultar pestaña o pasar a segundo
      plano se cierra el socket y se detienen refrescos; al volver se refresca una vez y se reconecta;
      al recibir `ready` se refresca una vez.
- [x] **Robustez de UI**: las invalidaciones se agrupan (~200 ms), no se solapan peticiones
      concurrentes duplicadas, un contador de generación ignora sockets obsoletos y la revalidación
      de fondo conserva la matriz de estados existente (sin carga inicial ni errores transitorios).
- [x] **Reconciliación**: `4401` intenta refrescar la sesión una vez y reconecta; `4403` sigue el
      flujo de sesión/familia existente sin bucle. Expulsión/salida/eliminación notifican antes del
      cierre `4403`.
- [x] **Paridad web/móvil**: mismo protocolo, URL derivada de `NEXT_PUBLIC_API_URL` /
      `EXPO_PUBLIC_API_URL` (`http→ws`, `https→wss`), mismos códigos de cierre y mismo respaldo.
      Móvil resuelve el token de forma asíncrona y usa `AppState`; web usa visibilidad/foco.
- [x] **Cero cambios visuales**: sin tokens nuevos, sin copy/i18n nuevo, sin estados visuales
      nuevos; sin migraciones ni dependencias.
- [x] **Pruebas**: backend `test_realtime.py` (22 pruebas); web y móvil `realtime.test.tsx` (6 cada
      uno) y `flows.test.tsx` (42 y 35) con socket simulado y verificación de respaldo 30000 sin 5000.
- [x] **Verificación automatizada**: backend `pytest -q` 179 passed / 2 skipped; typecheck y lint en
      verde en web y móvil (solo warnings previos de `set-state-in-effect` en móvil); `check-shared`,
      `check-contrast`, `check-ui` y `git diff --check` en verde.

## 14. Enmienda 2026-12-16 — bajas de administradores y X móvil (FR-050, FR-052, FR-055)

- [x] **Expulsar solo miembros normales**: las filas de administradores no muestran **Expulsar** en
      web ni en móvil; el backend responde `400` si se intenta. La salida del administrador es
      **Abandonar familia**, con reasignación automática si queda sin administradores.
- [x] **Copy de error**: `errors.details.adminCannotRemoveAdmin` en español e inglés, sin jerga de
      modelo, y regeneración de los mensajes compartidos.
- [x] **X en móvil**: `InviteCode` muestra la X en la cabecera (touch ≥44, nombre accesible), conserva
      Copiar y Compartir apilados y elimina el botón inferior **Eliminar código**. Web mantiene la X.
- [x] **Confirmación**: tanto en web como en móvil la X abre el diálogo que nombra el rol; la acción
      no borra directamente y cubre carga, éxito, error, sin permiso, offline y usada/caducada.
- [x] **Pruebas**: backend rechaza la baja de administradores y acepta la de miembros; flujos web y
      móvil no muestran **Expulsar** para administradores; `invite-code.test.tsx` usa la X; flujo
      móvil simula `invitations.changed` y retira la tarjeta sin esperar 30 s.

## 15. Enmienda 2026-12-16 — tarjeta "Puesta en marcha" y alineación de Invitaciones

- [x] **Mostrar/auto-ocultar**: la tarjeta se ve mientras falte un paso; con los tres completos se
      muestra una sola vez y se oculta a los 30 s con animación, respetando el movimiento reducido
      (FR-066, SC-026).
- [x] **Persistencia y rearme**: la marca es por persona y familia (`memberships.puesta_en_marcha_vista`),
      se fija al primer render con los tres completos y se rearma al caer a 1 integrante activo
      (FR-067...FR-069).
- [x] **Estados**: carga de familia, error con reintento, sin conexión (la marca no se persiste y se
      reintenta) y éxito local; la tarjeta nunca convive con un estado de carga permanente.
- [x] **Alineación**: en `InviteCode` (web y móvil) el título, la insignia y la X quedan centrados en
      una sola línea; el `Badge` global no cambia y el título se trunca antes de romper la línea
      (FR-070, SC-027).
- [x] **Accesibilidad**: contraste por tokens, touch ≥44 en la X, `jest-axe` sin violaciones, zoom 200%
      y movimiento reducido en la salida (FR-022/FR-024).
- [x] **Pruebas**: backend (valor por defecto `false`, `seen` idempotente, rearme) y web/móvil
      (auto-ocultado a los 30 s, no reaparición y alineación del encabezado). En móvil no hay
      `jest-axe` instalado: la cabecera se cubre con aserciones de props/estilos y regresión del
      `Badge`; web cubre `jest-axe`.
- [x] **E2E web (2026-12-16)**: `phase31-scenarios.spec.ts` recorre los escenarios 13 y 14 con
      reloj de Playwright (visible a 29 s, oculta a 31 s), rearme al quedar 1 integrante, marca
      independiente por persona, fallo de `seen` sin conexión, y alineación/truncado de `InviteCode`
      a 320/375/768/1024/1440. En móvil sigue siendo manual/dispositivo.

## 16. Enmienda 2026-12-17 — reaparición en Home abierto y copy del tercer paso

- [ ] **Rearme visible sin recargar (FR-068)**: con Home abierto y la tarjeta ya autoocultada, al
      volver a la familia de 1 integrante activo se revalida la familia (foco/visibilidad/`AppState`
      o `family.changed`), se reinicia el ocultado local y la tarjeta reaparece sin recargar.
- [ ] **Ciclo completo**: al recompletar los tres pasos la tarjeta se muestra una vez más durante
      30 s, se vuelve a marcar como vista y no se duplica la llamada `seen`; con movimiento reducido
      la salida sigue siendo inmediata.
- [ ] **Copy del tercer paso (FR-071)**: pendiente **Agregar integrantes a tu familia** / **Add
      members to your family**; completo **Integrantes agregados** / **Members added**, sin conteo.
- [ ] **Estados y accesibilidad**: la revalidación es silenciosa (sin carga inicial ni errores
      transitorios); la tarjeta mantiene live regions, foco y contraste por tokens (FR-018, FR-022).
- [ ] **Pruebas**: flujos web y móvil cubren reaparición en Home abierto, re-marcado y ambos copys
      en español e inglés; `check-shared` sincronizado y backend sin cambios.
