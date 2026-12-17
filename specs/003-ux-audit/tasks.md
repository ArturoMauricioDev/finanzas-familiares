---

description: "Task list — Ciclo de vida de la familia (B2 ampliado + entrada protegida)"
---

# Tasks: Ciclo de vida de la familia (Día 1)

**Input**: Diseño en `/specs/003-ux-audit/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md),
[data-model.md](./data-model.md), [contracts/api-invitations.md](./contracts/api-invitations.md),
[quickstart.md](./quickstart.md), [ux-checklist.md](./ux-checklist.md)

**Tests**: se incluyen tareas de prueba porque la Definición de Hecho de UI
(`docs/ux-playbook.md` §10) exige `typecheck`, `lint` y tests en verde con `jest-axe` sin
violaciones. No se adopta TDD estricto.

**Organización**: por historia de usuario. El baseline B1 + B2 (rol viaja en la invitación, contrato
de unión sin rol) ya está implementado y se marca `[X]`; el trabajo nuevo es el **B2 ampliado**:
catálogo de roles `tío/abuelo/otro`, vínculo familiar condicional y copys cálidos.

## Format: `[ID] [P?] [Story] Descripción`

- **[P]**: puede ejecutarse en paralelo (archivos distintos, sin dependencia de una tarea incompleta)
- **[Story]**: US1, US2, US3, US4; las fases de setup, base y pulido no llevan etiqueta
- Toda tarea incluye la ruta exacta del archivo que toca

## Path Conventions

Monorepo: `backend/`, `frontend-web/`, `frontend-mobile/`, `shared/`, `specs/003-ux-audit/`.

---

## Phase 1: Setup

**Propósito**: confirmar la línea base antes de tocar el contrato.

- [X] T001 Ejecutar la línea base completa (`docker compose exec backend pytest -q`; en
      `frontend-web/` y `frontend-mobile/`: `pnpm run typecheck && pnpm run lint && pnpm test`;
      `node scripts/check-ui.mjs`, `node scripts/check-shared.mjs`, `node scripts/check-contrast.mjs`)
      y anotar el resultado en `specs/003-ux-audit/audit.md` §8.

---

## Phase 2: Foundational (bloquea US2 y US3)

**Propósito**: ampliar el catálogo de roles, la migración del enum y la validación condicional del
vínculo. Sin esta fase, ni invitar con tío/abuelo/otro ni validar el vínculo pueden funcionar.

**⚠️ CRÍTICO**: US2 y US3 nuevas no empiezan hasta completar T007–T011.

- [X] T002 Añadir a `backend/app/models/invitation.py` las columnas nullable `rol_familiar`
      (Enum) y `parentesco` (`String(80)`), sin índices nuevos ni backfill.
- [X] T003 Crear la revisión `backend/alembic/versions/005_invitation_family_role.py`
      (`revision="005"`, `down_revision="004"`) que añade ambas columnas nullable.
- [X] T004 Ajustar `backend/app/schemas/invitation.py`: `CreateInvitationRequest.rol_familiar`
      obligatorio; `JoinInvitationRequest` deja solo `codigo` (1–32) o `token`; las respuestas
      exponen `rol_familiar` y `parentesco`.
- [X] T005 Implementar en `backend/app/services/invitation_service.py`: `create_invitation` guarda
      rol y parentesco; `join_invitation` toma el rol de la invitación y deriva `admin` para
      `padre|madre`, `member` para el resto y para `null`.
- [X] T006 Actualizar `frontend-web/lib/types.ts` y `frontend-mobile/lib/types.ts` con
      `rol_familiar` y `parentesco` en `Invitation` y `JoinInvitationResponse`.
- [X] T007 [P] Ampliar `FamilyRoleEnum` en `backend/app/models/membership.py` con los valores
      `tio`, `abuelo` y `otro` (además de `padre|madre|hijo|hija`).
- [X] T008 [P] Crear `backend/alembic/versions/006_family_role_extra_values.py`
      (`revision="006"`, `down_revision="005"`) con `ALTER TYPE familyroleenum ADD VALUE IF NOT
      EXISTS 'tio'`, `'abuelo'`, `'otro'`; `downgrade()` documenta que PostgreSQL no elimina valores
      de enum de forma limpia y no los borra.
- [X] T009 [P] Ampliar el tipo `FamilyRole` en `frontend-web/lib/types.ts` y
      `frontend-mobile/lib/types.ts` con `"tio" | "abuelo" | "otro"`, manteniendo ambos archivos
      idénticos.
- [X] T010 Añadir `model_validator` en `CreateInvitationRequest`
      (`backend/app/schemas/invitation.py`): `parentesco` obligatorio y no vacío (1–80) si y solo si
      `rol_familiar == otro`; con cualquier otro rol, presente → `422`.
- [X] T011 Ajustar `backend/app/services/invitation_service.py`: `create_invitation` persiste
      `parentesco` solo cuando el rol es `otro` (si no, lo fuerza a nulo); confirmar que
      `join_invitation` mapea `tio|abuelo|otro` y `null` a `member`.

**Checkpoint**: migración `006` reversible en `upgrade`, backend compila, rol y vínculo validados en
el backend.

---

## Phase 3: User Story 1 — Entrar y entender para qué sirve Kitho (Priority: P1)

**Goal**: la entrada explica qué es Kitho hoy, qué viene después y qué pasa con los datos, con una
sola acción de acceso (B1, regresión).

**Independent Test**: una persona que solo ve `frontend-web/app/(auth)/auth/login/page.tsx` puede
decir en una frase qué hace Kitho y qué no hace todavía.

- [X] T012 [P] [US1] Afirmar en `frontend-web/__tests__/flows.test.tsx` y
      `frontend-mobile/__tests__/login.test.tsx` la promesa, las finanzas "en camino" y una sola
      acción primaria (FR-001, FR-002, SC-005, SC-009).
- [X] T013 [US1] Revisar el login web y móvil contra FR-002 (qué ocurre con los datos) con copy
      es/en en `shared/i18n/{es,en}.json`.

**Checkpoint**: US1 verificada; sin cambios de comportamiento en esta ampliación.

---

## Phase 4: User Story 2 — Crear la familia o unirse con un código (Priority: P1)

**Goal**: quien no tiene familia ve jerarquía contextual (con código → unirme; sin código → crear) y
quien se une envía solo el código y recibe el rol de la invitación, incluidos tío/abuelo/otro como
miembros.

**Independent Test**: con un código generado con rol `madre` la segunda cuenta entra como
administrador; con rol `tio|abuelo|otro` entra como miembro; el payload de unión es `{ codigo }`.

- [X] T014 [P] [US2] Hacer contextual `frontend-web/app/(onboarding)/family/select/page.tsx`
      leyendo `getPendingInviteCode()` de `frontend-web/lib/session.ts` (FR-029, FR-030).
- [X] T015 [P] [US2] Replicar la jerarquía contextual en
      `frontend-mobile/app/(onboarding)/family/select.tsx` (FR-029, FR-030).
- [X] T016 [US2] Ajustar `frontend-web/lib/api.ts` y `frontend-mobile/lib/api.ts` para que la unión
      envíe solo `codigo` o `token` (sin `rol_familiar` ni `parentesco`).
- [X] T017 [US2] Ampliar `backend/tests/test_invitations.py`: invitaciones con `tio`, `abuelo`
      y `otro` producen membresía `member`; `padre|madre` producen `admin`; un rol en el cuerpo de
      unión se ignora; `null` heredado → `member`.
- [X] T018 [P] [US2] Actualizar `frontend-web/__tests__/flows.test.tsx` y
      `frontend-mobile/__tests__/flows.test.tsx`: la unión envía `{ codigo }`, con código pendiente
      la primaria es "unirme" y sin código es "crear" (FR-029, FR-030, SC-011).

**Checkpoint**: unirse aplica el rol de la invitación para los siete valores; la elección es
contextual.

---

## Phase 5: User Story 3 — Invitar declarando el rol de la persona invitada (Priority: P1)

**Goal**: quien administra elige `padre`, `madre`, `hijo`, `hija`, `tío`, `abuelo` u `otro`; el campo
**Vínculo familiar** aparece y se exige solo con **Otro**; los copys son cálidos.

**Independent Test**: generar un código con cada rol y verificar en la respuesta y en la lista de
miembros el permiso resultante; con **Otro** el vínculo es obligatorio y con el resto el campo no se
muestra.

- [X] T019 [US3] Selector de rol base (padre/madre/hijo/hija) con default `hijo`, `InviteCode` que
      muestra el rol y la caducidad, y tipos `createInvitation` en
      `frontend-web/app/(app)/family/members/page.tsx`,
      `frontend-mobile/app/(app)/(tabs)/family/members.tsx`,
      `frontend-web/components/family/InviteCode.tsx`,
      `frontend-mobile/components/family/InviteCode.tsx`, `frontend-web/lib/api.ts` y
      `frontend-mobile/lib/api.ts`.
- [X] T020 [US3] En `frontend-web/app/(app)/family/members/page.tsx` ampliar las opciones a los
      siete roles y mostrar el `TextField` de vínculo **solo** cuando `inviteRole === "otro"`,
      obligatorio (error local `family.inviteKinshipRequired`), con `aria-required`; al cambiar a
      otro rol, ocultarlo, limpiar el valor y no enviar `parentesco` (FR-031).
- [X] T021 [US3] Replicar en `frontend-mobile/app/(app)/(tabs)/family/members.tsx` las mismas siete
      opciones y el campo condicional, con `accessibilityState`/`accessibilityLabel` y sin enviar
      `parentesco` salvo en **Otro** (FR-031).
- [X] T022 [P] [US3] Añadir/ajustar en `shared/i18n/es.json` y `shared/i18n/en.json`:
      `family.familyRoleTio|Abuelo|Otro`, `family.inviteKinshipLabel` ("Vínculo familiar", sin
      "(opcional)"), `family.inviteKinshipHint`, `family.inviteKinshipRequired`,
      `family.createFamily` ("Crear familia" / "Create family") y `dashboard.checkInvite`
      ("Agregar integrantes a tu familia" / "Add members to your family"); regenerar con
      `node scripts/generate-shared.mjs`.
- [X] T023 [P] [US3] Cambiar el botón de creación a **Crear familia** en
      `frontend-web/app/(onboarding)/family/create/page.tsx` y
      `frontend-mobile/app/(onboarding)/family/create.tsx` (FR-032).
- [X] T024 [P] [US3] Cambiar la invitación de Home a **Agregar integrantes a tu familia** en
      `frontend-web/app/(app)/page.tsx` y `frontend-mobile/app/(app)/(tabs)/index.tsx` (FR-033).
- [X] T025 [US3] Mostrar el rol de la invitación (incluidos Tío/Abuelo/Otro) en
      `frontend-web/components/family/InviteCode.tsx` y
      `frontend-mobile/components/family/InviteCode.tsx` con `family.invitationFor` (FR-025,
      FR-027).
- [X] T026 [US3] Ampliar `backend/tests/test_invitations.py`: crear con `rol_familiar` inválido →
      `422`; `otro` sin `parentesco` → `422`; `hijo` con `parentesco` → `422`; `201` devuelve
      `rol_familiar` y `parentesco` (nulo salvo en **Otro**); no administrador → `403`.
- [X] T027 [P] [US3] Ampliar las pruebas de flujo en `frontend-web/__tests__/flows.test.tsx` y
      `frontend-mobile/__tests__/flows.test.tsx`: el selector ofrece siete roles; el campo de
      vínculo aparece solo con **Otro**, es obligatorio y no se envía en el resto; los copys
      **Crear familia** y **Agregar integrantes a tu familia** aparecen; `jest-axe` sin violaciones
      en el estado con campo visible (FR-022, FR-023, SC-010).

**Checkpoint**: invitar con cualquier rol produce la membresía y el permiso esperados; el vínculo
solo existe con **Otro**; los copys cálidos están aplicados.

---

## Phase 6: User Story 4 — Volver a entrar cuando ya hay familia (Priority: P2)

**Goal**: quien ya tiene familia llega directo a Home y no vuelve a ver el ciclo de familia.

**Independent Test**: con una cuenta con familia, `/family/select` y `/invite` redirigen a Home;
Home muestra el estado y las finanzas "en camino".

- [X] T028 [P] [US4] Afirmar en `frontend-web/__tests__/useAuthGuard.test.tsx` y
      `frontend-mobile/__tests__/useAuthGuard.test.tsx` que con familia activa el ciclo redirige a
      `/` (FR-004).
- [X] T029 [US4] Verificar que `frontend-web/app/(app)/page.tsx` y
      `frontend-mobile/app/(app)/(tabs)/index.tsx` renderizan estado de familia y anuncian finanzas
      "en camino" (FR-020, SC-005).

**Checkpoint**: el regreso no paga onboarding otra vez.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Propósito**: puerta de calidad de la skill `kitho-ux` antes de cerrar el B2 ampliado.

- [X] T030 [P] Regenerar y verificar el sistema visual y el contraste:
      `node scripts/generate-shared.mjs`, `node scripts/check-shared.mjs`, `node scripts/check-ui.mjs`
      y `node scripts/check-contrast.mjs` (cero valores fuera de `design-tokens/tokens.json`,
      FR-019, FR-022, SC-010).
- [X] T031 Añadir/confirmar `jest-axe` de contraste, estado seleccionado y campo condicional en
      `frontend-web/__tests__/flows.test.tsx` (FR-022, FR-023, SC-010).
- [ ] T032 Verificar a 375, 768, 1024 y 1440 px (web) y en iOS/Android (móvil), con zoom 200%,
      texto grande y movimiento reducido; comprobar que no hay cards dentro de cards ni más de dos
      líneas por fila (FR-024, FR-028) y marcar el resultado en `specs/003-ux-audit/ux-checklist.md`
      (**requiere navegador/dispositivo**).
      **Web automatizado (2026-12-16)**: `frontend-web/e2e/specs/responsive.spec.ts` cubre
      375/768/1024/1440, texto al 200%, zoom equivalente al 200%, movimiento reducido, cards no
      anidadas y filas de hasta dos líneas. Sigue pendiente iOS/Android y el zoom real del navegador.
- [ ] T033 Ejecutar los escenarios 2b, 2c y 7 de `specs/003-ux-audit/quickstart.md` en español
      e inglés y anotar el resultado en `specs/003-ux-audit/audit.md` §8
      (**requiere cuentas Google reales**).
      **Web automatizado (2026-12-16)**: `frontend-web/e2e/specs/phase31-scenarios.spec.ts` cubre
      2b, 2c y 7 en es/en con sesiones sembradas y stub de Google; el consentimiento real de Google
      sigue siendo manual. Resultado en `audit.md` §8.
- [X] T034 [P] Revisar que no queden claves sin usar ni textos fuera de
      `specs/003-ux-audit/copy-deck-b.md` en `shared/i18n/{es,en}.json`; ajustar el copy deck con
      cualquier texto final (FR-017, SC-007).

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (T001)**: primero; fija la línea base.
- **Foundational (T007–T011)**: depende de T001 y bloquea US2 y US3 nuevas.
- **US1 (T012–T013)** y **US4 (T028–T029)**: regresión; pueden ir en paralelo.
- **US2 (T017–T018)** y **US3 (T020–T027)**: dependen de T007–T011; comparten archivos de tests de
  flujo, así que T018/T027 se serializan.
- **Polish (T030–T034)**: depende de US2 y US3 completas.
- **Entrada protegida (T037–T040)**: independiente del contrato de invitaciones; depende de B1 ya
  implementado (`useAuthGuard`, login) y comparte archivos de pruebas de guard y de flujo con
  US1/US4, así que se serializa con T012/T013 y T028.

### Within each story

- T007/T008/T009 en paralelo → T010 → T011 → clientes y UI.
- T022 (copy) antes de las pantallas que lo usan (T023, T024).
- Selector y campo condicional antes de las pruebas de flujo (T027).
- Backend en verde antes de validar la pantalla.

### User Story Dependencies

- **US1**: independiente; solo regresión.
- **US2**: depende de Foundational; se prueba con invitaciones de cada rol.
- **US3**: depende de Foundational; se prueba con la respuesta de creación y la pantalla de Miembros.
- **US4**: independiente; solo regresión.

### Parallel Opportunities

- T007, T008 y T009 tocan archivos distintos: en paralelo.
- T022 y T023/T024: copy primero; luego web y móvil en paralelo.
- T018 y T026/T027 comparten archivos de tests; no paralelizar entre sí.
- T030, T031 y T034 son independientes entre sí.

---

## Parallel Example: User Story 3

```bash
Task: "Ampliar opciones y campo condicional en frontend-web/app/(app)/family/members/page.tsx"
Task: "Ampliar opciones y campo condicional en frontend-mobile/app/(app)/(tabs)/family/members.tsx"
Task: "Añadir claves familyRoleTio/Abuelo/Otro y copy en shared/i18n/{es,en}.json"
```

---

## Implementation Strategy

### MVP de este corte

El baseline B1+B2 ya está desplegado, así que el incremento mínimo con valor es el **B2 ampliado**:
Foundational (T007–T011) + US3 (T020–T027) + US2 de verificación (T017–T018). US1 y US4 son regresión.

1. T001 → T007–T011 (base) → T020–T027 y T017–T018.
2. Validar con `quickstart.md` escenarios 2b, 2c y 7.
3. Completar T030–T034 antes de declarar cerrado B2 ampliado.

### Entrega incremental

1. Base + roles → se puede generar un código con tío/abuelo/otro.
2. US3 → selector ampliado, vínculo condicional y copys cálidos.
3. US2 → verificación de la unión con cada rol.
4. Polish → puerta `kitho-ux` y documentación de resultados.
5. Entrada protegida → login primero, ciclo inaccesible sin sesión y código pendiente preservado
   (FR-034/FR-035/SC-012).

---

## Notes

- [P] = archivos distintos y sin dependencia de una tarea incompleta.
- Las tareas de UI no están hechas sin la matriz de estados de `docs/ux-playbook.md` §5 y la
  Definición de Hecho §10 (8 estados, copy es/en, tokens, teclado, `jest-axe`, 4 anchos).
- El campo de vínculo condicional añade un estado nuevo a la matriz (`ux-checklist.md`).
- Se introduce **una** dependencia de cliente: `zustand` ^5 (borrador del wizard, R14; piloto de la
  decisión de estado global de la spec 004). No se toca la moneda única.
- Finanzas y presupuestos siguen fuera de alcance (spec 004): solo se anuncian como "en camino".
- **Estado al 2026-11-20**: T001–T031 y T034 completadas. Backend 58 passed / 2 skipped; web 130
  tests; móvil 131 tests; typecheck y lint sin errores (5 warnings previos de `set-state-in-effect`
  en móvil); migración `006` aplicada y revertida con el enum `familyroleenum` de 7 valores;
  `check-shared`, `check-ui` (107 archivos) y `check-contrast` (38 pares) en verde.
- **T032, T033 y T049 siguen abiertas**: su parte web quedó automatizada con Playwright el
  2026-12-16 (responsive/zoom/texto/reduced motion, escenarios 2b/2c/7 en es/en y wizard); siguen
  exigiendo dispositivo/emulador iOS/Android y consentimiento real de Google.
- **Entrada protegida (nueva, 2026-11-20)**: T037–T040 cubren FR-034/FR-035/SC-012 (login primero,
  ciclo inaccesible sin sesión, secuencia login → perfil → ciclo → Home y conservación del código
  pendiente a través del login). El guard ya aplicaba la regla; T037–T040 añaden la verificación y
  quedan cerradas: guard `it.each` sin sesión en las tres rutas del ciclo, orden del primer acceso sin
  Home prematuro y código pendiente → `/invite` en web y móvil. Web 135 tests y móvil 136 en verde;
  typecheck y lint sin errores (5 warnings previos de `set-state-in-effect` en móvil).
- **Convergence T035 y T036 completadas**: la lista de integrantes usa la relación humana
  ("Padre · Administrador · Tú") y el feedback de acciones (invitar, promover, dar de baja) es local
  al control; claves i18n sin uso `roleFamilyLabel`, `rolePermissionLabel` y `memberStatusActive`
  eliminadas. Web 130 tests y móvil 131 en verde; `check-shared`/`check-ui`/`check-contrast` OK.
- **Wizard de crear familia (2026-11-25)**: T041–T048 completadas (T049 manual pendiente).
  `zustand` 5.1.0 en web y móvil; `Stepper` en `components/ui` por app; borrador
  `kitho_family_draft` con `skipHydration` + rehidratación en cliente; tests del store aislado y
  flujo por pasos. Web 143 tests y móvil 147 en verde; typecheck y lint sin errores (5 warnings
  previos de `set-state-in-effect` en móvil); `jest-axe` sin violaciones en los tres pasos;
  `check-shared` sincronizado, `check-ui` 109 archivos y `check-contrast` 38 pares en verde.

---

## Phase 8: Convergence

- [X] T035 (MEDIUM) Mostrar la relación humana en la lista de integrantes —"Padre · Administrador ·
      Tú"— sin las etiquetas de campo "Rol familiar:"/"Permiso:" ni la línea de estado "Activo" en
      `frontend-web/app/(app)/family/members/page.tsx` y
      `frontend-mobile/app/(app)/(tabs)/family/members.tsx`, ajustando `shared/i18n/{es,en}.json` y
      las pruebas de flujo de ambos frontends per FR-017 / plan UX Gate (`kitho-ux`) (partial).
- [X] T036 (MEDIUM) Mover el feedback de éxito y de error de las acciones de integrantes (promover,
      dar de baja, generar invitación) junto al control que lo produce, en lugar del banner superior,
      en `frontend-web/app/(app)/family/members/page.tsx` y
      `frontend-mobile/app/(app)/(tabs)/family/members.tsx`, con pruebas de flujo y `jest-axe` per
      FR-016 / FR-026 (partial).

---

## Phase 9: Entrada protegida (login → familia) — FR-034/FR-035/SC-012

**Goal**: sin sesión, la app muestra el login y nunca el ciclo de familia; la secuencia es login →
perfil mínimo (solo si falta) → ciclo de familia → Home; el código de invitación pendiente sobrevive
al login.

**Independent Test**: sin sesión, abrir `/family/select`, `/family/create` o `/invite` lleva a
`/auth/login`; con sesión nueva, el orden es login → perfil (si falta) → ciclo → Home; un enlace de
invitación sin sesión, tras autenticarse, llega directo a `/invite`.

- [X] T037 [P] [US1] Afirmar en `frontend-web/__tests__/useAuthGuard.test.tsx` y
      `frontend-mobile/__tests__/useAuthGuard.test.tsx` que sin sesión las rutas del ciclo
      (`/family/select`, `/family/create`, `/invite`) redirigen a `/auth/login` y que nunca se
      renderiza una pantalla del ciclo (FR-034, SC-012).
- [X] T038 [US1] Afirmar en `frontend-web/__tests__/flows.test.tsx` y
      `frontend-mobile/__tests__/flows.test.tsx` que la secuencia del primer acceso es login → perfil
      (solo si falta) → ciclo de familia → Home, sin llegar a Home antes de tener familia (FR-035,
      SC-012).
- [X] T039 [P] [US2] Afirmar en `frontend-web/__tests__/flows.test.tsx` y
      `frontend-mobile/__tests__/flows.test.tsx` que el código de invitación pendiente sobrevive al
      login y lleva directo a `/invite` sin pasar por `/family/select` (FR-030, FR-034, SC-012).
- [X] T040 [US4] Confirmar y, si aparece cualquier hueco, ajustar la única fuente de la regla en
      `frontend-web/hooks/useAuthGuard.ts` y `frontend-mobile/hooks/useAuthGuard.ts` para que ninguna
      ruta del ciclo sea accesible sin sesión y el login preceda siempre al ciclo (FR-034, FR-035).

**Checkpoint**: la puerta de entrada queda verificada; sin sesión no hay acceso al ciclo y el orden
login → perfil → ciclo → Home se cumple con el código pendiente preservado.

---

## Phase 10: Wizard de crear familia (FR-036...FR-044, SC-013...SC-016) — US5

**Goal**: alta de familia en 3 pasos guiados, en ruta única, con borrador persistido en cliente.

**Independent Test**: completar el wizard con valores válidos crea la familia una sola vez y llega
a Home; validaciones bloquean el avance; "Atrás" conserva; "Salir" descarta el borrador.

- [X] T041 [P] [US5] Añadir `zustand@^5` a `frontend-web/package.json` y
      `frontend-mobile/package.json` y crear `frontend-web/lib/store/familyDraft.ts` y
      `frontend-mobile/lib/store/familyDraft.ts` (`{step, nombre, moneda, rolFamiliar, setField,
      next, back, reset}`) con `persist` (`kitho_family_draft`); web con `localStorage` +
      `skipHydration`/`rehydrate`, móvil con adapter sobre `lib/storage.ts`. Revisar `audit.md` §4 y
      registrar cualquier hueco de onboarding con un ID `UX-xx` nuevo (FR-043, R14).
- [X] T042 [P] [US5] Crear `frontend-web/components/ui/Stepper.tsx` y
      `frontend-mobile/components/ui/Stepper.tsx` (progressbar, `aria-current`/estado, live region
      "Paso n de 3"), tokens-only, y exportarlos en `components/ui/index.ts` (FR-042).
- [X] T043 [P] [US5] Añadir las claves `family.wizard*` en `shared/i18n/{es,en}.json`
      (copy-deck §4c) y regenerar con `node scripts/generate-shared.mjs` (FR-017, SC-007).
- [X] T044 [US5] Reescribir `frontend-web/app/(onboarding)/family/create/page.tsx` como wizard de
      tres pasos con el store y `Stepper`: validación por paso, "Atrás", "Salir" con confirmación,
      foco al encabezado y anuncio de progreso; rol con `RadioGroup` (FR-036...FR-040, FR-042).
- [X] T045 [US5] Replicar el wizard en `frontend-mobile/app/(onboarding)/family/create.tsx` con la
      misma lógica y accesibilidad; rol con `ChoiceGroup` (FR-036...FR-042).
- [X] T046 [US5] Enviar `POST /families` solo al confirmar el paso 3, conservar
      `applyFamilyCreated` + `clearPendingInviteCode` + `router.replace("/")`, limpiar el borrador y
      mapear errores por paso (moneda → paso 2) (FR-041, FR-044, SC-013).
- [X] T047 [US5] Reescribir los tests de `create` en `frontend-web/__tests__/flows.test.tsx` y
      `frontend-mobile/__tests__/flows.test.tsx` como recorrido por pasos; añadir tests del store
      aislado y `jest-axe` por paso (SC-014, SC-016).
- [X] T048 [P] [US5] Actualizar `specs/003-ux-audit/ux-checklist.md` §8 y `copy-deck-b.md` §4c con
      el resultado; verificar `check-shared`, `check-ui` y `check-contrast` (FR-019, FR-022).
- [ ] T049 [US5] Verificación manual del wizard a 375/768/1024/1440, zoom 200% y iOS/Android
      (**requiere navegador/dispositivo**).
      **Web automatizado (2026-12-16)**: `responsive.spec.ts` recorre los tres pasos a
      375/768/1024/1440 sin scroll horizontal ni cards anidadas; iOS/Android y el zoom real siguen
      pendientes.

---

## Phase 11: Validación de sesión en la entrada (UX-17, FR-034/FR-035)

**Goal**: la entrada no confía solo en el JWT local; valida usuario y membresía contra el backend,
reconcilia los flags y conserva la sesión ante fallos de red transitorios.

**Independent Test**: un access token vigente de un usuario inexistente lleva al login y limpia la
sesión; una membresía nueva se refleja al entrar; un fallo de red al validar no expulsa al login.

- [X] T050 [P] [US1] Añadir `GET /api/v1/auth/session` (valida usuario y membresía activa sin rotar
      tokens; `401` si el usuario no existe) en `backend/app/api/v1/auth.py`,
      `backend/app/services/auth_service.py` y `backend/app/schemas/auth.py` (FR-034, UX-17).
- [X] T051 [P] [US1] Cubrir el endpoint en `backend/tests/test_auth.py`: sin token, perfil
      incompleto, con membresía activa y usuario inexistente (`401`) (SC-012, UX-17).
- [X] T052 [US1] Implementar `validateSession` (una vez por access token, dedupe y single-flight) y
      `applySessionInfo` en `frontend-web/lib/api.ts`, `frontend-web/lib/session.ts` y
      `frontend-web/lib/types.ts`; validar la entrada en `frontend-web/hooks/useAuthGuard.ts`
      reconciliando flags y limpiando la sesión solo ante `401` (FR-034, FR-035, UX-17).
- [X] T053 [US1] Ajustar el `catch` de `refreshSession` para limpiar la sesión solo ante `401` y
      conservar el estado local ante fallos de red/5xx (FR-016, UX-17).
- [X] T054 [P] [US1] Añadir la identidad `ghost` (token válido para un usuario inexistente) en
      `backend/scripts/seed_e2e.py` y `frontend-web/e2e/fixtures/seed.ts`, y las pruebas E2E de sesión
      obsoleta, fallback sin red y login con sesión en
      `frontend-web/e2e/specs/entry-guard.spec.ts` (SC-012, UX-17).
- [X] T055 [P] [US1] Registrar UX-17 en `specs/003-ux-audit/audit.md` §4/§8 y dejar **UX-16 abierto**
      (salida al login desde el ciclo de familia) como deuda explícita de este corte (UX-16, UX-17).
- [ ] T056 [US1] Cerrar UX-16: acción "Cerrar sesión / Usar otra cuenta" en el layout del ciclo de
      familia y en el login (web y móvil), que limpie sesión y código pendiente y navegue a
      `/auth/login` (**fuera de este corte**).

---

## Phase 12: Convergence

**Goal**: cerrar los huecos detectados entre la spec/plan/contrato y el código del ciclo de vida de
la familia, sin reescribir tareas previas. Orden: HIGH → MEDIUM → LOW.

- [X] T057 [US1] Capturar el código de invitación desde el enlace de entrada y persistirlo **antes**
      del login, de modo que tras autenticarse la persona llegue directo a "Unirme" (web: leer el
      código de la URL en `/invite` o en `useAuthGuard`; móvil: manejar el deep link con
      `expo-linking`), sin depender de teclearlo en el campo per FR-030 (partial).
- [X] T058 [US3] Revisar, justificar o retirar la acción "Promover" (`promote_member` en web, móvil y
      backend) en la pantalla de Miembros, ya que la spec declara los roles fijos tras unirse y esa
      capacidad fuera de alcance per Assumptions ("Roles fijos en esta etapa") (contradicts).
      **Aclarado en Fase 24 (2026-12-15)**: "roles fijos" aplica al rol familiar; la promoción y
      revocación gestionan solo el permiso de administración.
- [X] T059 [US3] Persistir en cliente la última invitación creada (sin endpoint nuevo) y mostrarla con
      rol y caducidad tras una recarga, en vez de caer en "No hay una invitación activa" per FR-027
      (partial).
- [X] T060 [US2] Alinear la etiqueta de la acción de crear en la pantalla de elegir familia al literal
      **"Crear familia"** (hoy `family.createCta` = "Crear mi familia") en web y móvil per FR-032
      (partial).
- [X] T061 [US5] Mostrar los errores de acción del wizard junto al paso que los origina, no al inicio
      del card, conservando el retorno al paso 2 ante error de moneda per FR-044 (partial).
- [X] T062 [US5] Omitir la confirmación de "Salir" del wizard cuando el borrador esté vacío; pedirla
      solo cuando haya datos, per FR-040 (partial).
- [X] T063 [US5] Limpiar el borrador (`kitho_family_draft`) al redirigir fuera del wizard a una persona
      que ya tiene familia, per FR-043 (partial).
- [X] T064 [US3] Rechazar con `422` un `parentesco` no vacío (aunque sea solo espacios) enviado con un
      rol distinto de **Otro**, como indica el contrato de invitaciones, en vez de normalizarlo a
      `None` per FR-031 (partial).

---

## Phase 13: Invitación ya aceptada

**Goal**: que un código de invitación ya aceptado deje de mostrarse a quien lo emitió, con un
endpoint de consulta de estado, sin exponer un listado de invitaciones (FR-045, SC-017, UX-18).

- [X] T065 [US3] Añadir `GET /families/me/invitations/{invitation_id}` en
      `backend/app/api/v1/invitations.py` y `get_invitation` en
      `backend/app/services/invitation_service.py`: solo administradores (`403`), `404` si la
      invitación no existe o no pertenece a la familia, `200` con `InvitationResponse` (incluye
      `usado`).
- [X] T066 [P] [US3] Añadir pruebas backend del endpoint en `backend/tests/test_invitations.py`:
      estado tras aceptar, `404` de otra familia y `403` de miembro.
- [X] T067 [US3] Añadir `api.getInvitation(id)` en `frontend-web/lib/api.ts` y
      `frontend-mobile/lib/api.ts`.
- [X] T068 [US3] En Miembros (web y móvil), al entrar, consultar el estado de la invitación guardada
      (`kitho_last_invitation`) y limpiarla si `usado` es `true`, volviendo al estado sin código
      activo (FR-045).
- [X] T069 [P] [US3] Cubrir el ocultado con pruebas de flujo en web y móvil: un código usado deja de
      mostrarse y el fallo de la consulta no rompe la pantalla.

---

## Phase 14: Sección "Familia"

**Goal**: renombrar la sección de la familia en la interfaz: la etiqueta de navegación pasa de
"Miembros" a "Familia" (es/en, incluida la accesible) y el acceso desde Home pasa de "Ver miembros" a
"Ver familia" (FR-046). El encabezado interno sigue siendo "Integrantes".

- [X] T070 [P] [US3] Cambiar `nav.members` a "Familia"/"Family" y `dashboard.membersCta` a
      "Ver familia"/"View family" en `shared/i18n/es.json` y `shared/i18n/en.json`; regenerar
      `messages.generated.ts` con `node scripts/generate-shared.mjs` y actualizar las aserciones de
      navegación y e2e que fijan el nombre accesible (`frontend-web/__tests__/navigation.test.tsx`,
      `frontend-web/e2e/specs/responsive.spec.ts`, `frontend-web/e2e/specs/a11y-axe.spec.ts`,
      `frontend-web/e2e/lighthouse.mjs`).

---

## Phase 15: Menú de perfil y cierre de sesión

**Goal**: el avatar de la barra superior abre un menú con **Perfil** y **Cerrar sesión** en web; en
móvil, la pantalla de Perfil ofrece **Cerrar sesión**. El cierre pide confirmación y navega a
`/auth/login` (FR-047, SC-018, UX-19).

- [X] T071 [US3] Permitir que `Menu` (web) use un `trigger` propio y convertirlo en el menú del
      avatar en `frontend-web/components/navigation/TopAppBar.tsx`: ítems Perfil (→ `/profile`) y
      Cerrar sesión (abre `ConfirmDialog`, limpia la sesión y navega a `/auth/login`).
- [X] T072 [P] [US3] Añadir el botón y el diálogo de **Cerrar sesión** en
      `frontend-mobile/app/(app)/(tabs)/profile.tsx` reutilizando `settings.logoutConfirm*`.
- [X] T073 [P] [US3] Cubrir el menú y el cierre de sesión con pruebas en web y móvil (abrir el menú,
      elegir Perfil, confirmar el cierre y limpiar la sesión).

---

## Phase 16: Eliminar cuenta

**Goal**: Ajustes deja de ofrecer **Cerrar sesión** (que vive en el menú del avatar web y en Perfil
móvil, FR-047) y pasa a ofrecer **Eliminar cuenta** con confirmación. "Eliminar cuenta" desactiva la
cuenta sin borrar su fila (soft delete), bloquea el acceso y deja la familia o la membresía en el
estado correcto (FR-048, FR-049, SC-019, UX-20).

- [X] T074 [US1] Añadir `UserStatusEnum` (`activo`/`eliminado`) y las columnas `estado` y
      `fecha_eliminacion` a `backend/app/models/user.py`, con la migración
      `backend/alembic/versions/007_user_status.py` (`upgrade`/`downgrade` reversibles).
- [X] T075 [US1] Implementar `delete_account` en `backend/app/services/user_service.py` (si es el
      único integrante activo marca la familia como eliminada; si hay más, inactiva la membresía y
      reasigna el administrador) y exponer `DELETE /users/me` (204) en `backend/app/api/v1/users.py`.
- [X] T076 [P] [US1] Bloquear las cuentas eliminadas en `backend/app/services/auth_service.py`
      (`403` en login; `401` en sesión y refresh) y validar el usuario contra la base de datos en
      `get_current_user` (`backend/app/core/deps.py`).
- [X] T077 [P] [US1] Añadir `deleteAccount()` a `frontend-web/lib/api.ts` y
      `frontend-mobile/lib/api.ts` y las claves `settings.deleteAccount*` en
      `shared/i18n/{es,en}.json`; regenerar con `node scripts/generate-shared.mjs`.
- [X] T078 [US1] Web: quitar **Cerrar sesión** de `frontend-web/app/(app)/settings/page.tsx` y añadir
      **Eliminar cuenta** con `ConfirmDialog` y `ErrorMessage`; añadir **Cerrar sesión** (con
      confirmación) a `frontend-web/app/(app)/profile/page.tsx`.
- [X] T079 [P] [US1] Móvil: quitar **Cerrar sesión** de `frontend-mobile/app/(app)/settings.tsx` y
      añadir **Eliminar cuenta** con `Dialog` y `ErrorMessage`.
- [X] T080 [P] [US1] Cubrir el flujo con pruebas: `backend/tests/test_account.py` y pruebas de flujo
      y de cliente en web y móvil (confirmar, fallar sin limpiar sesión, y salir de Perfil).

---

## Phase 17: Convergence

**Goal**: cerrar el hueco detectado entre SC-019/FR-049 y las pruebas: la especificación exige que
una cuenta eliminada no pueda reusar su **refresh token**, y que ese bloqueo quede verificado por
prueba automatizada. La implementación ya existe; falta la cobertura.

- [X] T081 [US1] Añadir en `backend/tests/test_account.py` una prueba de que un refresh token vigente
      de una cuenta eliminada responde `401` en `POST /api/v1/auth/refresh`, usando
      `create_refresh_token({"user_id": ...})` tras `DELETE /users/me`, per FR-049/SC-019 (partial).

---

## Phase 18: Acciones de integrantes con iconos

**Goal**: sustituir los botones de texto de la lista de **Integrantes** por controles solo-icono
accesibles y añadir un acceso de edición en la fila propia, per FR-050.

**Independent Test**: en Familia → Integrantes, un administrador ve flecha y cruz como únicos
controles sobre otras personas; su propia fila muestra un lápiz que abre **Editar perfil**.

- [X] T082 [US3] Web y móvil: convertir **Promover** y **Expulsar** en `IconButton` solo-icono
      (`ArrowUpCircle` / `X`) con nombre accesible y conservar el diálogo de confirmación; añadir el
      lápiz (`Pencil`) en la fila propia hacia `/profile/edit`; crear `IconButton` en móvil y
      extender el de web con tono y carga; cubrir con pruebas de flujo (FR-050).

---

## Phase 19: Ajustes sin duplicar Perfil

**Goal**: dejar en Ajustes solo lo que le corresponde, retirando la tarjeta que duplicaba las
acciones de Perfil, per FR-051.

**Independent Test**: en Ajustes no aparecen "Editar perfil" ni "Editar avatar"; esos accesos
siguen disponibles en Perfil y en el lápiz de Integrantes.

- [X] T083 Móvil y web: retirar de Ajustes la tarjeta de **Perfil** con "Editar perfil" y "Editar
      avatar"; eliminar la clave i18n `settings.accountBody` y regenerar los mensajes (FR-051).

---

## Phase 20: Cancelar invitación pendiente (Enmienda 2026-12-01)

**Goal**: que la X del listado **Invitaciones** revoque el código en el servidor, lo retire del
listado y confirme nombrando el rol, per FR-052/FR-055 y contrato §6.

**Independent Test**: con dos códigos generados, cancelar uno; desaparece de la lista, el mensaje
nombra su rol y unirse con ese código responde "no válida"; el otro código sigue vigente.

- [X] T084 [US3] Añadir `revocada_en` (**fecha-hora, nullable**) a `Invitation` en
      `backend/app/models/invitation.py` y crear la migración `backend/alembic/versions/010_invitation_revoked_at.py`
      (upgrade añade la columna; downgrade la elimina; sin relleno de datos).
- [X] T085 [US3] Implementar `revoke_invitation` en `backend/app/services/invitation_service.py`: exigir
      administrador (`403`), `404` si no existe o es de otra familia, `409` si `usado` o `expira_en`
      pasada, idempotente si `revocada_en` ya no es nula; filtrar `revocada_en IS NULL` en
      `list_invitations` (el detalle por id se conserva para consultar el código guardado).
- [X] T086 [US3] Exponer `DELETE /families/me/invitations/{invitation_id}` (`204`) en
      `backend/app/api/v1/invitations.py` y hacer que `join_invitation` responda `400`
      `errors.details.invitationCodeRevoked` cuando `revocada_en` no es nula.
- [X] T087 [P] [US3] Pruebas backend en `backend/tests/test_invitations.py`: `204`, idempotencia,
      `403`, `404`, `409` (usada/caducada), listado sin revocadas y unión con revocada → `400`.
- [X] T088 [P] [US3] Añadir `cancelInvitation(id)` en `frontend-web/lib/api.ts` y
      `frontend-mobile/lib/api.ts` apuntando al endpoint de §6.
- [X] T089 [US3] Web: en `frontend-web/app/(app)/family/members/page.tsx` añadir un `IconButton` X por
      invitación pendiente con `ConfirmDialog` que nombre el rol (`family.cancelInvitationConfirm`),
      estado de carga en el control, éxito/error junto a la tarjeta y bloqueo con explicación sin
      conexión (FR-021, FR-052, FR-055).
- [X] T090 [US3] Móvil: quitar la X de la invitación y añadir el botón **Eliminar código** al final de
      la tarjeta (`InviteCode`), con la confirmación en
      `frontend-mobile/app/(app)/(tabs)/family/members.tsx` (`Dialog` que nombra el rol) y los tres
      botones de la invitación apilados a ancho completo; misma matriz de estados. La X y la flecha de
      cada integrante quedan agrupadas y pegadas a la derecha. *(Sustituida por T144 el 2026-12-16:
      la X vuelve a la cabecera.)*
- [X] T091 [P] [US3] Añadir `family.cancelInvitation*` (web) y `family.deleteInvitationCode*` (móvil)
      en `shared/i18n/es.json` y `shared/i18n/en.json`, y regenerar los mensajes de ambos frontends.
- [X] T092 [P] [US3] Cubrir con pruebas de flujo en `frontend-web/__tests__/invite-code.test.tsx` y
      `frontend-mobile/__tests__/flows.test.tsx`: X → confirmar → fila desaparece; sin red la acción se
      bloquea.

---

## Phase 21: Integrantes ordenados por rol (Enmienda 2026-12-01)

**Goal**: listar **Integrantes** por jerarquía familiar con desempate alfabético, per FR-053 y R16.

**Independent Test**: con roles mezclados, la lista sale padre, madre, hijo/hija, abuelo/abuela,
tío/tía, sobrino/sobrina, otro y al final sin rol; dos hijos salen alfabéticamente.

- [X] T093 [P] [US3] Crear `frontend-web/lib/members.ts` con `sortMembersByRole(members, locale)`:
      rango `padre` 1, `madre` 2, `hijo`/`hija` 3, `abuelo`/`abuela` 4, `tio`/`tia` 5,
      `sobrino`/`sobrina` 6, `otro` 7, `null` 8; empate con `Intl.Collator(locale)` sobre
      `nombre_visualizacion`; añadir prueba unitaria en `frontend-web/__tests__/members.test.ts`.
- [X] T094 [P] [US3] Crear el equivalente `frontend-mobile/lib/members.ts` y su prueba en
      `frontend-mobile/__tests__/members.test.ts` con el mismo rango y desempate.
- [X] T095 [US3] Aplicar `sortMembersByRole` antes de renderizar en
      `frontend-web/app/(app)/family/members/page.tsx` usando el locale activo.
- [X] T096 [US3] Aplicar `sortMembersByRole` antes de renderizar en
      `frontend-mobile/app/(app)/(tabs)/family/members.tsx` usando el locale activo.

---

## Phase 22: Fila única (web y móvil) y modal centrado (Enmienda 2026-12-01)

**Goal**: que cada integrante ocupe una sola fila en web y móvil (identidad a la izquierda, acciones a
la derecha) y que el modal de invitar quede centrado en web, per FR-027/FR-028/FR-054 y R17.

**Independent Test**: con un nombre de más de 30 caracteres, la fila sigue en una sola línea con el
lápiz, la flecha y la X visibles a 320–1440 px en web y en móvil; en web el modal aparece centrado a
768, 1024 y 1440 px.

- [X] T097 [US3] En `frontend-mobile/app/(app)/(tabs)/family/members.tsx` quitar `flexWrap` y
      `minWidth: 180` de `member`; poner `memberIdentity` con `flex: 1, minWidth: 0` y
      `memberActions` con `flexShrink: 0`; truncar nombre y rol con `numberOfLines={1}` y
      `ellipsizeMode="tail"` (el rol se recorta antes).
- [X] T097b [US3] En `frontend-web/app/(app)/family/members/page.tsx` quitar `flex-col`/`sm:flex-row`
      del `<li>` (fila única a todo ancho); identidad `min-w-0 flex-1`, nombre y rol `truncate` y un
      único contenedor de acciones `shrink-0 flex-nowrap` con lápiz, flecha y X.
- [X] T098 [P] [US3] En `frontend-web/components/ui/Dialog.tsx` añadir `m-auto` para restaurar el
      centrado nativo del `<dialog>` y `max-h` con `overflow-y-auto` interno.
- [X] T099 [P] [US3] Pruebas: en `frontend-mobile/__tests__/flows.test.tsx` y
      `frontend-web/__tests__/flows.test.tsx` verificar el render de una fila con nombre largo y
      acciones visibles; en `frontend-web/e2e/specs/states.spec.ts` verificar el modal centrado en
      768/1024/1440 y en `frontend-web/e2e/specs/responsive.spec.ts` la fila única de 320 a 1440.

---

## Phase 23: Polish y validación de la enmienda

**Purpose**: cerrar la Definición de Hecho de la enmienda.

- [X] T100 Ejecutar los escenarios 8 y 9 de `specs/003-ux-audit/quickstart.md` en web y móvil y anotar
      el resultado.
- [X] T101 [P] Actualizar `specs/003-ux-audit/ux-checklist.md` con cancelar invitación, orden por rol y
      fila única; registrar el cambio en `specs/003-ux-audit/audit.md` si abre o cierra un hallazgo.
- [X] T102 Ejecutar la suite completa (`docker compose exec backend pytest -q`; en `frontend-web/` y
      `frontend-mobile/`: `pnpm run typecheck && pnpm run lint && pnpm test`) más
      `node scripts/check-ui.mjs`, `node scripts/check-shared.mjs` y `node scripts/check-contrast.mjs`.

---

## Dependencies & Execution Order (Fases 20–23)

- **Fase 20**: T084 → T085 → T086; T087 puede escribirse en paralelo con T086; T088 en paralelo con
  T087; T089/T090 dependen de T088; T091 y T092 en paralelo al final.
- **Fase 21**: T093 y T094 en paralelo; T095 depende de T093; T096 depende de T094. No bloquea ni
  depende de la Fase 20.
- **Fase 22**: T097, T098 y T099 son independientes entre sí y de las fases anteriores.
- **Fase 23**: T100–T102 requieren Fases 20–22 completas.

### Parallel Example: Fase 20

```bash
# Backend: pruebas y cliente API en paralelo
Task: "T087 pruebas backend de revocación en backend/tests/test_invitations.py"
Task: "T088 cancelInvitation en frontend-web/lib/api.ts y frontend-mobile/lib/api.ts"
Task: "T091 claves family.cancelInvitation* en shared/i18n/{es,en}.json"
```

### Parallel Example: Fases 21 y 22

```bash
Task: "T093 sortMembersByRole en frontend-web/lib/members.ts"
Task: "T094 sortMembersByRole en frontend-mobile/lib/members.ts"
Task: "T098 m-auto en frontend-web/components/ui/Dialog.tsx"
```

## Implementation Strategy

1. **MVP de la enmienda**: Fase 20 (cancelar). Es la única que añade contrato y migración; entrega
   valor visible inmediato.
2. Luego Fase 21 (orden) y Fase 22 (fila/centrado), que son cambios de presentación sin backend.
3. Cerrar con Fase 23 (quickstart, checklist y suites verdes).

## Resultado de la ejecución (2026-12-01)

- Backend: migración `010_invitation_revoked_at` aplicada; `pytest` → **144 passed, 2 skipped**.
- Web: `typecheck` y `lint` en verde; suite **208 passed** con 1 fallo **previo y ajeno**
  (`movement-edit.test.tsx`, spec 004: falla igual con el árbol limpio).
- Móvil: `typecheck` sin errores, `lint` 0 errores (19 warnings previos), suite **209 passed**.
- Guardas: `check-shared` sincronizado, `check-ui` 139 archivos, `check-contrast` 38 pares.
- Escenarios 8 y 9 validados por las pruebas automatizadas (cancelar/revocar, orden por rol, fila
  única y modal centrado). La ejecución Playwright del centrado (T099) queda pendiente por falta de
  navegador en este entorno; la prueba está escrita en `frontend-web/e2e/specs/states.spec.ts`.

---

## Phase 24: Límites gratuitos y modelo de administración (Enmienda 2026-12-15)

**Goal**: fijar 5 integrantes y 2 administradores activos, separar rol familiar de permiso de
administración y permitir promoción/revocación con grandfathering, per FR-056...FR-061 y contrato §7.

**Independent Test**: con una familia de 5 integrantes no se puede invitar/unir; con 2
administradores no se puede promover; padre/madre son admin permanentes; solo padre/madre revoca a
un admin promovido no padre/madre; una familia heredada por encima de límites no pierde miembros ni
permisos automáticamente y queda bloqueada.

- [X] T103 [P] [US3] En `backend/app/models/membership.py` definir `FAMILY_MEMBER_LIMIT = 5`,
      `FAMILY_ADMIN_LIMIT = 2`, `PARENT_ROLES = {padre, madre}` e `is_parent_role`.
- [X] T104 [P] [US3] En `backend/app/services/family_service.py` actualizar `promote_member`: bloquear
      la familia, validar admin activo, ser idempotente si ya es admin y rechazar con `400` al
      alcanzar 2 administradores.
- [X] T105 [US3] Añadir `revoke_member_admin` en `backend/app/services/family_service.py`: exigir
      admin con rol padre/madre (`403` si no), rechazar autodegradación (`400`) y objetivo
      padre/madre (`400`), degradar solo a administradores promovidos no padre/madre (idempotente si
      ya es miembro) sin cambiar `rol_familiar`; preservar `_reassign_admin_if_needed` para el caso
      de 0 administradores.
- [X] T106 [US3] Exponer `POST /families/me/members/{user_id}/revoke-admin` en
      `backend/app/api/v1/families.py`.
- [X] T107 [US3] En `backend/app/services/invitation_service.py` bloquear invitaciones y uniones al
      llegar a 5 integrantes activos, al llegar a 2 administradores para invitaciones/uniones
      padre/madre, y en familias heredadas por encima de 2 administradores o 5 integrantes; no
      expulsar ni degradar integrantes existentes.
- [X] T108 [P] [US3] Ampliar `backend/tests/test_families.py` y `backend/tests/test_invitations.py`
      con pruebas de límites, promoción/revocación, reglas de padre/madre, inmutabilidad de
      `rol_familiar`, reasignación al más antiguo y grandfathering; corregir el test de roles
      extendidos para crear una familia por caso.

---

## Phase 25: UI de administración, límites y fila móvil (Enmienda 2026-12-15)

**Goal**: exponer promoción, revocación con flecha descendente, límites deshabilitados y la fila
móvil compacta sin segunda línea, per FR-050/FR-057/FR-059.

**Independent Test**: con 2 administradores, promover se ve deshabilitado; revocar solo aparece para
admin padre/madre sobre admin promovido no padre/madre y pide confirmación nombrando a la persona;
con 5 integrantes, Invitar se deshabilita; en móvil las acciones no se parten en dos filas.

- [X] T109 [P] [US3] Añadir `revokeAdmin(userId)` en `frontend-web/lib/api.ts` y
      `frontend-mobile/lib/api.ts`.
- [X] T110 [US3] Web: en `frontend-web/app/(app)/family/members/page.tsx` añadir flecha descendente
      con `ConfirmDialog` para revocar, ocultar la acción según rol/objetivo, deshabilitar promover
      con 2 administradores, deshabilitar Invitar con 5 integrantes y bloquear invitación
      padre/madre con 2 administradores mostrando `family.inviteAdminFullHint`; mostrar
      `family.adminLimit`.
- [X] T111 [US3] Móvil: replicar en `frontend-mobile/app/(app)/(tabs)/family/members.tsx` el flujo de
      revocación con `Dialog`, los límites/avisos y las reglas de visibilidad; añadir `hint` opcional
      a `IconButton` para `accessibilityHint`; agrupar las acciones pegadas a la derecha
      (`gap: spacing[0]`, `marginLeft: "auto"`, `flexWrap: "nowrap"`) sin desbordar a segunda fila.
- [X] T112 [P] [US3] Actualizar pruebas de flujo en `frontend-web/__tests__/flows.test.tsx` y
      `frontend-mobile/__tests__/flows.test.tsx` para revocación, límite de administradores, límite
      de integrantes y placeholder `ana`; actualizar mocks de API.
- [X] T113 [P] [US3] Actualizar fechas de invitaciones de prueba a 2027 para evitar caducidad por
      fecha del sistema en `frontend-web/__tests__/{flows.test.tsx,api.test.ts}` y
      `frontend-mobile/__tests__/{flows.test.tsx,api.test.ts}`.

---

## Phase 26: Copy compartido, perfil y documentación (Enmienda 2026-12-15)

**Goal**: mantener copy, errores, placeholder, documentación y constitución alineados con las reglas
implementadas.

- [X] T114 [P] Actualizar `shared/i18n/{es,en}.json`: `profile.displayNamePlaceholder = "ana"`,
      límites 10→5, `family.adminLimit`, `family.revokeAdmin*`, `family.inviteAdminFullHint`,
      `family.adminLimitReached` y detalles de error nuevos; actualizar
      `shared/errors/error-keys.json`.
- [X] T115 [US3] Regenerar artefactos compartidos con `node scripts/generate-shared.mjs` y verificar
      `node scripts/check-shared.mjs`.
- [X] T116 [P] Actualizar `specs/003-ux-audit/{spec,plan,data-model,quickstart,contracts/api-invitations,copy-deck-b,ux-checklist,research}.md`
      y `README.md` con límites, promoción/revocación, grandfathering, rol fijo y placeholder `ana`.
- [X] T117 [P] Documentar la enmienda constitucional en `.specify/memory/constitution.md` (v1.3.0,
      2026-12-15): permiso de administrador separado del rol familiar, reglas de padre/madre,
      revocación, límites gratuitos y reasignación.
- [X] T118 [P] Registrar la enmienda y la aclaración de T058 en `specs/003-ux-audit/audit.md`.

---

## Phase 27: Polish y validación de la enmienda 2026-12-15

**Purpose**: cerrar la Definición de Hecho de la enmienda.

- [X] T119 [P] Actualizar `frontend-{web,mobile}/__tests__/errors.test.ts` para el mensaje de límite
      de 5 integrantes.
- [X] T120 Ejecutar `docker compose run --rm --no-deps backend pytest -q` y confirmar suite verde.
- [X] T121 [P] Ejecutar `pnpm run typecheck && pnpm run lint` y suites Jest de web y móvil.
- [X] T122 [P] Ejecutar `node scripts/check-shared.mjs`, `node scripts/check-contrast.mjs`,
      `node scripts/check-ui.mjs` y `git diff --check`.

---

## Phase 28: Refresco automático de Familia (Enmienda 2026-12-15)

**Goal**: dejar de mostrar un código aceptado y mostrar al nuevo integrante sin recargar, per
FR-062 y UX-10.

**Independent Test**: con la pantalla Familia abierta y una invitación pendiente, al aceptarla desde
otra cuenta, el siguiente refresco automático (≤5 s) o el retorno de foco/visibilidad retira el
código y muestra a la persona nueva sin recargar.

- [X] T123 [P] [US3] Web: en `frontend-web/app/(app)/family/members/page.tsx` añadir refresco
      silencioso de familia e invitaciones cada 5 s mientras la página está visible y al recuperar
      foco/visibilidad; no mostrar carga inicial ni errores transitorios en segundo plano; retirar
      `createdInvitation` y `pendingCancellation` si el código deja de estar pendiente.
- [X] T124 [P] [US3] Móvil: replicar en `frontend-mobile/app/(app)/(tabs)/family/members.tsx` con
      `AppState` activo y listeners de retorno a primer plano.
- [X] T125 [P] [US3] Añadir pruebas en `frontend-web/__tests__/flows.test.tsx` y
      `frontend-mobile/__tests__/flows.test.tsx` que simulan el tick de refresco y verifican que el
      código aceptado desaparece y aparece el nuevo integrante sin recargar.
- [X] T126 [P] Actualizar `specs/003-ux-audit/{spec,plan,research,audit,quickstart,ux-checklist}.md`
      con FR-062, Phase 5, R18, la aclaración de sesión, el cierre de UX-10 y la verificación.

### Resultado de la ejecución (2026-12-15, Fase 28)

- Web: `flows.test.tsx` 42 passed; suite completa 217 passed / 1 fallo previo y ajeno
  (`movement-edit.test.tsx`, fecha del sistema); `typecheck` y `lint` en verde.
- Móvil: `flows.test.tsx` 35 passed; suite completa 218 passed / 35 suites; `typecheck` y `lint`
  en verde (21 warnings previos).
- Docs/spec: FR-062 y UX-10 alineados; sin cambios de backend ni copy compartido.

---

## Phase 29: Actualización híbrida WebSocket + REST (Enmienda 2026-12-16)

**Goal**: eliminar el polling de 5 s de la pantalla Familia y reflejar los cambios con baja latencia
mediante un WebSocket autenticado que solo señala invalidaciones, manteniendo REST como única fuente
de verdad y un respaldo de 30 s cuando no hay socket, per FR-062...FR-065, SC-022/SC-023 y UX-10.

**Independent Test**: con la pantalla Familia abierta y el socket conectado, al aceptar una
invitación o cambiar integrantes/roles/invitaciones desde otra cuenta, la pantalla se actualiza en
≤2 s sin recargar y sin intervalos de 5 s; al cortar el socket, el respaldo REST actualiza en ≤30 s
o al recuperar foco/visibilidad/`AppState`, y la reconexión usa backoff con jitter.

- [X] T127 [P] [US3] Backend: crear `backend/app/realtime/{__init__,manager,auth,events}.py` y
      `backend/app/api/v1/realtime.py`, registrar el router en `main.py`, añadir
      `get_session_factory` en `core/deps.py` y los ajustes `REALTIME_AUTH_TIMEOUT_SECONDS=5.0` /
      `REALTIME_MAX_MESSAGE_CHARS=4096` en `core/config.py`. Endpoint `/api/v1/ws/family`: auth por
      primer mensaje en ≤5 s (sin token en URL), validación de `Origin`, `ready` (`protocol: 1`),
      `ping`/`pong`, cierre por expiración (`4401`) y códigos `4400`/`4401`/`4403`/`4408`.
- [X] T128 [US3] Backend: publicar eventos best-effort tras `commit()` en `invitation_service`
      (crear/revocar/aceptar), `family_service` (promover, revocar, expulsar, salir, eliminar) y
      `user_service` (perfil, eliminar cuenta), cerrando conexiones afectadas con `4403` después del
      evento. Sin cambios de modelo, migraciones ni dependencias.
- [X] T129 [P] [US3] Backend: pruebas en `backend/tests/test_realtime.py` (handshake, auth
      inválida/caducada/timeout/refresh token, `Origin`, `ready`, heartbeat, expiración de conexión,
      aislamiento por familia, emisión por cada mutación, cierres tras expulsión/salida/eliminación y
      limpieza); sustituir `get_session_factory` y reiniciar el gestor en `conftest.py`.
- [X] T130 [P] [US3] Web: crear `frontend-web/lib/realtime.ts` y
      `frontend-web/hooks/useFamilyRealtime.ts` (URL ws/wss desde `NEXT_PUBLIC_API_URL`, auth por
      mensaje, heartbeat 25 s/10 s, backoff 1→30 s con jitter, contador de generación, `4401` →
      refrescar sesión una vez, `4403` → reconciliación, cierre al ocultar pestaña y refresco al
      volver).
- [X] T131 [P] [US3] Móvil: replicar cliente en `frontend-mobile/lib/realtime.ts` y
      `frontend-mobile/hooks/useFamilyRealtime.ts` con `EXPO_PUBLIC_API_URL`, `AppState` y resolución
      asíncrona del token.
- [X] T132 [US3] Web: en `frontend-web/app/(app)/family/members/page.tsx` integrar el hook, agrupar
      invalidaciones (~200 ms), evitar peticiones concurrentes duplicadas, eliminar el intervalo de
      5 s y dejar un respaldo REST de 30 s solo sin socket abierto.
- [X] T133 [US3] Móvil: integrar en `frontend-mobile/app/(app)/(tabs)/family/members.tsx` con
      paridad de comportamiento y respaldo de 30 s.
- [X] T134 [P] [US3] Web: añadir `frontend-web/__tests__/realtime.test.tsx` (6 pruebas) y actualizar
      `flows.test.tsx` con `FakeWebSocket` y verificación de respaldo 30000 sin 5000.
- [X] T135 [P] [US3] Móvil: añadir `frontend-mobile/__tests__/realtime.test.tsx` (6 pruebas) y
      actualizar `flows.test.tsx` (socket, `AppState` background/foreground, respaldo 30000 sin 5000).
- [X] T136 [P] Crear `specs/003-ux-audit/contracts/api-realtime.md` y añadir nota de invalidación
      realtime a `contracts/api-invitations.md`.
- [X] T137 [P] Enmendar `specs/003-ux-audit/{spec,plan,research,tasks}.md`: FR-062 reescrito,
      FR-063–FR-065, SC-022–SC-023, aclaración de sesión, Phase 6, R19 y Fase 29.
- [X] T138 [P] Actualizar `specs/003-ux-audit/{audit,quickstart,ux-checklist,data-model}.md`,
      `specs/003-ux-audit/checklists/requirements.md` y `README.md` con el canal híbrido.
- [X] T139 Ejecutar `docker compose run --rm --no-deps backend pytest -q`, `pnpm run typecheck`,
      `pnpm run lint` y suites Jest de web/móvil; `node scripts/check-shared.mjs`,
      `node scripts/check-contrast.mjs`, `node scripts/check-ui.mjs` y `git diff --check`.

## Phase 30: Bajas de administradores, X móvil y prueba realtime (Enmienda 2026-12-16)

**Goal**: impedir que un administrador expulse a otro, devolver la X de cancelación de invitaciones a
la cabecera móvil y añadir una prueba que demuestre que `invitations.changed` retira la tarjeta sin
esperar el respaldo de 30 s, per FR-050, FR-052, FR-055, SC-024/SC-025.

**Independent Test**: un administrador ve **Expulsar** solo en miembros normales y el backend rechaza
la baja de un administrador; la tarjeta de invitación móvil muestra la X arriba a la derecha; un
socket simulado que envía `invitations.changed` retira la tarjeta antes de 30 s.

- [X] T140 [P] [US3] Backend: en `remove_member`, rechazar objetivos con `role == admin` con `400`
      (`Admins cannot remove other admins`), mantener la autoexpulsión rechazada y eliminar la lógica
      de “al menos un administrador” de este endpoint; actualizar `tests/test_families.py`.
- [X] T141 [P] [US3] Shared: añadir `errors.details.adminCannotRemoveAdmin` en
      `shared/errors/error-keys.json` y `shared/i18n/{es,en}.json`; regenerar con
      `node scripts/generate-shared.mjs`.
- [X] T142 [P] [US3] Web: ocultar **Expulsar** en filas de administradores y actualizar
      `frontend-web/__tests__/flows.test.tsx`.
- [X] T143 [P] [US3] Móvil: ocultar **Expulsar** en filas de administradores y actualizar
      `frontend-mobile/__tests__/flows.test.tsx`.
- [X] T144 [P] [US3] Móvil: mover la cancelación de `InviteCode` a una X en la cabecera, quitar el
      botón inferior y actualizar `invite-code.test.tsx`.
- [X] T145 [US3] Móvil: extender `FakeWebSocket` y el mock de `getApiBaseUrl` en
      `frontend-mobile/__tests__/flows.test.tsx`; añadir la prueba de `invitations.changed` y
      renombrar la prueba de respaldo de 30 s.
- [X] T146 [P] [US3] Web: verificar la paridad de la X y mantener la prueba de regresión de
      `InviteCode`.
- [X] T147 [P] Enmendar `specs/003-ux-audit/{spec,plan,research,tasks,contracts/api-invitations,
      quickstart,ux-checklist,audit}.md` y `README.md` con FR-050/052/055, SC-024/025, R20 y los
      escenarios de verificación.
- [X] T148 Ejecutar backend, typecheck/lint y suites Jest de web/móvil; `check-shared`,
      `check-contrast`, `check-ui` y `git diff --check`.

## Dependencies & Execution Order (Fases 24–29)

- **Fase 24**: T103 → T104/T105/T106 → T107 → T108 (T104 y T105 comparten servicio; T106 depende de
  T105).
- **Fase 25**: T109 → T110/T111 → T112; T113 es independiente.
- **Fase 26**: T114 → T115; T116–T118 pueden ir en paralelo con la implementación.
- **Fase 27**: T119–T122 requieren Fases 24–26 completas.
- **Fase 28**: T123/T124 → T125; T126 puede ir en paralelo.
- **Fase 29**: T127 → T128 → T129; T130 → T132 → T134 y T131 → T133 → T135 en paralelo; T136–T138
  en paralelo con la implementación; T139 requiere todo lo anterior.
- **Fase 30**: T140/T141 → T142/T143; T144/T145/T146 pueden ir en paralelo; T147 en paralelo;
  T148 requiere todo lo anterior.

### Parallel Example: Fases 24–25

```bash
Task: "T103 constantes de límites en backend/app/models/membership.py"
Task: "T109 revokeAdmin en frontend-web/lib/api.ts y frontend-mobile/lib/api.ts"
Task: "T114 claves nuevas en shared/i18n/{es,en}.json y shared/errors/error-keys.json"
```

## Resultado de la ejecución (2026-12-15)

- Backend: `pytest -q` → **157 passed, 2 skipped**.
- Móvil: `typecheck` y `lint` sin errores (solo warnings previos de `set-state-in-effect`); suite
  **217 passed**, 35 suites.
- Web: `typecheck` y `lint` en verde; suite **216 passed**, con 1 fallo **previo y ajeno**
  (`movement-edit.test.tsx`, expectativa de fecha "octubre de 2026" desfasada por la fecha actual).
- Guardas: `check-shared` sincronizado, `check-contrast` 38 pares, `check-ui` 139 archivos y
  `git diff --check` limpio.
- Documentación: spec/plan/data-model/contrato/quickstart/copy-deck/checklist/research/README y
  constitución v1.3.0 alineados; tareas T103–T122 completadas.

## Resultado de la ejecución (2026-12-16, Fase 29)

- Backend: `pytest -q` → **179 passed, 2 skipped** (22 pruebas de realtime).
- Web: `realtime.test.tsx` 6 passed; `flows.test.tsx` 42 passed; typecheck y lint en verde.
- Móvil: `realtime.test.tsx` 6 passed; `flows.test.tsx` 35 passed; typecheck y lint en verde
  (solo warnings previos de `set-state-in-effect`).
- Guardas: `check-shared`, `check-contrast`, `check-ui` y `git diff --check` en verde.
- Docs: spec, plan, research, tasks, contrato realtime, audit, quickstart, ux-checklist,
  data-model, requirements y README alineados con la enmienda 2026-12-16.

## Resultado de la ejecución (2026-12-16, Fase 30)

- Backend: `pytest -q` → **179 passed, 2 skipped**; `remove_member` rechaza administradores con
  `400` y mantiene la baja de miembros normales (`test_admin_cannot_remove_another_admin`,
  `test_admin_can_remove_member`).
- Shared: `errors.details.adminCannotRemoveAdmin` en `shared/errors/error-keys.json` y
  `shared/i18n/{es,en}.json`; `node scripts/generate-shared.mjs` regenerado y `check-shared`
  sincronizado.
- Web: `typecheck` y `lint` en verde; `flows.test.tsx` 43 passed, incluida la prueba de que
  **Expulsar** no aparece para administradores; `invite-code.test.tsx` 6 passed; suite completa
  **224 passed** con 1 fallo previo y ajeno (`movement-edit.test.tsx`, fecha del sistema).
- Móvil: `typecheck` y `lint` sin errores (22 warnings previos de `set-state-in-effect`);
  `flows.test.tsx` 37 passed (incluye `invitations.changed` sin esperar 30 s y la ausencia de
  **Expulsar** para administradores); `invite-code.test.tsx` 6 passed con la X en la cabecera; suite
  completa **226 passed**, 36 suites.
- Guardas: `check-shared`, `check-contrast` (38 pares), `check-ui` (139 archivos) y
  `git diff --check` en verde.
- Docs: `spec.md` (FR-050/FR-052/FR-055, SC-024/SC-025 y aclaraciones), `plan.md` (Phase 7 y UX
  Gate), `research.md` (R20), `contracts/api-invitations.md` (dar de baja y copy), `quickstart.md`
  (Escenarios 8 y 12), `ux-checklist.md` (§14), `audit.md`, `checklists/requirements.md` y
  `README.md` alineados.

---

## Phase 31: Tarjeta "Puesta en marcha" y alineación de Invitaciones (Enmienda 2026-12-16, segunda)

**Goal**: la tarjeta **Puesta en marcha** de Home muestra mientras falte un paso y, con los tres
completos, se muestra una sola vez y se auto-oculta a los 30 s (sin volver a molestar salvo que un
paso vuelva a quedar incompleto); en la tarjeta **Invitaciones**, título, insignia de estado y X
quedan centrados en una sola línea. Per FR-066...FR-070, SC-026/SC-027 y
`contracts/api-setup-card.md`.

**Independent Test**: `quickstart.md` Escenarios 13 y 14 (mostrar/auto-ocultar/rearme de la tarjeta y
alineación del encabezado de `InviteCode` en web y móvil).

- [X] T149 [US4] Añadir `puesta_en_marcha_vista` (**booleano, no nulo, `server_default = false`**) a
      `Membership` en `backend/app/models/membership.py` y crear la migración
      `backend/alembic/versions/011_membership_setup_seen.py` (upgrade añade la columna con
      `server_default false`; downgrade la elimina; sin relleno de datos), dependiente de
      `010_invitation_revoked_at`.
- [X] T150 [US4] Exponer `puesta_en_marcha_vista` en la membresía de quien consulta dentro de
      `GET /families/me` (`backend/app/schemas/family.py` y `backend/app/services/family_service.py`),
      sin alterar el resto de la respuesta.
- [X] T151 [US4] Implementar `mark_setup_card_seen` en `backend/app/services/family_service.py` y
      exponer `POST /families/me/puesta-en-marcha/seen` en `backend/app/api/v1/families.py`:
      `204` idempotente, marca **solo** la propia membresía, `401` sin sesión, `403` sin membresía
      activa y `404` familia inactiva/inexistente; best-effort (sin evento de realtime necesario).
- [X] T152 [US4] Rearme: cuando una baja (`DELETE /families/me/members/{id}`), salida
      (`POST /families/me/leave`) o eliminación de cuenta deja la familia con **1 integrante activo**,
      reiniciar `puesta_en_marcha_vista` de los integrantes activos restantes en
      `backend/app/services/family_service.py` (FR-068).
- [X] T153 [P] [US4] Pruebas backend en `backend/tests/test_families.py`: valor por defecto `false` en
      membresía nueva; `seen` idempotente con `204`; `403` sin membresía; rearme al caer a 1 integrante
      activo y no rearme al pasar de 3 a 2.
- [X] T154 [P] [US4] Añadir `markSetupCardSeen()` a `frontend-web/lib/api.ts` y
      `frontend-mobile/lib/api.ts` (POST a §2 del contrato), y `puesta_en_marcha_vista: boolean` al tipo
      de la membresía en `frontend-web/lib/types.ts` y `frontend-mobile/lib/types.ts`.
- [X] T155 [US4] Web: en `frontend-web/app/(app)/page.tsx` mostrar la tarjeta mientras algún paso esté
      incompleto; con los tres completos y `!puesta_en_marcha_vista`, mostrarla una vez, arrancar un
      contador de 30 s, ocultarla con animación de salida y llamar a `markSetupCardSeen()`; no mostrarla
      si `puesta_en_marcha_vista` es `true`; cancelar el contador al desmontar; respetar
      `prefers-reduced-motion` (salida inmediata sin animación) (FR-066...FR-069).
- [X] T156 [P] [US4] Web: pruebas en `frontend-web/__tests__/flows.test.tsx` con temporizadores falsos:
      la tarjeta se ve con un paso pendiente; con los tres completos se auto-oculta a los 30 s, llama a
      `markSetupCardSeen()` una sola vez y no reaparece cuando la marca es `true`; `jest-axe` sin
      violaciones.
- [X] T157 [US4] Móvil: replicar T155 en `frontend-mobile/app/(app)/(tabs)/index.tsx` con `Animated`/
      `LayoutAnimation` condicionado por `AccessibilityInfo.isReduceMotionEnabled()`, temporizador de
      30 s cancelable y llamada a `markSetupCardSeen()`; respetar el estado `puesta_en_marcha_vista`.
- [X] T158 [P] [US4] Móvil: pruebas en `frontend-mobile/__tests__/flows.test.tsx` con el auto-ocultado a
      los 30 s, la llamada única a `markSetupCardSeen()` y la no reaparición con la marca en `true`.
- [X] T159 [P] [US3] Web: en `frontend-web/components/family/InviteCode.tsx`, asegurar que el
      encabezado centra verticalmente el título **Código de invitación**, la insignia y la X en una
      sola línea, y que el título se trunca (`min-w-0 truncate`) antes de mover la insignia o la X
      (FR-070).
- [X] T160 [P] [US3] Móvil: en `frontend-mobile/components/family/InviteCode.tsx`, neutralizar el
      `alignSelf: "flex-start"` del `Badge` **solo** en la cabecera (envoltorio con alineación centrada,
      sin tocar el `Badge` global), con `numberOfLines={1}` y truncado del título, para que título,
      insignia y X queden centrados verticalmente en una sola línea (FR-070, SC-027).
- [X] T161 [P] [US3] Pruebas de encabezado en `frontend-web/__tests__/invite-code.test.tsx` y
      `frontend-mobile/__tests__/invite-code.test.tsx`: el bloque renderiza título, insignia y X en la
      misma fila, sin desalineación, con `jest-axe`; verificar que no hay regresión en otros usos del
      `Badge`.
- [X] T162 [P] Enmendar la documentación de la enmienda: `specs/003-ux-audit/{spec,plan,research,
      data-model,quickstart,ux-checklist,tasks,audit}.md`, `contracts/api-setup-card.md`,
      `checklists/requirements.md` y `README.md` con FR-066...FR-070, SC-026/SC-027, R21/R22 y los
      escenarios de verificación (ya redactados; confirmar consistencia y enlazar desde `README.md`).
- [X] T163 Ejecutar y registrar: `docker compose exec backend pytest -q`; `pnpm run typecheck && pnpm
      run lint && pnpm test` en `frontend-web` y `frontend-mobile`; `node scripts/check-shared.mjs`,
      `node scripts/check-ui.mjs`, `node scripts/check-contrast.mjs` y `git diff --check`.

## Resultado de la ejecución (2026-12-16, Fase 31)

- Backend: migración `011_membership_setup_seen` aplicada en PostgreSQL (`alembic upgrade head`);
  `pytest -q` → **187 passed, 3 skipped**. Nuevas pruebas en `test_families.py`: valor por defecto
  `false`, `seen` idempotente y solo de la propia membresía, `401`/`403`/`404`, rearme al caer a 1
  integrante activo (baja, salida y eliminación de cuenta) y no rearme al pasar de 3 a 2.
- Web: `typecheck` y `lint` en verde; suite completa **233 passed** (33 suites), incluidas las
  pruebas de la tarjeta (visible con paso pendiente, auto-ocultado a los 30 s con temporizadores
  falsos, `markSetupCardSeen()` una sola vez, oculta con la marca en `true` y `jest-axe` sin
  violaciones) y del encabezado de `InviteCode` (una fila, truncado y `jest-axe`).
- Móvil: `typecheck` sin errores y `lint` con 0 errores (22 warnings previos de
  `set-state-in-effect`); suite completa **233 passed** (36 suites), incluidas las pruebas de
  auto-ocultado a los 30 s + 200 ms, llamada única a `markSetupCardSeen()`, no reaparición con la
  marca en `true` y alineación/truncado del encabezado con regresión del `Badge` global.
- Guardas: `check-shared` sincronizado, `check-ui` (139 archivos), `check-contrast` (38 pares) y
  `git diff --check` en verde.
- Docs: `spec.md`, `plan.md`, `research.md` (R21/R22), `data-model.md`, `quickstart.md` (Escenarios
  13 y 14), `ux-checklist.md` (§15), `audit.md`, `contracts/api-setup-card.md`,
  `checklists/requirements.md`, `README.md` (enlaces al contrato y al quickstart) y este archivo
  alineados.
- Pendiente/manual: Escenarios 13 y 14 en móvil/dispositivo real y validación manual de
  T032/T033/T049 en iOS/Android (la parte web de ambos escenarios y de esas tareas quedó cubierta
  por Playwright el 2026-12-16; ver `audit.md` §8); T056 sigue fuera de alcance.

---

## Dependencies & Execution Order (Fase 31)

- **Backend**: T149 → T150/T151; T152 requiere T149; T153 requiere T149–T152.
- **Contrato de cliente**: T154 requiere T151/T150 (endpoint y campo).
- **Home**: T155 (web) y T157 (móvil) requieren T154; T156/T158 requieren su implementación.
- **Invitaciones**: T159/T160 son independientes entre sí y del backend (solo UI); T161 requiere ambas.
- **Cierre**: T162 en paralelo; T163 requiere todo lo anterior.

### Parallel Example: Fase 31

```bash
Task: "T154 markSetupCardSeen() y tipo de membresía en frontend-web/lib/api.ts y frontend-mobile/lib/api.ts"
Task: "T159 alineación del encabezado en frontend-web/components/family/InviteCode.tsx"
Task: "T160 alineación del encabezado en frontend-mobile/components/family/InviteCode.tsx"
```

## Implementation Strategy (Fase 31)

1. **Backend primero** (T149–T153): columna + migración, endpoint y rearme; validar con `pytest`.
2. **Cliente** (T154) y **Home** (T155–T158): el auto-ocultado se puede validar en web y móvil en
   paralelo.
3. **Invitaciones** (T159–T161) en paralelo, sin dependencia del backend.
4. **Cierre** (T162–T163): documentación y verificación completa.

---

## Phase 32: Reaparición en Home abierto y copy del tercer paso (Enmienda 2026-12-17)

**Goal**: la tarjeta **Puesta en marcha** vuelve a mostrarse sin recargar en Home cuando la familia
vuelve a 1 integrante activo tras una baja, aunque la tarjeta ya se hubiera autoocultado en esa
sesión; el tercer paso completado muestra **Integrantes agregados** / **Members added** y el
pendiente conserva **Agregar integrantes a tu familia** / **Add members to your family**, sin conteo.
Per FR-068, FR-071, SC-026, `contracts/api-setup-card.md`, `quickstart.md` Escenario 13 y R23.

**Independent Test**: `quickstart.md` Escenario 13: con Home abierto y la tarjeta ya autoocultada,
dar de baja al último integrante adicional y volver a Home; la tarjeta reaparece sin recargar con el
paso pendiente y al recompletar los tres pasos muestra **Integrantes agregados** una vez más.

### Implementation for Phase 32 (US4)

- [X] T164 [P] [US4] Actualizar el copy compartido en `shared/i18n/es.json` y `shared/i18n/en.json`:
      `dashboard.checkInviteDone` pasa a **Integrantes agregados** / **Members added** (sin `{count}`);
      `dashboard.checkInvite` permanece **Agregar integrantes a tu familia** / **Add members to your
      family**; regenerar los mensajes de web/móvil con `node scripts/generate-shared.mjs`.
- [X] T165 [US4] Web: en `frontend-web/app/(app)/page.tsx`, revalidar `GET /families/me` de forma
      silenciosa (sin `loading` inicial ni errores transitorios) al volver a Home/enfocar, al
      recuperar `visibilitychange` y al recibir `family.changed` mediante `useFamilyRealtime`;
      reiniciar `checklistDismissed`, `checklistExiting`, timers/animación y `markedSeenFor` cuando
      el estado revalidado tenga un paso incompleto (`member_count === 1` o
      `puesta_en_marcha_vista === false`), de modo que la tarjeta reaparezca y pueda volver a marcarse
      (FR-067, FR-068).
- [X] T166 [P] [US4] Web: ampliar `frontend-web/__tests__/flows.test.tsx` con temporizadores falsos:
      con la tarjeta ya autoocultada y `getFamily` revalidado a 1 integrante activo (por foco,
      visibilidad o mensaje `family.changed` con socket simulado), la tarjeta reaparece sin recargar;
      al recompletar los tres pasos se muestra una vez más y `markSetupCardSeen()` se llama de nuevo;
      comprobar copy pendiente **Agregar integrantes a tu familia** y completo **Integrantes
      agregados**; `jest-axe` sin violaciones.
- [X] T167 [US4] Móvil: replicar T165 en `frontend-mobile/app/(app)/(tabs)/index.tsx` con
      `useFamilyRealtime` (incluido `AppState` activo) y foco de la pestaña Home; reiniciar el estado
      local de ocultado/anulación de `Animated` y el ref de marcado al volver a un paso incompleto,
      respetando `useReducedMotion` y el copy actualizado (FR-068, FR-071).
- [X] T168 [P] [US4] Móvil: ampliar `frontend-mobile/__tests__/flows.test.tsx` con el mismo escenario
      de reaparición en Home abierto (foco/`AppState`/`family.changed`), re-marcado al recompletar y
      verificación de ambos copys del tercer paso en español e inglés.
- [X] T169 [P] [US4] Pruebas adicionales de i18n en `frontend-web/__tests__/i18n.test.ts` (o suite
      compartida equivalente): confirmar que `dashboard.checkInviteDone` no contiene `{count}` y que
      existen las cadenas en español e inglés; ejecutar `node scripts/check-shared.mjs`.
- [X] T170 Verificar y registrar la enmienda: `pnpm run typecheck && pnpm run lint && pnpm test` en
      `frontend-web` y `frontend-mobile`; `node scripts/check-shared.mjs`, `node scripts/check-ui.mjs`,
      `node scripts/check-contrast.mjs` y `git diff --check`; comprobar que la documentación
      (`spec.md`, `plan.md`, `research.md` R23, `data-model.md`, `quickstart.md` Escenario 13,
      `copy-deck-b.md`, `ux-checklist.md` §16 y `contracts/api-setup-card.md`) es coherente con la
      implementación.

**Pruebas / verificación**: sin cambios de backend ni migraciones; la regresión se valida con las
suites web y móvil y con las guardas de shared/UI/contraste.

## Dependencies & Execution Order (Fase 32)

- **Copy**: T164 no depende de nada; regenera los mensajes compartidos que consumen web y móvil.
- **Home**: T165 (web) y T167 (móvil) requieren T164 para el copy final; son independientes entre sí.
- **Pruebas**: T166 requiere T165 y T164; T168 requiere T167 y T164; T169 requiere T164.
- **Cierre**: T170 requiere T164–T169.

### Parallel Example: Fase 32

```bash
Task: "T164 actualizar dashboard.checkInviteDone en shared/i18n/{es,en}.json y regenerar mensajes"
Task: "T165 revalidación silenciosa y reset local en frontend-web/app/(app)/page.tsx"
Task: "T167 revalidación silenciosa y reset local en frontend-mobile/app/(app)/(tabs)/index.tsx"
```

## Implementation Strategy (Fase 32)

1. **Copy** (T164) y regeneración de mensajes.
2. **Home web y móvil** (T165, T167) en paralelo, reutilizando `useFamilyRealtime` y la revalidación
   silenciosa existente de Familia.
3. **Pruebas** (T166, T168, T169) y **cierre** (T170) con verificación completa.

