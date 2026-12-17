# Implementation Plan: Ciclo de vida de la familia (Día 1)

**Branch**: `003-ux-audit` | **Date**: 2026-11-20 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/003-ux-audit/spec.md`

**Alcance de este plan**: B1 (entrada, perfil mínimo, crear/unirse con consecuencias) ya está
implementado y se trata como comportamiento de referencia, con un ajuste pendiente: la pantalla de
elegir familia pasa a jerarquía **contextual** (FR-029/FR-030) y se aplica el copy cálido
(FR-032/FR-033). El trabajo planificado es **B2 ampliado**: el rol viaja con la invitación, el
catálogo se amplía a tío/abuelo/otro y el vínculo familiar solo aparece con **Otro**.

Se añade además la **puerta de entrada** (FR-034/FR-035, SC-012): sin sesión la app nunca muestra el
ciclo de familia, el login es la primera pantalla y la secuencia es login → perfil mínimo (solo si
falta) → ciclo de familia → Home, conservando el código de invitación a través del login.

Se incorpora además el **wizard de crear familia** (FR-036...FR-044, SC-013...SC-016): el alta pasa de un
formulario único a tres pasos guiados en una sola ruta, con borrador persistido en cliente
(`zustand` + `persist`). Es la primera pieza que ejercita la decisión de estado de cliente reservada
para la spec 004.

**Enmienda 2026-12-01** (FR-052...FR-055): cancelación de invitaciones pendientes desde el listado,
orden de la lista de integrantes por rol, fila única del integrante en móvil y centrado del modal de
invitar en web. Ver `Phase 3 — Enmienda 2026-12-01` y las decisiones R15–R17 en `research.md`.

**Enmienda 2026-12-15** (FR-056...FR-061): límite gratuito de **5 integrantes activos** y **2
administradores activos**, promoción de miembros a administradores, revocación reservada a padre/madre
sobre administradores promovidos no padre/madre, rol familiar fijo, grandfathering de familias por
encima de los límites y placeholder de nombre visible `ana`. Ver `Phase 4 — Enmienda 2026-12-15`.

**Enmienda 2026-12-15 · refresco automático** (FR-062, UX-10): primera solución con revalidación
periódica de Familia para retirar un código aceptado y mostrar a la persona nueva sin recargar. Se
conserva como antecedente en `Phase 5 — Refresco automático de Familia` y `R18` en `research.md`.

**Enmienda 2026-12-16 · actualización híbrida WebSocket + REST** (FR-062...FR-065, SC-022/SC-023,
UX-10): sustituye el polling de 5 s por un WebSocket autenticado que solo señala invalidaciones y
mantiene REST como única fuente de verdad. Sin socket abierto, respaldo REST cada 30 s; al recuperar
foco/visibilidad/`AppState` se refresca una vez y se reconecta. Sin cambios de modelo de datos,
migraciones, dependencias, tokens visuales ni copy. Ver `Phase 6 — Actualización híbrida WebSocket +
REST` y `R19` en `research.md`.

**Enmienda 2026-12-17 · reaparición en Home abierto y copy del tercer paso** (FR-068, FR-071):
al rearmarse la tarjeta **Puesta en marcha** (la familia vuelve a 1 integrante activo), Home reinicia
su ocultado local y la tarjeta reaparece sin recargar al revalidar la familia (volver a Home,
recuperar foco/visibilidad o recibir `family.changed`). El tercer paso muestra **Integrantes
agregados** / **Members added** cuando está completo y conserva **Agregar integrantes a tu familia**
/ **Add members to your family** mientras está pendiente, sin conteo. Sin cambios de backend,
migraciones ni dependencias. Ver `Phase 9 — Reaparición y copy de Puesta en marcha` y `R23` en
`research.md`.

## Summary

Quien invita declara el rol de la persona invitada (`padre`, `madre`, `hijo`, `hija`, `tío`,
`abuelo` u `otro`) al generar un código de un solo uso. Ese rol se guarda con la invitación y se
aplica al unirse: padre/madre → administrador permanente mientras estén activos (ocupan plaza de las
2 disponibles); hijo/hija/tío/abuelo/otro → miembro, promovible a administrador. El rol familiar es
fijo después de unirse; solo se gestiona el permiso de administración. El **vínculo
familiar** es texto libre, obligatorio solo cuando el rol es **Otro**, y no se muestra ni se envía
con cualquier otro rol. Quien se une deja de elegir rol; su pantalla queda con un solo campo. Los
códigos ya emitidos sin rol incorporan como miembro.

Enfoque técnico: dos columnas nullable en `invitations` (rol familiar y parentesco), una migración
Alembic que **amplía el enum de PostgreSQL** (`familyroleenum` con tío/abuelo/otro), validación
cruzada en Pydantic (`parentesco` obligatorio si y solo si `rol_familiar == otro`), y
`join_invitation` derivando la membresía desde la invitación. Web y móvil amplían el selector,
ocultan el campo de vínculo salvo en **Otro**, y aplican el copy cálido acordado.

La pantalla de elegir familia se vuelve contextual: con código pendiente, "unirme" es la primaria y
se confirma con el código ya cargado; sin código, "crear familia" es la primaria. Quien trae código
no pasa por la elección porque el login lo lleva directo a unirse.

La **puerta de entrada** se hace explícita en `useAuthGuard` (web y móvil): sin sesión se muestra el
login y nunca las pantallas del ciclo (elegir, crear, unirse); el login preserva el código de
invitación pendiente y, al autenticarse, entra directo a unirse. La secuencia queda fijada como
login → perfil mínimo (solo si falta) → ciclo de familia → Home (FR-034, FR-035, SC-012).

## Technical Context

**Language/Version**: Python 3.11+ (backend), TypeScript 5.x (Next.js 15 y Expo/React Native)

**Primary Dependencies**: FastAPI, Pydantic v2, SQLAlchemy 2, Alembic, PostgreSQL; Next.js 15,
next-intl; Expo Router, i18n-js; `zustand` ^5 (estado de cliente: borrador del wizard)

**Storage**: PostgreSQL (columnas en `invitations`; columna `puesta_en_marcha_vista` en `memberships`;
ampliación del tipo enum `familyroleenum`; sin tablas nuevas)

**Testing**: pytest (backend), Jest + Testing Library (web y móvil), `jest-axe` (accesibilidad)

**Target Platform**: navegador (web) e iOS/Android (móvil)

**Project Type**: monorepo web + móvil + API

**Performance Goals**: generar un código y unirse responden en menos de 1 s percibido en uso normal;
la pantalla de invitar se renderiza sin esperas adicionales y el campo de vínculo aparece sin
recargar

**Constraints**: máximo 5 integrantes activos y 2 administradores activos por familia (plan gratuito);
códigos de un solo uso con 7 días de validez; una sola moneda por familia (sin cambios); rol familiar
inmutable tras unirse (solo cambia el permiso de administración); la entrada
exige sesión y respeta el orden login → perfil → ciclo → Home (FR-034/FR-035); el código de
invitación pendiente se conserva a través del login (FR-030); el wizard de crear familia hace una
sola llamada a `POST /families` al confirmar el paso 3 (FR-041); verificación responsive en
375/768/1024/1440 (web) e iOS/Android (móvil); gate UX de `ux-checklist.md` y `docs/ux-playbook.md` §10

**Scale/Scope**: 2 cambios de contrato (invitaciones y tarjeta **Puesta en marcha**), 2 migraciones
(enum + columnas de invitación y `memberships.puesta_en_marcha_vista`), 2 pantallas de invitación
(web/móvil), 2 pantallas de elección/creación de familia, guard de entrada en web y móvil con
pruebas de gating, Home (copy de invitación y tarjeta **Puesta en marcha**), copy nuevo para
7 roles y 3 copys de flujo en español e inglés

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principio | Cumple | Verificación |
| --- | --- | --- |
| I. Naturaleza y alcance | ✅ | El trabajo está en `spec.md`; finanzas quedan para la spec 004 |
| II. Stack obligatorio | ✅ | FastAPI + SQLAlchemy + PostgreSQL, Next.js, Expo; se añade **una** dependencia de cliente (`zustand`) justificada para el borrador del wizard y el piloto de estado de la spec 004 |
| III. Reglas de dominio | ✅ | Enmienda 2026-12-15: el permiso de administrador es independiente del rol familiar; padre/madre son administradores permanentes, el resto entra como miembro y puede promoverse mientras haya plaza (máx. 2); moneda única intacta |
| IV. No objetivos | ✅ | Sin bancos, pagos, SMS ni PDF |
| V. Estructura y errores | ✅ | Códigos 400/403/409/422; validación de rol y vínculo en backend; mensajes traducidos |
| VI. Cero código sombra | ✅ | `specs/003-ux-audit/spec.md` aprobada antes de tocar modelo y UI |
| Identidad de marca | ✅ | Solo "Kitho" en textos nuevos |
| UX (`kitho-ux` / playbook §10) | ✅ | Una acción primaria, 8 estados, copy es/en, tokens, AA, sin jerga; ver `ux-checklist.md` |

Sin violaciones: no se requiere sección de complejidad adicional.

La puerta de entrada (FR-034/FR-035) refuerza el Principio V: ninguna pantalla del ciclo se muestra
sin sesión y el backend sigue siendo la autoridad (los endpoints exigen token).

## Project Structure

### Documentation (this feature)

```text
specs/003-ux-audit/
├── plan.md              # Este archivo
├── research.md          # Fase 0
├── data-model.md        # Fase 1
├── quickstart.md        # Fase 1
├── contracts/
│   ├── api-invitations.md
│   └── api-setup-card.md
├── spec.md              # Fuente de verdad
├── audit.md            # Hallazgos y secuencia
├── decision-day-one.md  # D0–D5
├── copy-deck-b.md       # Copy B1/B2 es/en (incluye roles y vínculo condicional)
└── ux-checklist.md      # Gate de la skill kitho-ux (B2 ampliado)
```

### Source Code (repository root)

```text
backend/
├── alembic/versions/              # migración: rol y parentesco en invitations
└── app/
    ├── models/invitation.py       # columnas nuevas
    ├── schemas/invitation.py      # CreateInvitationRequest / JoinInvitationRequest
    ├── services/invitation_service.py
    └── api/v1/invitations.py

frontend-web/
├── hooks/useAuthGuard.ts                  # puerta de entrada: login primero, ciclo requiere sesión (FR-034/FR-035)
├── app/(auth)/auth/login/page.tsx         # login con valor; conserva el código de invitación pendiente
├── lib/session.ts                         # código pendiente + reconciliación de familia
├── app/(app)/family/members/page.tsx      # selector ampliado + vínculo condicional
├── app/(onboarding)/family/select/page.tsx # jerarquía contextual (FR-029/B1)
├── app/(onboarding)/family/create/page.tsx # wizard de 3 pasos (FR-036...FR-044)
├── lib/store/familyDraft.ts               # borrador zustand + persist del wizard
├── components/ui/Stepper.tsx              # progreso del wizard (nuevo en el inventario)
├── app/(app)/page.tsx                     # copy "Agregar integrantes a tu familia"
├── components/family/InviteCode.tsx       # muestra el rol de la invitación
├── lib/api.ts                             # payload de createInvitation
├── lib/types.ts                           # FamilyRole ampliado
└── __tests__/flows.test.tsx

frontend-mobile/
├── hooks/useAuthGuard.ts                  # puerta de entrada: login primero, ciclo requiere sesión (FR-034/FR-035)
├── app/(auth)/auth/login.tsx              # login con valor; conserva el código de invitación pendiente
├── lib/session.ts                         # código pendiente + reconciliación de familia
├── app/(app)/(tabs)/family/members.tsx    # selector ampliado + vínculo condicional
├── app/(onboarding)/family/select.tsx     # jerarquía contextual (FR-029/B1)
├── app/(onboarding)/family/create.tsx     # wizard de 3 pasos (FR-036...FR-044)
├── lib/store/familyDraft.ts               # borrador zustand + persist del wizard
├── components/ui/Stepper.tsx              # progreso del wizard (nuevo en el inventario)
├── app/(app)/(tabs)/index.tsx             # copy "Agregar integrantes a tu familia"
├── components/family/InviteCode.tsx
├── lib/api.ts
├── lib/types.ts                           # FamilyRole ampliado
└── __tests__/flows.test.tsx

shared/i18n/{es,en}.json                   # claves nuevas (generadas a ambos frontends)
```

**Structure Decision**: se respeta el monorepo existente. El backend es la autoridad del rol y del
vínculo; los frontends solo declaran el rol al invitar, ocultan el vínculo salvo en **Otro** y lo
muestran. El wizard de creación añade dos piezas por app (`lib/store/familyDraft.ts` y
`components/ui/Stepper.tsx`), ambas duplicadas web/móvil como el resto de `lib/`; el backend no
cambia.

## Phase 0 — Research

Ver [research.md](./research.md). Decisiones: rol persistido en la invitación, contrato de unión sin
rol, default de menor privilegio en el selector, códigos heredados como miembros, catálogo ampliado
de roles, vínculo condicional, copys cálidos y puerta de entrada con el orden login → perfil → ciclo
→ Home (R12).

## Phase 1 — Design

- [data-model.md](./data-model.md): entidades, enum ampliado, regla del vínculo y transiciones.
- [contracts/api-invitations.md](./contracts/api-invitations.md): contrato de crear invitación,
  listar y unirse, con validación condicional.
- [quickstart.md](./quickstart.md): escenarios ejecutables de validación end-to-end.
- [ux-checklist.md](./ux-checklist.md): gate de la skill `kitho-ux` actualizado.
- [copy-deck-b.md](./copy-deck-b.md): textos finales es/en.

## Phase 2 — Wizard de crear familia (diseño)

- **Pasos**: 1 Nombre · 2 Moneda · 3 Rol + resumen.
- **Ruta**: única (`family/create`), `step` en el store; `POST /families` al confirmar el paso 3.
- **Store** (`lib/store/familyDraft.ts`, duplicado web/móvil): `{step, nombre, moneda, rolFamiliar,
  setField, next, back, reset}` con `persist` (`kitho_family_draft`). Web: `localStorage` +
  `skipHydration`/`rehydrate` para evitar mismatch SSR. Móvil: adapter sobre `lib/storage.ts`.
- **Componente** `Stepper` en `components/ui` (web y móvil): `progressbar`, `aria-current="step"`,
  live region "Paso n de 3"; tokens-only.
- **Matriz de estados**: carga inicial (detección de moneda), carga de acción (crear), vacío (n/a
  justificado), error de carga (detección), error de acción local, sin permiso (n/a), éxito,
  offline/timeout.

## Phase 3 — Enmienda 2026-12-01: invitaciones e integrantes

**Alcance**: FR-052 (cancelar/revocar invitación), FR-053 (orden por rol), FR-054 (fila única móvil) y
FR-027/FR-028 (modal centrado y fila sin desborde). No introduce dependencias nuevas ni tablas nuevas.

**Technical Context (delta)**

- **Storage**: una columna nullable `invitations.revocada_en` (migración `010_invitation_revoked_at`);
  sin tablas nuevas.
- **Contract**: `DELETE /families/me/invitations/{id}` (204) y `GET /families/me/invitations` excluye
  usadas, caducadas y revocadas; el unirse con un código revocado responde `400` con motivo propio.
- **UI**: sin librerías nuevas; se reutilizan `Dialog`, `InviteCode`, `IconButton` y los tokens.

**Diseño**

1. **Revocación**: servicio `revoke_invitation` con permiso de administrador; comprueba que la
   invitación sea pendiente (`409` si usada/caducada); marca `revocada_en`; idempotente sobre una ya
   revocada. La unión y el listado filtran `revocada_en IS NULL`.
2. **UI de cancelar**: en web y móvil, cada fila añade un `IconButton` con X en la cabecera
   (`family.cancelInvitation` / `family.deleteInvitationCode`) y su confirmación destructiva que
   nombra el rol. Copiar y Compartir quedan en el bloque de acciones; en móvil se apilan a ancho
   completo. Éxito y error se anuncian junto a la tarjeta; sin conexión la acción se bloquea con
   explicación.
3. **Orden**: helper `sortMembersByRole(members, locale)` en `lib/` de cada frontend, con el rango de
   R16 y desempate con `Intl.Collator`; se aplica antes de renderizar en web y móvil.
4. **Fila única (web y móvil)**: en móvil, `member` sin `flexWrap`; `memberIdentity` con
   `flex: 1, minWidth: 0`; `memberActions` con `flexShrink: 0`; nombre y rol con elipsis (el rol se
   recorta antes). En web, el `<li>` pierde `flex-col`/`sm:flex-row`, la identidad es
   `min-w-0 flex-1`, nombre y rol `truncate`, y lápiz/flecha/X viven en un contenedor
   `shrink-0 flex-nowrap`; sin segunda fila a 320–1440 px.
5. **Modal web**: `Dialog.tsx` con `m-auto` (centrado nativo restaurado) y `max-h`/`overflow` interno.

**Archivos**

```text
backend/
├── alembic/versions/010_invitation_revoked_at.py
├── app/models/invitation.py            # revocada_en
├── app/schemas/invitation.py           # estado de cancelación si aplica
├── app/services/invitation_service.py  # revoke_invitation + filtros
└── app/api/v1/invitations.py           # DELETE /families/me/invitations/{id}

frontend-web/
├── components/ui/Dialog.tsx            # m-auto + scroll interno
├── app/(app)/family/members/page.tsx   # X + confirmación + orden + fila única
├── lib/api.ts                          # cancelInvitation
├── lib/members.ts                      # sortMembersByRole (nuevo)
└── __tests__/flows.test.tsx / invite-code.test.tsx

frontend-mobile/
├── app/(app)/(tabs)/family/members.tsx # fila única, X, orden
├── lib/api.ts                          # cancelInvitation
├── lib/members.ts                      # sortMembersByRole (nuevo)
└── __tests__/flows.test.tsx

shared/i18n/{es,en}.json                # family.cancelInvitation*
```

**Matriz de estados (nuevas acciones)**

| Estado | Cancelar invitación |
| --- | --- |
| Carga de acción | X en la cabecera (web y móvil) muestra spinner y se deshabilita mientras revoca |
| Éxito | fila desaparece; mensaje junto a la tarjeta |
| Error local | mensaje con reintento, sin perder la fila |
| Sin permiso | la acción no existe para quien no administra |
| Offline | acción bloqueada con explicación |

**Constitution Check (enmienda)**: sin violaciones. La autoridad de permisos y estado sigue en el
backend (Principio V); cero dependencias o valores visuales nuevos (Principios II y UX); la revocación
es aditiva y reversible (`downgrade` elimina la columna).

## Phase 4 — Enmienda 2026-12-15: límites de plan gratuito y administración

**Alcance**: FR-056...FR-061 (límite de 5 integrantes activos, máximo 2 administradores, promoción
y revocación de administración, rol familiar fijo, grandfathering y placeholder `ana`). No introduce
dependencias ni tablas nuevas; los límites viven como constantes de dominio y son validados en
backend.

**Technical Context (delta)**

- **Storage**: sin migraciones; solo columnas existentes (`memberships.role`, `memberships.rol_familiar`,
  `memberships.estado`).
- **Contract**: `POST /api/v1/families/me/members/{user_id}/promote` existente gana validación de
  límite de 2 administradores e idempotencia; nuevo `POST
  /api/v1/families/me/members/{user_id}/revoke-admin`; las invitaciones y uniones validan 5
  integrantes y 2 administradores y bloquean familias heredadas por encima de los límites.
- **UI**: sin librerías nuevas; reutiliza `IconButton` (con `hint` accesible en móvil),
  `ConfirmDialog`/`Dialog` y los tokens existentes.
- **Copy**: `shared/i18n/{es,en}.json` y `shared/errors/error-keys.json`; artefactos regenerados con
  `scripts/generate-shared.mjs`; placeholder `profile.displayNamePlaceholder = "ana"`.

**Diseño**

1. **Reglas de dominio**: `FAMILY_MEMBER_LIMIT = 5`, `FAMILY_ADMIN_LIMIT = 2`, `PARENT_ROLES =
   {padre, madre}`. `promote_member` bloquea la familia, valida administrador activo, es idempotente
   si el objetivo ya es admin y rechaza con `400` si hay 2 administradores. `revoke_member_admin`
   exige administrador con rol padre/madre, rechaza autodegradación y objetivos padre/madre, y
   degrada a miembro solo a administradores promovidos no padre/madre.
2. **Invitaciones y uniones**: `create_invitation` y `join_invitation` bloquean si hay 5 integrantes
   activos o si ya hay 2 administradores (y la invitación es padre/madre para el caso de admin); si
   la familia heredada supera 2 administradores, bloquean cualquier invitación/unión; si supera 5
   integrantes, bloquean invitaciones/uniones. No se expulsan ni degradan integrantes existentes.
3. **Reasignación**: `_reassign_admin_if_needed` se mantiene: solo si al salir/eliminar cuenta queda
   0 administradores activos, se promueve al integrante activo más antiguo; si queda al menos uno,
   no se toca nada.
4. **UI web y móvil**: acciones de fila con flecha ascendente (promover), flecha descendente (revocar
   administración, visible solo si quien mira es padre/madre administrador y el objetivo es admin
   promovido no padre/madre) y X (expulsar). En móvil las acciones se agrupan pegadas a la derecha y
   nunca envuelven a una segunda fila. Promover se deshabilita con 2 administradores; invitar se
   deshabilita con 5 integrantes; invitar padre/madre se bloquea con 2 administradores con aviso
   local. Revocar pide confirmación que nombra a la persona.
5. **Placeholder**: `profile.displayNamePlaceholder` exactamente `ana` en es/en.

**Archivos**

```text
backend/
├── app/models/membership.py             # constantes de límite y PARENT_ROLES
├── app/services/family_service.py       # promote límite + revoke_member_admin
├── app/services/invitation_service.py   # límites y grandfathering
├── app/api/v1/families.py               # endpoint revoke-admin
└── tests/test_families.py / test_invitations.py

frontend-web/
├── app/(app)/family/members/page.tsx    # revocar, límites y deshabilitados
├── lib/api.ts                           # revokeAdmin
└── __tests__/flows.test.tsx

frontend-mobile/
├── app/(app)/(tabs)/family/members.tsx  # revocar, límites y grupo de acciones compacto
├── components/ui/IconButton.tsx         # hint accesible
├── lib/api.ts                           # revokeAdmin
└── __tests__/flows.test.tsx

shared/
├── errors/error-keys.json
└── i18n/{es,en}.json
```

**Matriz de estados (nuevas acciones)**

| Estado | Promover | Revocar administración |
| --- | --- | --- |
| Carga de acción | control con spinner y deshabilitado | control con spinner y deshabilitado |
| Éxito | mensaje local junto a Integrantes | mensaje local junto a Integrantes |
| Error local | mensaje traducido; cupo no consumido | mensaje traducido; permiso intacto |
| Sin permiso | no visible para quien no administra | solo visible para administrador padre/madre sobre admin promovido no padre/madre |
| Límite | deshabilitado y aviso con 2 administradores | disponible mientras el objetivo sea promovido no padre/madre |
| Offline | bloqueado con explicación | bloqueado con explicación |

**Constitution Check (enmienda)**: se documenta/actualiza la redacción de "Administrador
(Padre/Madre)" en `.specify/memory/constitution.md` (v1.3.0) para reflejar que la administración es
un permiso que padre/madre tienen siempre y que otros miembros pueden recibir y perder según las
reglas; la autoridad sigue en backend (Principio V), sin dependencias ni valores visuales nuevos.

## Phase 5 — Refresco automático de Familia (Enmienda 2026-12-15) · antecedente

> Sustituida por Phase 6 (2026-12-16): el intervalo de 5 s se elimina y se reemplaza por señal
> WebSocket + respaldo REST de 30 s. Se conserva esta fase como registro histórico y la revalidación
> silenciosa, el foco/`AppState` y el manejo de `createdInvitation`/`pendingCancellation` siguen
> vigentes en la Fase 6.

**Alcance original**: FR-062 y UX-10. Sin cambios de backend, contrato, modelo de datos ni copy
compartido.

**Diseño**

1. **Web**: intervalo de 5 s mientras `document.visibilityState === "visible"` y listeners de
   `focus`/`visibilitychange`. Revalida `getFamily` siempre y `listInvitations` solo para
   administradores.
2. **Móvil**: intervalo de 5 s mientras `AppState.currentState === "active"` y listener de retorno a
   primer plano (`change` → `active`). Revalida familia e invitaciones con la misma regla de admin.
3. **Refresco silencioso**: las revalidaciones de fondo no activan `loading` ni muestran errores
   transitorios; los `401`/`403` de familia conservan el manejo de sesión existente. Si un código
   deja de estar pendiente, se retira del listado, del diálogo de invitación (`createdInvitation`) y
   de cualquier confirmación de cancelación abierta.
4. **Pruebas**: simular el tick de refresco en web y móvil y verificar que un código aceptado
   desaparece y aparece el nuevo integrante.

**Archivos**

```text
frontend-web/app/(app)/family/members/page.tsx   # polling silencioso + foco/visibilidad
frontend-web/__tests__/flows.test.tsx            # prueba de refresco
frontend-mobile/app/(app)/(tabs)/family/members.tsx  # polling silencioso + AppState
frontend-mobile/__tests__/flows.test.tsx          # prueba de refresco
specs/003-ux-audit/                               # FR-062, UX-10, quickstart, tareas y checklist
```

**Matriz de estados (refresco)**

| Estado | Comportamiento |
| --- | --- |
| Carga inicial | sin cambios (`loading` solo en la carga inicial o reintento manual) |
| Refresco de fondo | silencioso; conserva el contenido y no muestra spinner |
| Error transitorio | se ignora en segundo plano y no reemplaza el contenido |
| Éxito | el código aceptado desaparece y el integrante nuevo aparece sin recargar |
| Offline | se conserva el último estado; el siguiente tick reintenta |
| Sesión inválida | `401`/`403` de familia ejecutan el flujo de sesión existente |

**Constitution Check (enmienda)**: sin violaciones. No hay dependencias ni valores visuales nuevos;
la revalidación consulta los endpoints existentes y no introduce lógica de negocio en cliente
(Principios II, V y UX).


## Phase 6 — Actualización híbrida WebSocket + REST (Enmienda 2026-12-16)

**Alcance**: FR-062, FR-063, FR-064, FR-065, SC-022 y SC-023; cierre de UX-10. Sin cambios de
modelo de datos, migraciones, dependencias, tokens visuales ni copy/i18n.

**Arquitectura**

1. **Señal de invalidación, no de datos**: WebSocket en `/api/v1/ws/family`; los eventos solo dicen
   `family.changed` o `invitations.changed` con `family_id`. Los clientes siempre revalidan por
   REST (`GET /families/me` y, para administradores, `GET /families/me/invitations`), que sigue
   siendo la única fuente de verdad y donde viven las reglas de negocio.
2. **Backend**:
   - `backend/app/realtime/manager.py`: gestor en memoria por familia y por usuario, envíos
     serializados por conexión con `asyncio.Lock`; captura del event loop al conectar y publicación
     thread-safe desde rutas síncronas con `run_coroutine_threadsafe`; sin conexiones es no-op;
     nunca lanza hacia la mutación.
   - `backend/app/realtime/auth.py`: valida el token de acceso (tipo `access`, expiración, usuario
     activo, membresía activa y familia activa) reutilizando `verify_token` y los modelos actuales.
   - `backend/app/realtime/events.py`: `publish_family_changed` y `publish_invitations_changed`
     detrás de las cuales se podrá cambiar a Redis pub/sub si se escala.
   - `backend/app/api/v1/realtime.py`: handshake `accept`, auth por primer mensaje
     `{"type":"auth","token":"..."}` en ≤5 s, validación de `Origin` contra CORS si existe,
     respuesta `ready` (`protocol: 1`, `family_id`), `ping`/`pong`, cierre por expiración del token
     (`4401`) y códigos `4400`/`4401`/`4403`/`4408`.
   - Emisión después de `commit()` y antes de cerrar conexiones afectadas en invitaciones, familia y
     perfil/cuenta.
3. **Protocolo** (detalle en `contracts/api-realtime.md`):
   - Cliente → servidor: `auth` (solo primer mensaje) y `ping`.
   - Servidor → cliente: `ready`, `pong`, `family.changed`, `invitations.changed`.
   - Cierres: `4400` mensaje inválido, `4401` token inválido/caducado/inactivo, `4403` sin
     membresía o membresía retirada, `4408` timeout de auth; `1008` si `Origin` no está permitido.
   - Heartbeat: `ping` cada 25 s; sin `pong` en 10 s se cierra el socket y se reconecta.
4. **Clientes web y móvil (paridad)**:
   - `lib/realtime.ts`: deriva `ws://`/`wss://` desde `NEXT_PUBLIC_API_URL`/`EXPO_PUBLIC_API_URL`
     y parsea mensajes.
   - `hooks/useFamilyRealtime.ts`: conexión, auth por mensaje, `ready` → refresco, eventos →
     invalidación, heartbeat, reconexión con backoff 1/2/4/8/16/máx. 30 s + jitter (se reinicia
     en `ready`), contador de generación para ignorar sockets antiguos, `4401` → refrescar sesión
     una vez y reconectar, `4403` → reconciliación existente sin bucle, cierre al ocultar pestaña o
     pasar a segundo plano y al volver refrescar una vez y reconectar.
   - Pantalla Familia: reemplaza los intervalos de 5 s por el hook y un refresco de respaldo de
     30 s solo mientras el socket no esté abierto y la pantalla esté visible/activa; agrupa
     invalidaciones (~200 ms) y evita peticiones concurrentes duplicadas; conserva el refresco
     silencioso y la limpieza de `createdInvitation`/`pendingCancellation`.
5. **Eventos por mutación**:

   | Mutación confirmada | Eventos | Cierre de conexiones |
   | --- | --- | --- |
   | Crear invitación | `invitations.changed` | — |
   | Revocar invitación | `invitations.changed` | — |
   | Aceptar invitación | `family.changed`, `invitations.changed` | — |
   | Promover / revocar administración | `family.changed` | — |
   | Expulsar integrante | `family.changed` | expulsado `4403` tras el evento |
   | Salir de la familia | `family.changed` | quien sale `4403` tras el evento |
   | Eliminar familia | `family.changed` | todas `4403` tras el evento |
   | Actualizar perfil | `family.changed` | — |
   | Eliminar cuenta | `family.changed` | la cuenta `4403` (o todas si elimina la familia) |
   | Caducidad de invitación | — | la cubren foco y respaldo REST |

**Escalado**: el gestor en memoria es válido para el único proceso Uvicorn actual, que no usa
`--workers >1`; para varias instancias se sustituirá la publicación por Redis pub/sub sin cambiar el
contrato. El scheduler es un proceso separado y no aloja WebSocket.

**Archivos**

```text
backend/app/realtime/{__init__,manager,auth,events}.py  # gestor, auth y publicación
backend/app/api/v1/realtime.py                          # endpoint /api/v1/ws/family
backend/app/core/{config,deps}.py                       # timeouts y fábrica de sesión inyectable
backend/app/main.py                                     # registro del router
backend/app/services/{invitation,family,user}_service.py # publicación tras commit y cierres
backend/tests/test_realtime.py                          # contrato, seguridad, eventos y limpieza
frontend-web/{lib/realtime.ts,hooks/useFamilyRealtime.ts}
frontend-web/app/(app)/family/members/page.tsx          # integración + respaldo 30 s
frontend-web/__tests__/{realtime.test.tsx,flows.test.tsx}
frontend-mobile/{lib/realtime.ts,hooks/useFamilyRealtime.ts}
frontend-mobile/app/(app)/(tabs)/family/members.tsx     # integración + respaldo 30 s
frontend-mobile/__tests__/{realtime.test.tsx,flows.test.tsx}
specs/003-ux-audit/contracts/api-realtime.md            # contrato del canal
specs/003-ux-audit/                                     # spec, plan, research, tasks, contratos,
                                                        # quickstart, checklist, auditoría y README
```

**Matriz de estados (tiempo real)**

| Estado | Comportamiento |
| --- | --- |
| Socket conectado (`ready`) | refresco inicial; eventos invalidan por REST; sin polling |
| Conectando / reconectando | backoff 1→30 s con jitter; respaldo REST cada 30 s solo si no está abierto |
| Pestaña oculta / app en segundo plano | socket cerrado y refrescos detenidos |
| Retorno a visible/activo | refresco una vez y reconexión |
| Token caducado (`4401`) | refresco de sesión una vez; si falla, se conserva el flujo de sesión actual |
| Sin membresía (`4403`) | reconciliación de sesión existente (redirección/limpieza) sin bucle de reconexión |
| Error transitorio de REST | se ignora en segundo plano; se conserva el último estado |
| Sin socket / offline | último estado visible; el respaldo de 30 s o el foco reintentan |

**Pruebas**: backend con TestClient WebSocket (handshake, auth inválida/timeout, origin,
aislamiento, `ready`/`ping`/`pong`, expiración, eventos por mutación y cierre tras expulsión/salida/
eliminación); web y móvil con `WebSocket` simulado y timers falsos (URL ws/wss, auth por mensaje,
eventos, heartbeat, backoff, `4401`/`4403`, ocultar/segundo plano y respaldo de 30 s sin 5 s).

**Constitution Check (enmienda)**: sin violaciones. REST y backend siguen siendo autoridad
(Principio V); el cliente no recibe datos de negocio por WebSocket ni duplica reglas; no hay
dependencias, tokens visuales ni copy nuevos; `uvicorn[standard]` ya soporta WebSocket.

## Phase 7 — Enmienda 2026-12-16: bajas de administradores y X móvil

**Objetivo**: impedir que un administrador expulse a otro (solo los miembros normales pueden ser
dados de baja) y devolver la cancelación de invitaciones a una X en la cabecera también en móvil.

**Diseño**

1. **Backend**: `remove_member` rechaza con `400` cualquier objetivo con permiso `admin`; el
   autoexpulsión conserva su rechazo. La salida del administrador sigue por `POST /families/me/leave`
   con la reasignación automática existente. No hay migraciones ni cambios de modelo.
2. **UI de integrantes**: web y móvil ocultan `Expulsar` en filas con permiso `admin`; los miembros
   normales conservan la X. La tarjeta **Acciones de la familia** mantiene **Abandonar familia**.
3. **Invitación móvil**: `InviteCode` coloca un `IconButton` X en la cabecera, junto al badge, con
   confirmación que nombra el rol; elimina el botón inferior **Eliminar código**. Web ya cumple y se
   conserva.
4. **Copy**: nueva clave de error `errors.details.adminCannotRemoveAdmin` en es/en; sin jerga de
   modelo.

**Pruebas**: backend rechaza la baja de administradores y mantiene la de miembros; web y móvil no
renderizan **Expulsar** para administradores; la prueba móvil de `InviteCode` usa la X; una prueba de
flujo móvil simula `invitations.changed` y verifica que la tarjeta desaparece antes del respaldo de
30 s.

**Archivos**: `backend/app/services/family_service.py`, `backend/tests/test_families.py`,
`frontend-{web,mobile}/app/.../family/members`, `frontend-mobile/components/family/InviteCode.tsx`,
pruebas de flujo e `InviteCode`, `shared/errors/error-keys.json`, `shared/i18n/{es,en}.json` y esta
documentación.

## Phase 8 — Enmienda 2026-12-16: tarjeta "Puesta en marcha" y alineación de Invitaciones

**Objetivo**: que la tarjeta **Puesta en marcha** de Home deje de ser permanente cuando todo está
hecho (se muestra una sola vez y se auto-oculta a los 30 s, sin volver a molestar) y que el título,
la insignia de estado y la X de cada bloque de código de **Invitaciones** queden en una misma línea.

**Diseño**

1. **Modelo (backend)**: columna `memberships.puesta_en_marcha_vista` (booleano, no nulo, `false` por
   defecto) mediante la migración `011_membership_setup_seen`. La marca es por persona y familia
   porque vive en la membresía (FR-069); una familia nueva parte de `false`.
2. **Contrato**: `GET /families/me` devuelve `puesta_en_marcha_vista` en la membresía de quien
   consulta; `POST /families/me/puesta-en-marcha/seen` la fija en `true` (idempotente, `204`). Ver
   `contracts/api-setup-card.md`.
3. **Rearme (FR-068)**: cuando una baja, salida o eliminación de cuenta deja la familia con **1
   integrante activo**, el servicio reinicia `puesta_en_marcha_vista` de los integrantes activos
   restantes (el paso "invitar" vuelve a estar incompleto); al recompletar los tres pasos, la tarjeta
   vuelve a mostrarse una vez.
4. **UI (Home web y móvil)**: la tarjeta se muestra si algún paso está incompleto; con los tres
   completos se muestra una sola vez, arranca un contador de 30 s y, al terminar, se oculta con una
   animación de salida y marca la vista (`POST`). La marca se fija al primer render con los tres
   pasos completos, no al terminar el contador (FR-067). Con `prefers-reduced-motion`/movimiento
   reducido la salida es inmediata, sin animación. Sin conexión no se persiste la marca y la tarjeta
   se comporta como no vista (se reintenta al recuperar red).
5. **UI (Invitaciones, FR-070)**: en `InviteCode` (web y móvil), el título **Código de invitación**,
   la insignia de estado y la X comparten una fila con alineación vertical `center`. En móvil se
   neutraliza `alignSelf: "flex-start"` del `Badge` **solo** en esa cabecera (no se cambia el `Badge`
   global); si no caben, el título se trunca con elipsis antes de mover la insignia o la X de línea.

**Pruebas**: backend comprueba el valor por defecto `false`, el endpoint `seen` idempotente y el
rearme al quedar 1 integrante activo; web y móvil comprueban que la tarjeta se ve con un paso
incompleto, que con los tres completos se auto-oculta a los 30 s (temporizador simulado) y no
reaparece, que se rearma si un miembro se va, y que el encabezado de `InviteCode` alinea título,
insignia y X (con `jest-axe`).

**Archivos**: `backend/alembic/versions/011_membership_setup_seen.py`,
`backend/app/models/membership.py`, `backend/app/schemas/family.py`,
`backend/app/services/family_service.py`, `backend/app/api/v1/families.py`,
`backend/tests/test_families.py`, `frontend-web/app/(app)/page.tsx`,
`frontend-mobile/app/(app)/(tabs)/index.tsx`,
`frontend-{web,mobile}/components/family/InviteCode.tsx`, `frontend-{web,mobile}/lib/api.ts` y
`shared/i18n/{es,en}.json`.

## Phase 9 — Enmienda 2026-12-17: reaparición en Home abierto y copy del tercer paso

**Objetivo**: que la tarjeta **Puesta en marcha** vuelva a verse en Home sin recargar cuando la
familia se queda con 1 integrante activo tras una baja, aunque la tarjeta ya se hubiera autoocultado
en esa sesión; y que el tercer paso completado use el copy **Integrantes agregados**.

**Diseño**

1. **Sin cambios de backend ni migraciones**: el rearme de `puesta_en_marcha_vista` a `false` y la
   emisión de `family.changed` al expulsar, salir o eliminar cuenta ya existen (Phase 8).
2. **Home web y móvil (FR-068)**:
   - La revalidación de la familia (`GET /families/me`) se ejecuta al volver a Home/enfocar la
     pantalla, al recuperar visibilidad/`AppState` activo y al recibir `family.changed` por el
     WebSocket ya existente, sin mostrar carga inicial ni errores transitorios.
   - Cuando `member_count` pasa a 1 (o el estado de familia revalidado indica un paso incompleto),
     se reinicia el estado local de ocultado (`checklistDismissed` y el temporizador/animación de
     salida) y se permite volver a marcar la tarjeta cuando los tres pasos se completen de nuevo
     (reset del ref de marcado).
   - Con un paso incompleto la tarjeta se muestra siempre, sin contador de 30 s; con los tres
     completos vuelve a mostrarse una vez y se autooculta a los 30 s.
3. **Copy (FR-071)**: en `shared/i18n/{es,en}.json`:
   - `dashboard.checkInvite` se mantiene: **Agregar integrantes a tu familia** / **Add members to
     your family**.
   - `dashboard.checkInviteDone` pasa a **Integrantes agregados** / **Members added**, sin
     `{count}`. Se regeneran los mensajes de web/móvil con el script compartido.
   - La etiqueta de la invitación en Home (FR-033) y el resto de copy no cambian.

**Pruebas**:

- Web y móvil: con la tarjeta ya autoocultada en Home y el estado de familia revalidado a 1 integrante
  activo (por foco/visibilidad o por `family.changed`), la tarjeta reaparece sin recargar; al volver a
  completar los tres pasos se muestra una vez más y se marca de nuevo; con movimiento reducido la
  salida sigue siendo inmediata.
- Copy: tercer paso pendiente muestra **Agregar integrantes a tu familia** y completo muestra
  **Integrantes agregados** (y sus equivalentes en inglés), sin conteo; `check-shared` sincronizado.

**Archivos**: `frontend-web/app/(app)/page.tsx`,
`frontend-mobile/app/(app)/(tabs)/index.tsx`, `shared/i18n/{es,en}.json`, mensajes generados de
web/móvil, pruebas de flujo de Home web y móvil, `contracts/api-setup-card.md` y documentación de la
spec.

## UX Gate (skill `kitho-ux`)

Toda pantalla tocada cumple, antes de cerrar B2:

1. **Una acción primaria**: "Generar invitación" en Miembros; "Crear familia" en la elección y en
   el formulario de creación; "Unirme con mi código" cuando hay código pendiente; en el wizard,
   "Continuar" (pasos 1–2) y "Crear familia" (paso 3).
2. **Copy cálido y sin jerga**: **Crear familia** (nunca "crear grupo") y **Agregar integrantes a
   tu familia** (nunca "Invita a tu familia"); el vínculo se llama **Vínculo familiar**, no
   `parentesco`; los roles visibles son Padre, Madre, Hijo, Hija, Tío, Abuelo y Otro.
3. **Matriz de 8 estados** (carga, carga de acción, vacío, error de carga, error de acción, sin
   permiso, éxito, offline) declarada en `ux-checklist.md` para Miembros, Invitar, Crear, Elegir y
   Home.
4. **Campo condicional accesible**: al elegir **Otro**, el campo aparece con etiqueta asociada,
   `aria-required`, foco visible y error local si se envía vacío; al cambiar a otro rol, el campo se
   oculta y su valor no se envía. El cambio se anuncia a tecnologías de asistencia.
5. **Accesibilidad AA**: foco, teclado, live regions, estado seleccionado expuesto, touch ≥44,
   contraste 4.5:1/3:1, zoom 200% y movimiento reducido.
6. **Tokens**: cero valores fuera de `design-tokens/tokens.json`.
7. **Responsive**: 375 / 768 / 1024 / 1440 y iOS/Android, sin cards dentro de cards.
8. **Puerta de entrada**: sin sesión, login primero y nunca las pantallas del ciclo; tras el login,
   perfil mínimo (solo si falta) y después el ciclo; el código de invitación pendiente sobrevive al
   login y lleva directo a unirse (FR-034/FR-035, SC-012).
9. **Wizard**: progreso anunciado ("Paso n de 3") y `aria-current`, foco al encabezado del paso,
   "Atrás" sin pérdida, "Salir" con confirmación que nombre el objeto, y reutilización de
   `CurrencySelect`/`TextField`/`RadioGroup`(web)/`ChoiceGroup`(móvil)/`Stepper` sin duplicar
   (FR-036...FR-044, SC-013...SC-016).
10. **Cancelar invitación**: en web y móvil, X con nombre accesible en la cabecera; Copiar y
    Compartir permanecen en el bloque de acciones. Confirmación que nombra el rol, estado de carga en
    el propio control, éxito/error junto a la tarjeta y bloqueo con explicación sin conexión
    (FR-021, FR-052, FR-055). Los administradores no ofrecen **Expulsar** sobre otros administradores
    (FR-050, SC-024).
11. **Integrantes en una sola fila (web y móvil)**: identidad truncada con elipsis y acciones
    (lápiz, flecha y X) siempre visibles en la misma fila, de 320 a 1440 px en web y con texto
    grande en móvil; el orden por rol es idéntico en web y móvil (FR-053, FR-054).
12. **Actualización sin ruido (híbrida)**: la pantalla Familia usa el WebSocket solo como señal
    de invalidación y revalida por REST; con el socket abierto no hay polling de 5 s y sin socket se
    conserva el respaldo de 30 s. Al recuperar foco/visibilidad/`AppState` refresca una vez; no
    muestra carga inicial ni errores transitorios y retira el código aceptado sin recargar
    (FR-062...FR-065, SC-022/SC-023, UX-10).
13. **Tarjeta Puesta en marcha y cabecera de Invitaciones**: la tarjeta se ve mientras falte un paso
    y se auto-oculta a los 30 s una sola vez con los tres completos, respetando el movimiento
    reducido (FR-066...FR-069, SC-026); si la familia vuelve a 1 integrante activo, la tarjeta
    reaparece sin recargar al revalidar Home (FR-068). En el bloque de código de **Invitaciones**,
    título, insignia y X quedan centrados en una sola línea (FR-070, SC-027). El tercer paso dice
    **Agregar integrantes a tu familia** mientras está pendiente e **Integrantes agregados** cuando
    está completo, sin conteo (FR-071).

### Re-evaluación del Constitution Check

Tras el diseño: se mantienen los nueve puntos en verde. El contrato de unión deja de aceptar rol y
la validación condicional del vínculo refuerza el Principio V (backend como única autoridad). Se
introduce **una** dependencia de cliente (`zustand`) para el borrador del wizard, justificada en R14
y sin sustituir el stack del Principio II; no se introducen valores visuales fuera de tokens.

En la enmienda 2026-12-16 (tarjeta **Puesta en marcha** y alineación de **Invitaciones**) se añade una
columna y una migración en la membresía; el estado se valida y persiste en el backend (Principio V),
no se introduce ninguna dependencia nueva ni valor visual fuera de tokens, y el auto-ocultado
respeta el movimiento reducido y los tokens (Principios II y UX).

En la enmienda 2026-12-17 (reaparición en Home abierto y copy del tercer paso) no hay cambios de
backend, migraciones, dependencias ni tokens: el rearme ya lo persiste el backend (Principio V) y
Home solo revalida el estado y reinicia su ocultado local; el copy se mantiene en español e inglés y
sigue las reglas de un solo lenguaje y copys cálidos (FR-017, FR-033, FR-071).