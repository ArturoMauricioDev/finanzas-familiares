# Implementation Plan: Registro de ingresos y gastos por categorías

**Branch**: `004-registro-gastos-ingresos` | **Date**: 2026-11-30 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/004-registro-gastos-ingresos/spec.md`

## Summary

Implementar el primer módulo financiero de Kitho: alta rápida de gastos e ingresos con calculadora,
catálogo familiar de categorías con segundo nivel de productos, historial mensual con totales y
filtros, ventana de gracia de 7 días y cierre mensual, resumen en Home, notificaciones y registro
offline con sincronización.

La entrega se apoya en lo ya existente:

- **Backend FastAPI + PostgreSQL**: se añaden `Category`, `Product`, `Movement`, `MonthlyClose`,
  `Notification` y `PushToken`, con validación de rol, pertenencia a la familia y ventana temporal en
  el servidor. La seed de categorías se aplica a familias nuevas y existentes.
- **Web Next.js 15**: rutas `/movements`, `/movements/new`, `/movements/[id]`,
  `/movements/categories` y `/notifications`; entrada propia en la navegación; Home reemplaza
  "Finanzas en camino" por el resumen real.
- **Móvil Expo SDK 58**: pestaña **Movimientos**, pantallas equivalentes, cola offline en
  AsyncStorage y push con `expo-notifications`.
- **Compartido**: claves i18n `finance.*` y `errors.details.*`, catálogo de iconos/colores permitidos
  y contratos de API/offline.

No se implementan presupuesto, alerta de exceso/reajuste, recurrentes, predicción de gasto frecuente
ni exportación.

## Technical Context

**Language/Version**: Python 3.11 (backend); TypeScript 5.x en web (Next.js 15.0.3) y TypeScript 6.x
en móvil (Expo SDK 58 / React Native 0.88.1).

**Primary Dependencies**:

- Backend: `fastapi 0.115.4`, `sqlalchemy 2.0.36`, `alembic 1.14.0`, `pydantic 2.9.2`,
  `psycopg2-binary`, `pycountry`, `python-jose`, `httpx`, `requests` (ya presente). Nuevas:
  `apscheduler 3.10.x` (recordatorios de cierre), `zoneinfo` (stdlib) y `requests` para Expo Push API.
- Web: `next-intl 4.14.x`, `tailwindcss 4.3.x`, `lucide-react 1.68.x`, `zustand 5.1.x`. Sin
  dependencias nuevas de UI.
- Móvil: `expo-router 58`, `i18n-js 4.5.x`, `lucide-react-native 1.68.x`, `zustand 5.1.x`. Nuevas:
  `@react-native-async-storage/async-storage` (cola offline), `expo-network` (detección de red),
  `expo-notifications` y `expo-device` (push).
- Pruebas: `pytest 8.3.3`; Jest 29 + Testing Library + `jest-axe` (web); Jest 30 + React Native
  Testing Library (móvil); Playwright existente para e2e web.

**Storage**: PostgreSQL 16 para `categories`, `products`, `movements`, `monthly_closes`,
`notifications` y `push_tokens`. Montos en `NUMERIC(12,2)` y `Decimal` en Python/Pydantic, nunca
`float`. Web: cola offline en `localStorage` (JSON). Móvil: cola en AsyncStorage. No hay
almacenamiento de archivos ni adjuntos.

**Testing**: `pytest` con la suite existente de `backend/tests/`; pruebas de flujo, componentes y
accesibilidad en web; pruebas de pantallas, calculadora y cola en móvil; e2e web para alta, historial,
cierre y offline simulado.

**Target Platform**: Web responsive (`compact <600`, `medium 600–839`, `expanded ≥840`) y móvil
iOS 15+ / Android 10+.

**Project Type**: multi-proyecto: `backend/` (API), `frontend-web/`, `frontend-mobile/` y artefactos
compartidos en `shared/` y `design-tokens/`.

**Performance Goals**:

- Guardar un movimiento: confirmación local visible en `<500 ms` y respuesta de API en `<1 s` con red
  normal.
- Historial de un mes con hasta 300 movimientos: primera carga `<1.5 s`; filtros y búsqueda `<800 ms`.
- Sincronización de una cola de hasta 20 altas: `<5 s` tras recuperar red.
- Home con resumen del mes: `<1 s`.

**Constraints**:

- Moneda única de la familia; dos decimales; sin conversión.
- El backend es la autoridad de permisos, ventana de gracia, pertenencia y totales.
- Offline limitado a **altas nuevas**; editar y borrar exigen conexión.
- La ventana de gracia depende de la Constitución v1.2.0 ya aprobada.
- Límites de período calculados en `APP_TIMEZONE` (nueva variable, por defecto `UTC`).
- Cero valores visuales fuera de `design-tokens/tokens.json`; iconos solo del catálogo permitido.
- i18n completo es/en; sin jerga de modelo en la UI.

**Scale/Scope**: 7 historias de usuario, 52 requisitos funcionales, 10 criterios de éxito. 6 tablas
nuevas (+1 de push tokens), ~14 endpoints, 5 pantallas nuevas por plataforma y 1 entrada de
navegación. Familias de hasta 10 integrantes; hasta 300 movimientos por mes como objetivo de
rendimiento.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- [x] **I. Naturaleza y Alcance**: la feature se limita a registro de ingresos/gastos por categorías
  y su consulta. No incluye presupuesto, reajuste, recurrentes, predicción ni exportación. Todo
  requisito traza a `spec.md`.
- [x] **II. Stack Tecnológico**: se mantienen Next.js/TypeScript, React Native/Expo/TypeScript,
  FastAPI, PostgreSQL, SQLAlchemy y Docker Compose. Las dependencias nuevas son mínimas y
  justificadas (cola offline, red, push, scheduler).
- [x] **III. Reglas de Dominio**: se respetan `DECIMAL(2)`, moneda única, autoridad del backend y la
  ventana de edición de la **Constitución v1.2.0** (mes corriente + 7 días, cierre manual del admin).
  No se implementa la alerta de exceso porque no hay presupuesto todavía.
- [x] **IV. No-Objetivos**: sin Open Banking, scraping, SMS/correo, pasarelas ni exportación PDF.
- [x] **V. Estructura y Errores**: se conserva la separación `backend/`, `frontend-web/` y
  `frontend-mobile/`; los errores se mapean a códigos HTTP semánticos (400/403/404/409/422) y a
  claves i18n claras. La UI no valida como autoridad.
- [x] **VI. Comportamiento SDD**: cada diseño traza a FR/SC; no se añade comportamiento no
  especificado.
- [x] **Identidad de Marca**: se usa **Kitho**; el copy de bienvenida/login deja de anunciar finanzas
  como futuras, tal como exige la spec 003 (D1).

**Gate result**: PASS — sin violaciones que justificar.

## Key Design Decisions

| Área | Decisión | Motivo |
|------|----------|--------|
| Dinero | `NUMERIC(12,2)` + `Decimal`/`condecimal`; el tipo define el signo; monto siempre ≥ 0 | Constitución III y FR-007/FR-008; evita errores de coma flotante |
| Período y gracia | `APP_TIMEZONE` (nueva setting, default `UTC`); período `YYYY-MM`; editable si es el mes corriente, o el anterior con `hoy <= día 7` y sin `MonthlyClose` | Resuelve la ventana sin añadir zona horaria a `Family`; el backend es la autoridad |
| Cierre mensual | `MonthlyClose` por `(family_id, period)`. El cierre manual solo aplica al mes anterior dentro de la gracia y lo ejecuta un admin | FR-026–FR-029; el cierre automático se deriva por fecha |
| Categorías | `archived_at` (no borrado físico). Seed con `seed_key` único por familia | FR-030–FR-033; conserva historial y permite migración idempotente |
| Productos | `nombre_normalizado` único por categoría (minúsculas, sin acentos, espacios colapsados). POST devuelve el existente (200) o crea (201) | FR-034–FR-036; evita duplicados y prepara frecuencia futura |
| Movimientos | `deleted_at` para papelera; excluidos de totales. Restaurar permitido mientras el período siga editable | FR-025; el "deshacer" de la UI es una ventana corta sobre una operación reversible |
| Offline | Cola local solo de altas; `client_id` UUID generado en el dispositivo con índice único `(family_id, client_id)` | FR-037–FR-042; reintentos idempotentes sin duplicar |
| Conflicto de categoría | Al sincronizar, `409 category_not_available`; el cliente conserva el alta como huérfana y crea una notificación local que abre la edición | FR-040; no se guarda un movimiento inválido |
| Duplicados | `POST` con `allow_duplicate=false`; si hay coincidencia (familia, fecha, monto, categoría) responde `409 duplicate_movement`; el cliente avisa y reintenta con `true` | FR-014; aviso no bloqueante y verificable también offline |
| Visibilidad | Miembro: solo sus movimientos + `family_totals` agregados. Admin: todos + filtro por autor. El `summary` devuelve `scope` y desglose según rol | FR-019/FR-020/FR-044; cumple Principio III.1 |
| Errores estructurados | `detail` puede ser objeto `{code, message, meta}`; se mantiene compatibilidad con `detail` string. Se añaden claves a `shared/errors/error-keys.json` | Permite que la UI distinga `category_not_available`, `duplicate_movement` y `period_closed` |
| Notificaciones | Tabla servidor para cierre de mes; la bandeja mezcla notificaciones del servidor y pendientes/huérfanos locales | FR-046; el pendiente offline no puede existir aún en servidor |
| Push | `PushToken` por dispositivo; `expo-notifications` + `expo-device`; envío con Expo Push API. Recordatorio el día 1 y el día 7 a las 09:00 de `APP_TIMEZONE` | FR-047; evita spam y no requiere websockets |
| Scheduler | Servicio `scheduler` en Docker Compose con la misma imagen del backend y APScheduler; job diario idempotente | Evita duplicar jobs con varios workers de API y mantiene paridad Docker |
| Iconos y color | Catálogo cerrado de claves Lucide (`home`, `utensils`, `car`, `heart-pulse`, `book-open`, `gamepad-2`, `zap`, `shopping-bag`, `repeat`, `paw-print`, `briefcase`, `sparkles`, `tag`, `rotate-ccw`, `gift`, `more-horizontal`) y roles de color semánticos; el backend valida la clave | FR-031, tokens como fuente única; evita iconos/colores libres |
| Cálculo de totales | Agregación SQL por período, tipo y categoría; se devuelve `Decimal` serializado como string | FR-015/FR-016/SC-007; consistencia y precisión |
| Web | Rutas reales bajo `app/(app)/movements/**`; nav item con icono `Wallet`; Home consume `GET /movements/summary` | FR-043–FR-045; reutiliza `AppShell` y componentes `ui` |
| Móvil | Pestaña `movements` en `(tabs)`; pantallas en `(app)/movements/**`; teclado propio (no `TextInput` numérico) para controlar `+`/`-`/`=`/`✓` | FR-004–FR-006 y accesibilidad |
| i18n | Claves `finance.*` en `shared/i18n/es.json` y `en.json`; `node scripts/generate-shared.mjs` regenera ambos frontends | Proceso existente de la spec 002 |
| Accesibilidad | Calculadora operable por teclado, `role="status"` en totales, live regions en guardado/error, estado de pestaña expuesto, touch ≥44 | Playbook §5–§6 y `jest-axe` |
| Migración | `008_finance_catalog_movements.py`: tablas, índices, seed de familias existentes; `family_service.create_family` siembra familias nuevas | FR-030; una sola migración reversible |

## Project Structure

### Documentation (this feature)

```text
specs/004-registro-gastos-ingresos/
├── plan.md              # This file
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
├── quickstart.md        # Phase 1 output
├── contracts/
│   ├── openapi.yaml     # Endpoints, payloads y errores
│   └── offline-sync.md  # Cola, idempotencia y conflictos
├── checklists/
│   └── requirements.md
├── ux-checklist.md
├── spec.md
└── tasks.md             # Phase 2 output (/speckit.tasks - NOT created here)
```

### Source Code (repository root)

```text
backend/
├── app/
│   ├── main.py                          # Registrar routers finance
│   ├── core/
│   │   ├── config.py                    # + APP_TIMEZONE, EXPO_PUSH_URL
│   │   └── deps.py                      # + dependencia de membresía activa
│   ├── models/
│   │   ├── category.py                  # Category, Product
│   │   ├── movement.py                  # Movement, MovementType
│   │   ├── monthly_close.py             # MonthlyClose
│   │   └── notification.py              # Notification, PushToken
│   ├── schemas/
│   │   ├── category.py
│   │   ├── movement.py
│   │   ├── month.py
│   │   └── notification.py
│   ├── services/
│   │   ├── category_service.py          # seed, CRUD, archivo, productos
│   │   ├── movement_service.py          # alta, edición, papelera, totales
│   │   ├── month_service.py             # ventana, cierre, estado
│   │   └── notification_service.py      # bandeja, push tokens, recordatorios
│   ├── jobs/
│   │   └── scheduler.py                 # APScheduler: recordatorio de cierre
│   └── api/v1/
│       ├── categories.py
│       ├── movements.py
│       ├── months.py
│       └── notifications.py
├── alembic/versions/
│   └── 008_finance_catalog_movements.py
└── tests/
    ├── test_categories.py
    ├── test_products.py
    ├── test_movements.py
    ├── test_movement_visibility.py
    ├── test_month_close.py
    ├── test_offline_sync.py
    └── test_notifications.py

frontend-web/
├── app/(app)/
│   ├── page.tsx                         # Resumen real en Home
│   ├── movements/
│   │   ├── page.tsx                     # Historial + totales + filtros
│   │   ├── new/page.tsx                 # Pestañas + calculadora
│   │   ├── [id]/page.tsx                # Edición + papelera
│   │   └── categories/page.tsx          # Catálogo (admin)
│   └── notifications/page.tsx
├── components/
│   ├── finance/
│   │   ├── CategoryGrid.tsx
│   │   ├── AmountKeypad.tsx
│   │   ├── MovementList.tsx
│   │   ├── MovementForm.tsx
│   │   ├── MonthTotals.tsx
│   │   ├── MonthCloseBanner.tsx
│   │   ├── CategoryManager.tsx
│   │   └── ProductField.tsx
│   └── navigation/nav-items.ts          # + Movimientos
├── lib/
│   ├── finance/
│   │   ├── offline-queue.ts             # localStorage + sync
│   │   ├── categories.ts                # iconos/colores permitidos
│   │   └── money.ts                     # parseo/formato de montos
│   ├── api.ts                           # + métodos finance
│   └── types.ts                         # + tipos finance
└── __tests__/
    ├── finance-flow.test.tsx
    ├── amount-keypad.test.tsx
    ├── movement-list.test.tsx
    └── offline-queue.test.ts

frontend-mobile/
├── app/(app)/
│   ├── (tabs)/
│   │   ├── _layout.tsx                  # + pestaña Movimientos
│   │   ├── index.tsx                    # Resumen real en Home
│   │   └── movements.tsx                # Historial
│   ├── movements/
│   │   ├── new.tsx
│   │   ├── [id].tsx
│   │   └── categories.tsx
│   └── notifications.tsx
├── components/
│   ├── finance/                         # Equivalentes móviles
│   └── ui/                              # Reutilización existente
├── lib/
│   ├── finance/
│   │   ├── offline-queue.ts             # AsyncStorage + expo-network
│   │   ├── categories.ts
│   │   ├── money.ts
│   │   └── push.ts                      # expo-notifications/device
│   ├── api.ts
│   └── types.ts
└── __tests__/
    ├── finance-flow.test.tsx
    ├── amount-keypad.test.tsx
    └── offline-queue.test.ts

shared/
├── i18n/es.json                         # + finance.*
├── i18n/en.json                         # + finance.*
├── errors/error-keys.json               # + errores finance
└── finance/
    └── category-catalog.json            # iconos y roles de color permitidos

design-tokens/tokens.json                # SIN CAMBIOS (se usan roles existentes)
docker-compose.yml                       # + servicio scheduler
```

**Structure Decision**: se conserva la arquitectura multi-proyecto. El backend gana un módulo
`finance` dentro de las carpetas existentes (`models`, `schemas`, `services`, `api/v1`) y un proceso
`scheduler` separado en Compose. Web y móvil replican la misma estructura de pantallas y componentes
con nombres equivalentes, y comparten catálogo de iconos, i18n y contratos. No se crean paquetes
nuevos ni se mueven rutas existentes.

## Phase 0 / Phase 1 Outputs

- `research.md`: decisiones sobre dinero, zona horaria de período, cierre, seed, productos, offline,
  conflictos, duplicados, notificaciones, push, scheduler, cálculo de totales, catálogo visual,
  i18n y pruebas.
- `data-model.md`: entidades, columnas, índices, transiciones de estado, reglas de validación y
  matriz de permisos.
- `contracts/openapi.yaml`: endpoints, payloads, respuestas y códigos de error.
- `contracts/offline-sync.md`: formato de la cola, idempotencia, orden de envío y resolución de
  conflictos.
- `quickstart.md`: setup, migración y escenarios de validación end-to-end.

## Implementation Strategy

### Fase A — Persistencia y dominio

1. Añadir `APP_TIMEZONE` y helper de período (`current_period`, `grace_end`, `is_editable`).
2. Crear modelos `Category`, `Product`, `Movement`, `MonthlyClose`, `Notification`, `PushToken` con
   índices y constraints.
3. Migración `008`: tablas, índices, seed de categorías para familias existentes (idempotente por
   `seed_key`).
4. Sembrar categorías en `family_service.create_family` dentro de la misma transacción.

### Fase B — Servicios y API

1. `category_service`: listar, crear/renombrar/archivar (admin), validar catálogo de iconos/colores y
   `seed_key`. Productos: listar/sugerir y crear con normalización anti-duplicados.
2. `movement_service`: alta idempotente (`client_id`), edición, papelera/restaurar, detección de
   duplicado, validación de monto/fecha/período y permisos por rol.
3. `month_service`: estado del período, listado de meses editables, cierre manual (admin) y cierre
   automático por fecha.
4. `notification_service`: bandeja, marcar leídas, registrar/eliminar push tokens y crear avisos de
   cierre de forma idempotente.
5. Routers `categories`, `movements`, `months`, `notifications`; registrar en `main.py`. Extender el
   manejo de errores para `detail` estructurado sin romper el contrato existente.
6. Tests de servicios y API (permisos, ventana, totales, duplicados, idempotencia, cierre).

### Fase C — Web

1. Tipos y métodos de API; helper de dinero con `Intl` y la moneda de la familia.
2. Historial `/movements`: totales, agrupado por día, filtro por categoría, búsqueda, estado vacío,
   carga, error con reintento y paginación.
3. Alta `/movements/new`: pestañas Gastos/Ingresos, rejilla de categorías con iconos, calculadora
   accesible, fecha `Hoy` con calendario (futuro bloqueado), producto opcional y nota.
4. Edición `/movements/[id]` con papelera y deshacer; reglas de solo lectura por período.
5. Catálogo `/movements/categories` (admin) y aviso de sin permiso para miembros.
6. Home: reemplazar la tarjeta "Finanzas en camino" por balance, desglose por categoría y último
   movimiento; añadir `Movimientos` a `nav-items.ts`.
7. Bandeja `/notifications` y banner de cierre de mes para admin.
8. Cola offline en `localStorage`, sincronización al evento `online` y notificación local de
   huérfanos.

### Fase D — Móvil

1. Tipos, API, dinero y pestaña **Movimientos**.
2. Historial, alta con teclado propio, edición, catálogo y notificaciones con los mismos contratos.
3. Cola offline en AsyncStorage con `expo-network`; sincronización automática y reasignación de
   huérfanos.
4. Push: permiso, registro de token, envío al backend y apertura de la pantalla correspondiente.
5. Home con resumen y banner de cierre para admin.

### Fase E — Compartido, copy y accesibilidad

1. Añadir `finance.*` a `shared/i18n/es.json` y `en.json`; regenerar con
   `node scripts/generate-shared.mjs`.
2. Añadir claves de error nuevas y regenerar `error-keys`.
3. Actualizar bienvenida/login para dejar de anunciar finanzas como futuras y ajustar los e2e de
   marca.
4. Verificar los 8 estados, foco/teclado de la calculadora, live regions, contraste y touch ≥44.

### Fase F — Scheduler, cierre y calidad

1. Añadir servicio `scheduler` a `docker-compose.yml` y job diario idempotente.
2. Verificar cierre manual y automático, silenciado de banner/push y solo lectura.
3. `pytest`, `lint`, `typecheck`, `test` y e2e; escenarios de `quickstart.md`.

## Requirements Coverage

| Requirements | Dónde se resuelve |
|--------------|-------------------|
| FR-001–FR-014 | `data-model.md` (`Movement`), `movement_service`, `AmountKeypad`, `MovementForm`, `contracts/openapi.yaml` |
| FR-015–FR-021 | `movement_service` (totales/filtros), `/movements`, `MovementList`, `MonthTotals` |
| FR-022–FR-029 | `month_service`, `MonthlyClose`, `/months`, `MonthCloseBanner`, reglas de edición |
| FR-030–FR-036 | `category_service`, `Category`/`Product`, seed, `CategoryManager`, `ProductField` |
| FR-037–FR-042 | `offline-queue.ts` (web/móvil), `client_id`, `contracts/offline-sync.md` |
| FR-043–FR-048 | Home web/móvil, `nav-items`, `notifications`, copy de entrada |
| FR-049–FR-052 | `Constitution Check`, i18n, `ux-checklist.md`, pruebas de accesibilidad |
| SC-001–SC-010 | Testing and Quality Gates + `quickstart.md` |

## Testing and Quality Gates

- **Backend**: `docker compose exec backend pytest`. Cubre:
  - seed de familias nuevas y existentes;
  - montos `0`, negativos, dos decimales y fecha futura;
  - permisos de miembro/admin y aislamiento por familia;
  - ventana de gracia (día 7 editable, día 8 no), cierre manual y automático;
  - duplicados, papelera/restauración e idempotencia de `client_id`;
  - totales y desglose por rol;
  - categoría archivada, producto duplicado y producto en ingresos.
- **Web**: `pnpm run lint && pnpm run typecheck && pnpm test`; `jest-axe` en alta, historial y
  catálogo; e2e de alta, filtro, cierre y offline con `page.route`.
- **Móvil**: `pnpm run lint && pnpm run typecheck && pnpm test`; pruebas de teclado, cola, permisos y
  push (token simulado).
- **Tokens/UI**: `node scripts/check-shared.mjs` y `node scripts/check-ui.mjs` sin deriva ni
  literales visuales nuevos.
- **i18n**: paridad `es`/`en` y ausencia de claves sin traducir; `node scripts/generate-shared.mjs`
  actualiza los catálogos generados.
- **Contrato**: validar `contracts/openapi.yaml` contra los endpoints implementados.

## Risks and Mitigations

| Riesgo | Impacto | Mitigación |
|--------|---------|------------|
| La zona horaria del período no coincide con la del usuario y cierra el mes antes/después | Medio | `APP_TIMEZONE` explícita, documentada y usada por backend y scheduler; el cliente muestra fechas locales y el backend decide |
| Cierre manual irreversible ejecutado por error | Alto | Solo admin, confirmación que nombra el mes/familia, endpoint idempotente y registro en `MonthlyClose` |
| Cola offline duplica movimientos al reintentar | Alto | `client_id` único por familia + respuesta idempotente; pruebas de reintento y doble envío |
| Categoría archivada durante la cola offline | Medio | `409 category_not_available`; el alta queda huérfana y se reasigna desde la notificación |
| Push no llega o el permiso se deniega | Medio | Banner in-app siempre; push es una mejora, no la única vía; el token se registra solo si hay permiso |
| Duplicados reales bloquean el alta | Bajo | El 409 es un aviso y el usuario reintenta con `allow_duplicate=true` |
| Totales inconsistentes por concurrencia | Medio | Cálculo en SQL dentro de la misma transacción y restricciones de período |
| Muchos movimientos degradan la lista | Medio | Índices por familia/fecha y paginación; objetivo de 300 por mes |
| Iconos/colores libres rompen el sistema visual | Medio | Catálogo cerrado validado en backend y frontend; sin tokens nuevos |
| `expo-notifications` requiere build nativo | Bajo | La app ya usa `expo-dev-client`; validar con `expo-doctor`; la bandeja in-app funciona sin push |
| El scheduler duplica avisos con varios workers | Medio | Job idempotente por `(family_id, user_id, type, period)` y ejecución separada del API |

## Post-Design Constitution Check

*Re-evaluación posterior al diseño (Phase 1):*

- [x] **I**: el diseño cubre exactamente las historias y requisitos de la spec; no añade presupuesto
  ni predicción.
- [x] **II**: stack y contenedorización intactos; el único servicio nuevo (`scheduler`) usa la misma
  imagen del backend y Docker Compose.
- [x] **III**: `DECIMAL(2)`, moneda única y ventana de gracia v1.2.0 implementadas en backend; el
  miembro solo ve lo propio y los totales agregados.
- [x] **IV**: sin integraciones prohibidas; la exportación no existe.
- [x] **V**: autoridad de validación en FastAPI; errores semánticos y mensajes i18n.
- [x] **VI**: cada decisión traza a FR/SC; no hay código sombra.
- [x] **Marca**: Kitho se mantiene y el copy deja de prometer finanzas futuras.

**Post-design gate result**: PASS.

## Complexity Tracking

*No violations - tracking not needed.*