# Implementation Plan: Registro de ingresos y gastos por categorías

**Branch**: `004-registro-gastos-ingresos` | **Date**: 2026-11-30 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/004-registro-gastos-ingresos/spec.md`

**Enmienda 2026-12-17** (FR-053, FR-054): el alta y la edición dejan de ser un formulario de una sola
pantalla y pasan a un **wizard de 3 pasos** compartido por web y móvil — (1) Categorías, (2) Fecha,
producto y descripción, (3) Monto — con avance automático al tocar una categoría, **Continuar** en el
paso 2, descripción multilínea plegada por defecto y guardado desde el propio teclado (`=` resuelve y
`✓` guarda, sin botón de guardar aparte). En móvil, el botón `+` de Movimientos pasa a botón circular
relleno con el color primario (≥ 44 de toque, etiqueta accesible **Registrar movimiento**) y el botón
`+` y el guardado exitoso reproducen dos sonidos breves distintos, solo en primer plano y respetando el
modo silencio. Sin cambios de backend, contrato, migraciones, tokens visuales ni entidades; la única
dependencia nueva es `expo-audio` (reproducción corta, ya recomendada por el SDK 58). Ver la sección
**Enmienda 2026-12-17 — Wizard de 3 pasos y feedback sonoro** y las decisiones R18–R23 en
`research.md`.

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

El registro se guía con un **wizard de 3 pasos** idéntico en web y móvil y con el mismo asistente para
alta y edición: el paso 1 elige la categoría (las pestañas Gastos/Ingresos quedan arriba de la
cuadrícula y tocar una categoría avanza solo), el paso 2 ordena fecha → producto → descripción (con la
descripción plegada por defecto, incluso al editar), y el paso 3 resuelve y guarda con el propio
teclado (`=`, `✓`), sin botón de guardar separado. El feedback del guardado en móvil incluye dos
sonidos breves y distintos (`+` y guardado exitoso) reproducidos solo en primer plano y respetando el
modo silencio del dispositivo, que nunca bloquean la navegación ni el guardado.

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
  `expo-notifications` y `expo-device` (push). Añadida en la enmienda 2026-12-17: `expo-audio`
  (recomendada `~58.0.12`) solo para los dos sonidos breves de interfaz.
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
- Apertura del wizard de movimiento con contexto cacheado: paso 1 visible sin indicador bloqueante,
  con familia y catálogo resueltos en paralelo (≤ 2 peticiones compartidas por apertura) y sin nueva
  petición de categorías al alternar Gastos/Ingresos.

**Constraints**:

- Moneda única de la familia; dos decimales; sin conversión.
- El backend es la autoridad de permisos, ventana de gracia, pertenencia y totales.
- Offline limitado a **altas nuevas**; editar y borrar exigen conexión.
- La ventana de gracia depende de la Constitución v1.2.0 ya aprobada.
- Límites de período calculados en `APP_TIMEZONE` (nueva variable, por defecto `UTC`).
- Cero valores visuales fuera de `design-tokens/tokens.json`; iconos solo del catálogo permitido.
- i18n completo es/en; sin jerga de modelo en la UI.
- Wizard (enmienda 2026-12-17): un solo asistente para alta y edición en web y móvil, en tres pasos;
  el estado del paso es local al componente, no viaja a la API y no altera `contracts/`; la descripción
  se pliega por defecto y su texto se conserva aunque no se despliegue; no existe botón de guardar
  separado del teclado.
- Sonido (enmienda 2026-12-17, solo móvil): efectos cortos con `expo-audio`, en primer plano y
  respetando el modo silencio (`playsInSilentMode: false`); un fallo de audio nunca bloquea la
  navegación ni el guardado.

**Scale/Scope**: 7 historias de usuario, 54 requisitos funcionales, 10 criterios de éxito. 6 tablas
nuevas (+1 de push tokens), ~14 endpoints, 5 pantallas nuevas por plataforma y 1 entrada de
navegación. Familias de hasta 5 integrantes activos y 2 administradores (Constitución v1.3.0); hasta
300 movimientos por mes como objetivo de rendimiento. La enmienda 2026-12-17 añade 3 pasos de wizard
reutilizables, un campo multilínea plegable, un módulo de sonido y 2 sonidos cortos en móvil, sin
tablas ni endpoints nuevos.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- [x] **I. Naturaleza y Alcance**: la feature se limita a registro de ingresos/gastos por categorías
  y su consulta. No incluye presupuesto, reajuste, recurrentes, predicción ni exportación. Todo
  requisito traza a `spec.md`.
- [x] **II. Stack Tecnológico**: se mantienen Next.js/TypeScript, React Native/Expo/TypeScript,
  FastAPI, PostgreSQL, SQLAlchemy y Docker Compose. Las dependencias nuevas son mínimas y
  justificadas (cola offline, red, push, scheduler y audio de interfaz).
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

La enmienda 2026-12-17 mantiene el gate en verde: añade **una** dependencia de cliente (`expo-audio`,
ya recomendada por el SDK 58) para los dos sonidos breves, sin sustituir el stack del Principio II ni
tocar los No-Objetivos; el wizard de movimiento es solo de interfaz y no duplica reglas de negocio, así
que el backend sigue siendo la autoridad de ventana, permisos y totales (Principios III y V).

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
| Wizard de movimiento | `MovementForm` pasa a orquestador con `step` local (1 categorías · 2 fecha/producto/descripción · 3 monto); las categorías viven en un componente `MovementStepCategory`, los campos en `MovementStepDetails` y el teclado en `MovementStepAmount`. Alta y edición comparten asistente; en edición arranca en el paso 1 con la categoría actual preseleccionada y solo `✓` guarda | FR-053; un único asistente para alta y edición (paridad web/móvil), sin ruta por paso ni estado global |
| Descripción plegable | El campo de descripción es multilínea y arranca plegado por defecto (también al editar con texto); se despliega con una flecha que expone su estado y su texto se conserva y se envía aunque siga plegado | FR-011; reduce ruido visual sin perder el dato ya escrito |
| Guardado en el teclado | `=` resuelve la operación pendiente y `✓` guarda; se elimina el botón de guardar separado. El aviso de duplicado y el error local siguen anclados al paso 3 | FR-005/FR-013; una sola acción de guardado y menos toques (SC-001) |
| Sonidos móviles | `frontend-mobile/lib/finance/sounds.ts` con `expo-audio` (`createAudioPlayer` singletons), assets `assets/sounds/{add,confirm}.wav`, `setAudioModeAsync({ playsInSilentMode: false, shouldPlayInBackground: false, interruptionMode: "mixWithOthers" })` y guarda `AppState.currentState === "active"` | FR-054; respeta el modo silencio en iOS y Android (silencioso/vibración) y no suena en segundo plano |
| Botón `+` móvil | Variante `filled` en `IconButton` (fondo `primary`, icono `onPrimary`, `touchTarget.min` ≥ 44) con etiqueta accesible `finance.history.register` | FR-053; reutiliza el componente `ui` en lugar de duplicar un botón ad hoc |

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
│   ├── offline-sync.md  # Cola, idempotencia y conflictos
│   └── movement-wizard.md  # Contrato de UI del wizard (pasos, guardado, sonidos)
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
│   │   ├── new/page.tsx                 # Wizard de 3 pasos (alta)
│   │   ├── [id]/page.tsx                # Wizard de 3 pasos (edición) + papelera
│   │   └── categories/page.tsx          # Catálogo (admin)
│   └── notifications/page.tsx
├── components/
│   ├── finance/
│   │   ├── CategoryGrid.tsx
│   │   ├── AmountKeypad.tsx
│   │   ├── MovementList.tsx
│   │   ├── MovementForm.tsx            # orquestador del wizard (step 1–3)
│   │   ├── MovementStepCategory.tsx    # paso 1: pestañas + cuadrícula
│   │   ├── MovementStepDetails.tsx     # paso 2: fecha, producto, descripción plegable
│   │   ├── MovementStepAmount.tsx      # paso 3: teclado (resuelve/guarda)
│   │   ├── MonthTotals.tsx
│   │   ├── MonthCloseBanner.tsx
│   │   ├── CategoryManager.tsx
│   │   └── ProductField.tsx
│   ├── ui/TextField.tsx                # + soporte multilínea (descripción)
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
    ├── movement-wizard.test.tsx         # pasos, descripción plegable, guardado
    ├── movement-list.test.tsx
    └── offline-queue.test.ts

frontend-mobile/
├── app/(app)/
│   ├── (tabs)/
│   │   ├── _layout.tsx                  # + pestaña Movimientos
│   │   ├── index.tsx                    # Resumen real en Home
│   │   └── movements.tsx                # Historial + botón `+` circular relleno (FR-053)
│   ├── movements/
│   │   ├── new.tsx                      # Wizard de 3 pasos (alta)
│   │   ├── [id].tsx                     # Wizard de 3 pasos (edición)
│   │   └── categories.tsx
│   └── notifications.tsx
├── components/
│   ├── finance/
│   │   ├── MovementForm.tsx             # orquestador del wizard (step 1–3)
│   │   ├── MovementStepCategory.tsx     # paso 1: pestañas + cuadrícula
│   │   ├── MovementStepDetails.tsx      # paso 2: fecha, producto, descripción plegable
│   │   ├── MovementStepAmount.tsx       # paso 3: teclado (resuelve/guarda)
│   │   └── …                            # equivalentes móviles del resto
│   └── ui/
│       ├── Field.tsx                    # + soporte multilínea (descripción)
│       └── IconButton.tsx               # + tone "filled" (botón `+` móvil)
├── assets/sounds/{add,confirm}.wav      # sonidos breves de interfaz (FR-054)
├── lib/
│   ├── finance/
│   │   ├── offline-queue.ts             # AsyncStorage + expo-network
│   │   ├── categories.ts
│   │   ├── money.ts
│   │   ├── sounds.ts                    # expo-audio: `+` y guardado (FR-054)
│   │   └── push.ts                      # expo-notifications/device
│   ├── api.ts
│   └── types.ts
└── __tests__/
    ├── finance-flow.test.tsx
    ├── amount-keypad.test.tsx
    ├── movement-wizard.test.tsx         # pasos, descripción plegable, guardado
    ├── sounds.test.ts                   # modo silencio, primer plano, fallo tolerado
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
nuevos ni se mueven rutas existentes. La enmienda 2026-12-17 no añade rutas ni paquetes: reparte el
formulario existente en tres pasos dentro de `components/finance/` en ambas apps, amplía dos componentes
`ui` (multilínea y variante rellena) y añade un módulo de sonido más dos assets cortos solo en móvil.

## Phase 0 / Phase 1 Outputs

- `research.md`: decisiones sobre dinero, zona horaria de período, cierre, seed, productos, offline,
  conflictos, duplicados, notificaciones, push, scheduler, cálculo de totales, catálogo visual,
  i18n y pruebas.
- `data-model.md`: entidades, columnas, índices, transiciones de estado, reglas de validación y
  matriz de permisos.
- `contracts/openapi.yaml`: endpoints, payloads, respuestas y códigos de error.
- `contracts/offline-sync.md`: formato de la cola, idempotencia, orden de envío y resolución de
  conflictos.
- `contracts/movement-wizard.md`: contrato de UI del wizard de alta/edición (pasos, navegación,
  validación por paso, guardado con `=`, `✓` y matriz de sonidos).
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

### Fase G — Enmienda 2026-12-17 (wizard y sonidos)

1. Ampliar `TextField` (web) y `Field` (móvil) con multilínea; añadir el tono `filled` a `IconButton`
   móvil.
2. Repartir `MovementForm` en `MovementStepCategory`, `MovementStepDetails` y `MovementStepAmount` en
   ambas apps, con `step` local, `Stepper`, foco por paso y **Continuar/Atrás**.
3. Retirar el botón de guardar separado y dejar el guardado en `✓` (con `=` para resolver), conservando
   duplicado, cola offline y solo lectura.
4. Añadir las claves i18n y regenerar mensajes (`node scripts/generate-shared.mjs`).
5. `lib/finance/sounds.ts`, assets y `expo-audio`; mock en `jest.setup.js`; conectar el sonido al `+` y
   al guardado correcto.
6. Actualizar e2e de alta y pruebas de web/móvil; `lint`, `typecheck`, `test` y `check-shared`.

### Fase H — Enmienda 2026-12-18 (carga rápida del wizard)

1. Contexto compartido de finanzas por usuario en `lib/finance/context.ts` (web y móvil): lectura de
   memoria/caché local, revalidación con deduplicación de peticiones en vuelo e invalidación versionada
   de categorías.
2. `MovementForm` y `app/(app)/movements/new` cache-first y con arranque paralelo de familia y catálogo
   en ambas apps; una única petición de categorías completas por apertura.
3. Precalentamiento desde Movimientos: `router.prefetch("/movements/new")` y contexto compartido en web;
   contexto compartido en móvil.
4. Invalidación de categorías tras crear/renombrar/archivar en `CategoryManager` de web y móvil.
5. Pruebas de render con caché y petición única de categorías; `lint`, `typecheck`, `test` y build.
6. Medición de rendimiento en web (Playwright) y móvil (Maestro/`performance.mark`) pendiente de un
   entorno con navegador y dispositivo/emulador operativos.

### Fase I — Enmienda 2026-12-18 (copy Atrás y cancelar con X)

1. Añadir la clave `finance.new.back` («Atrás» / «Back») y usarla solo en el wizard; no tocar
   `common.back` del resto de la app.
2. Añadir al encabezado del wizard (web y móvil) un botón icono **X** en la parte superior derecha,
   visible en los tres pasos, con etiqueta accesible `common.cancel`, touch ≥ 44 y foco visible.
3. Conectar la X a `onCancel` para descartar de inmediato el borrador y volver al historial, sin
   confirmación; retirar el botón **Cancelar** inferior del paso 1.
4. Actualizar pruebas de flujo/wizard/e2e de web y móvil: copy **Atrás**, X visible en pasos 1–3,
   cancelación inmediata y ausencia de Cancelar inferior.
5. `node scripts/generate-shared.mjs`, `check-shared`, `check-ui`, `lint`, `typecheck` y tests.

## Enmienda 2026-12-17 — Wizard de 3 pasos y feedback sonoro

**Alcance**: FR-053 y FR-054. Sin cambios de backend, `contracts/openapi.yaml`, `data-model.md`,
migraciones, tokens visuales, entidades ni i18n de backend. Afecta a `MovementForm` de web y móvil, al
botón `+` de Movimientos móvil y a dos componentes `ui` (multilínea y variante rellena). Se apoya en
piezas ya existentes: `Stepper`, `Tabs`, `CategoryGrid`, `AmountKeypad`, `ProductField`, el aviso de
duplicado, la cola offline y el `client_id` idempotente.

### Technical Context (delta)

- **Dependencias**: `expo-audio` (recomendada `~58.0.12`), solo en móvil, para dos sonidos cortos. Sin
  dependencias nuevas en web ni backend.
- **Contrato**: sin cambios. El wizard es estado de cliente; el backend sigue decidiendo permisos,
  ventana, duplicados y totales. `contracts/openapi.yaml` y `contracts/offline-sync.md` no cambian.
- **UI**: se amplían dos componentes `ui` — multilínea en `TextField` (web) / `Field` (móvil) y una
  variante `filled` en `IconButton` (móvil) — en lugar de crear botones o inputs ad hoc.

### Diseño

1. **Orquestador**: `MovementForm` conserva su API pública (`currency`, `initial`, `draft`, `readOnly`,
   `onSaved`, `onDone`, `onCancel`) y añade un estado local `step: 1 | 2 | 3`. No hay ruta por paso ni
   estado global: el borrador persistido de la spec 003 no se reutiliza aquí porque el registro no
   necesita sobrevivir a una recarga. Alta y edición usan el mismo asistente; en edición arranca en el
   paso 1 con la categoría actual preseleccionada y **Continuar** habilitado, de modo que revisar o
   cambiar el monto no obliga a re-elegir categoría.
2. **Paso 1 — Categorías** (`MovementStepCategory`): pestañas **Gastos**/**Ingresos** arriba de la
   cuadrícula; tocar una categoría la selecciona y avanza al paso 2 automáticamente. Cambiar de pestaña
   limpia la categoría y no avanza. Sin acción primaria de botón: la acción es la propia categoría.
3. **Paso 2 — Fecha, producto y descripción** (`MovementStepDetails`): orden Fecha → Producto (solo
   gastos) → Descripción. La acción primaria es **Continuar**; **Atrás** vuelve al paso 1 sin perder
   nada. La descripción es un área de texto multilínea **plegada por defecto** (también al editar con
   texto existente); un control con flecha la despliega/pliega, expone su estado (`aria-expanded` /
   `accessibilityState.expanded`) y mantiene el texto, que se envía aunque siga plegada.
4. **Paso 3 — Monto** (`MovementStepAmount`): el teclado ya alterna `=`/`✓`; `=` resuelve la operación
   pendiente y `✓` guarda. Se elimina el botón de guardar separado en web y móvil. El aviso de
   duplicado y los errores locales quedan anclados al paso 3, junto al teclado; el éxito sigue siendo
   local y navega como hoy. Con `readOnly` (mes cerrado u offline en edición) el asistente se recorre
   con **Continuar/Atrás** para revisar, todos los controles están deshabilitados y no hay acción de
   guardado.
5. **Progreso y foco**: se reutiliza `Stepper` con tres títulos y el progreso "Paso {n} de 3"
   anunciado en live region; al cambiar de paso el foco se mueve al encabezado del paso (web) y se
   anuncia el paso (móvil). `aria-current="step"`/estado seleccionado marcan el paso activo.
6. **Botón `+` móvil** (FR-053): en `app/(app)/(tabs)/movements.tsx` el control pasa a la variante
   `filled` de `IconButton` (círculo con `shape.full`, fondo `colors.primary`, icono `Plus` en
   `colors.onPrimary`, `touchTarget.min` = 48 ≥ 44) con etiqueta accesible
   `finance.history.register` = **Registrar movimiento** / **Record movement**. Conserva su posición en
   el encabezado del historial. Web no cambia.
7. **Sonidos móviles** (FR-054): `lib/finance/sounds.ts` expone `playAddSound()` y
   `playConfirmSound()`, con dos assets cortos y distintos (`assets/sounds/add.wav`,
   `assets/sounds/confirm.wav`) cargados por `createAudioPlayer` reutilizable y `seekTo(0) + play()` para
   repetir. Configuración única con
   `setAudioModeAsync({ playsInSilentMode: false, shouldPlayInBackground: false, interruptionMode: "mixWithOthers" })`,
   que en iOS y Android suprime el audio en modo silencio/vibración. Ambas funciones son no-op fuera de
   móvil, si `AppState.currentState !== "active"` o si `expo-audio` falla (se traga el error): nunca
   bloquean la navegación ni el guardado.
8. **Cuándo suena**:
   - `playAddSound()` al pulsar `+`, antes de navegar, sin esperar la reproducción.
   - `playConfirmSound()` **solo** tras un guardado correcto (creación/edición en línea `201`/`200` o
     alta encolada sin conexión); nunca ante error de validación, error de red no encolado ni al
     mostrar el aviso de duplicado (suena cuando el usuario confirma **Guardar igual** y la operación se
     completa).
9. **Copy nuevo** (`shared/i18n/{es,en}.json`, regenerado con `node scripts/generate-shared.mjs`):
   `finance.new.steps.{category,details,amount}`, `finance.new.progress` ("Paso {current} de {total}"),
   `finance.new.continue`, `finance.new.description.{expand,collapse}` y
   `finance.history.register`. **Atrás** reutiliza `common.back`; no se duplica copy de acciones ya
   existentes ni se introduce jerga de modelo.

### Archivos

```text
frontend-web/
├── components/finance/MovementForm.tsx            # orquestador del wizard
├── components/finance/MovementStepCategory.tsx    # nuevo
├── components/finance/MovementStepDetails.tsx     # nuevo
├── components/finance/MovementStepAmount.tsx      # nuevo
├── components/ui/TextField.tsx                    # + multilínea
└── __tests__/{movement-wizard,finance-flow}.test.tsx

frontend-mobile/
├── components/finance/MovementForm.tsx            # orquestador del wizard
├── components/finance/MovementStepCategory.tsx    # nuevo
├── components/finance/MovementStepDetails.tsx     # nuevo
├── components/finance/MovementStepAmount.tsx      # nuevo
├── components/ui/Field.tsx                        # + multilínea
├── components/ui/IconButton.tsx                   # + tone "filled"
├── app/(app)/(tabs)/movements.tsx                 # `+` relleno + sonido de agregar
├── lib/finance/sounds.ts                          # nuevo
├── assets/sounds/{add,confirm}.wav                # nuevos
├── jest.setup.js                                  # mock de expo-audio
└── __tests__/{movement-wizard,sounds}.test.tsx

shared/i18n/{es,en}.json                           # claves nuevas; regenerar mensajes
specs/004-registro-gastos-ingresos/                # plan, research, data-model, ux-checklist,
                                                   # quickstart y contracts/movement-wizard.md
```

### Matriz de estados (wizard y sonido)

| Estado | Wizard de movimiento | Sonido móvil |
| --- | --- | --- |
| Carga inicial | categorías del paso 1 con indicador accesible; migas `Stepper` estables | n/a |
| Carga de acción | `✓` con progreso local y deshabilitado mientras guarda | n/a |
| Vacío | paso 1 con mensaje de catálogo vacío (ya existente) | n/a |
| Error de carga | error en el paso 1 con reintento; el resto del asistente no se pierde | n/a |
| Error de acción local | mensaje junto al teclado (paso 3); se permanece en el paso | sin sonido de confirmación |
| Sin permiso | miembro: sin acceso al catálogo de categorías; el wizard de movimiento sigue igual | n/a |
| Éxito local | confirmación local y navegación al historial | suena una vez, tras el guardado correcto |
| Offline / timeout | alta: `✓` encola localmente; edición: bloqueada con explicación | suena al encolar como guardado local |
| Aviso de duplicado | banner no bloqueante en el paso 3 | no suena hasta confirmar y guardar |
| Movimiento reducido (FR-024) | pasos sin animaciones obligatorias | n/a |
| App en segundo plano | n/a | no suena |

### Pruebas

- **Web (Jest)**: el paso 1 avanza al tocar una categoría; **Continuar** lleva al paso 3 y **Atrás**
  conserva los valores; no existe botón de guardar separado y `✓` guarda; `=` resuelve la operación;
  la descripción arranca plegada al editar con texto y su contenido se envía sin desplegarla;
  `readOnly` permite revisar los tres pasos sin guardar; `jest-axe` sin violaciones y el paso activo
  expuesto.
- **Móvil (Jest)**: los mismos escenarios con RNTL; el `+` se renderiza como botón relleno con la
  etiqueta **Registrar movimiento**; `sounds.ts` reproduce en `+` y tras guardar, es no-op en segundo
  plano, no suena en error/duplicado y tolera el fallo de `expo-audio` (mock en `jest.setup.js`).
- **e2e web (Playwright)**: actualizar `finance.spec.ts` al flujo de tres pasos (categoría → Continuar →
  monto → `✓`) y mantener los recorridos de accesibilidad (`a11y-axe`, `a11y-keyboard`) y responsive
  de `/movements/new`.
- **Manual**: `quickstart.md` escenarios 2, 5 y 10 (pasos, `=`/`✓`, descripción plegada y sonidos con
  modo silencio y app en segundo plano).

### Constitution Check (enmienda)

Sin violaciones. El wizard es una decisión de interfaz: no duplica reglas de negocio ni introduce
validaciones autoritativas en cliente (Principios III y V); el backend sigue siendo la autoridad de
permisos, ventana y totales. `expo-audio` es una dependencia de cliente ya recomendada por el SDK 58,
justificada por FR-054 y sin sustituir ninguna pieza del Principio II. No se introducen valores
visuales fuera de tokens: el botón `+` y el campo plegable usan roles existentes (`primary`,
`onPrimary`, `shape.full`, `touchTarget.min`) y el movimiento reducido se respeta.

## Enmienda 2026-12-18 — Carga rápida del wizard

**Alcance**: FR-055 (y SC-011). Sin cambios de backend, `contracts/openapi.yaml`, `data-model.md`,
migraciones, tokens visuales, entidades ni copy i18n nuevo. Afecta a `lib/finance/context.ts` y
`lib/finance/cache.ts` de web y móvil, a `MovementForm` y a las pantallas de alta y de historial de
Movimientos de ambas apps, y a `CategoryManager` para invalidar el catálogo.

### Technical Context (delta)

- **Dependencias**: ninguna nueva. Se reutiliza `localStorage` en web y `AsyncStorage` en móvil a
  través de `lib/finance/cache.ts`.
- **Contrato**: sin cambios. Siguen siendo los mismos `GET /family`, `GET /categories` y mutaciones de
  categorías; el cambio es de orquestación y caché en cliente.
- **Datos**: sin cambios; las claves de caché existentes se amplían con `clearCategoriesCache` y el
  contexto en memoria queda aislado por `user.id`.

### Diseño

1. **Contexto compartido** (`lib/finance/context.ts` en web y móvil): `peekFamily`/`peekCategories`
   leen memoria y, si no hay, la caché local (síncrona en web, asíncrona en móvil). `refreshFamily` y
   `refreshCategories` revalidan contra la API, guardan en memoria y caché, deduplican peticiones en
   vuelo por usuario y `refreshCategories` ignora respuestas obsoletas si hubo invalidación durante la
   petición. `resetFinanceContextForTests` limpia el estado en memoria entre pruebas.
2. **Arranque cache-first**: `MovementForm` inicializa las categorías desde la caché y solo muestra el
   estado de carga si no hay datos; la pantalla de alta hidrata la moneda desde la familia cacheada y
   lanza `refreshCategories` y `refreshFamily` en paralelo, sin esperar la una a la otra. Ante fallo
   de red se conserva la caché; un `401`/`403` no se enmascara con caché y sigue el flujo de sesión.
3. **Precalentamiento**: la lista de Movimientos web usa `refreshFamily`/`refreshCategories` y llama a
   `router.prefetch("/movements/new")`; la pestaña Movimientos móvil usa el mismo contexto. Así el
   wizard reutiliza la petición en vuelo o el contexto ya resuelto.
4. **Catálogo completo una vez**: `MovementForm` móvil pide `GET /categories` sin `tipo`, filtra por
   pestaña en cliente y no vuelve a pedir al cambiar Gastos/Ingresos. Web ya pedía el catálogo completo.
5. **Invalidación**: `CategoryManager` (web y móvil) llama a `invalidateCategories` tras crear,
   renombrar o archivar; incrementa la versión, borra memoria y ejecuta `clearCategoriesCache` para
   que la siguiente apertura revalide. La caché de familia no se toca.
6. **Estados y accesibilidad**: sin cambios en la matriz de estados; con caché no aparece un spinner
   bloqueante sobre contenido ya disponible, y sin caché se mantienen carga accesible, error con
   reintento y vacío. No hay cambios de foco, teclado, live regions ni tokens.

### Archivos

```text
frontend-web/
├── lib/finance/{context,cache}.ts
├── components/finance/{MovementForm,CategoryManager}.tsx
├── app/(app)/movements/{page,new/page}.tsx
└── __tests__/finance-flow.test.tsx

frontend-mobile/
├── lib/finance/{context,cache}.ts
├── components/finance/{MovementForm,CategoryManager}.tsx
├── app/(app)/movements/new.tsx
├── app/(app)/(tabs)/movements.tsx
└── __tests__/finance-flow.test.tsx

specs/004-registro-gastos-ingresos/
├── spec.md, plan.md, research.md, tasks.md, quickstart.md, ux-checklist.md
└── contracts/movement-wizard.md
```

### Pruebas

- **Web (Jest)**: las categorías cacheadas renderizan el paso 1 antes de que resuelva `listCategories`;
  la petición se revalida una sola vez y el contexto se reinicia entre pruebas.
- **Móvil (Jest)**: mismos escenarios de render inmediato con caché; cambiar Gastos/Ingresos mantiene
  una sola llamada `listCategories()` sin `tipo`.
- **Medición**: pendiente de ejecutar Playwright con Chromium operativo y Maestro/`adb` con
  dispositivo o emulador; registrar tiempos y peticiones en `quickstart.md`/T170.

### Constitution Check (enmienda)

Sin violaciones. El cambio es de rendimiento y orquestación en cliente: no añade reglas de negocio ni
validaciones autoritativas (III y V), no cambia el stack ni añade dependencias (II), no introduce
integraciones (IV) y cada comportamiento traza a FR-055/SC-011 y a `contracts/movement-wizard.md` (VI).
Las cachés usan las claves por usuario ya existentes y se invalidan tras mutaciones; no se añaden
valores visuales ni claves i18n.

## Enmienda 2026-12-18 — Copy Atrás y cancelar con X

**Alcance**: FR-056 y FR-057. Sin cambios de backend, `contracts/openapi.yaml`, `data-model.md`,
migraciones, entidades ni tokens visuales. Afecta al encabezado del wizard (`MovementForm`), a los
pasos 1–3 (`MovementStep*`), a las pantallas que montan el wizard (alta y edición) y a una clave i18n
nueva del wizard. La cancelación ya existe como callback `onCancel` en web y móvil; no se añade lógica
de negocio nueva.

### Technical Context (delta)

- **Dependencias**: ninguna nueva. Se reutiliza el icono `X` de Lucide y el botón icono existente de
  `components/ui` (`IconButton` en móvil; `Button`/control icono en web) con los tokens de tamaño,
  color y foco ya disponibles.
- **Contrato**: sin cambios de API. `contracts/movement-wizard.md` documenta el nuevo control de
  cancelar y el copy del botón Atrás.
- **Datos**: sin cambios. El borrador del wizard es estado local; al pulsar X se descarta igual que
  con el actual `onCancel`.

### Diseño

1. **Copy Atrás**: se añade `finance.new.back` a `shared/i18n/es.json` (`"Atrás"`) y
   `shared/i18n/en.json` (`"Back"`), se regeneran los mensajes con `node scripts/generate-shared.mjs`
   y se usa en los botones de retroceso del paso 2 y del paso 3. `common.back` permanece «Volver» en
   el resto de la app.
2. **X superior derecha**: el wizard muestra una fila superior con el `Stepper` y, a la derecha, un
   botón icono `X` visible en los tres pasos. En web es un `<button type="button">` con
   `aria-label={t("common.cancel")}` (o el equivalente del componente `ui`), foco visible y área
   táctil ≥ 44; en móvil se usa `IconButton` con `accessibilityLabel={t("common.cancel")}` y
   `touchTarget.min` ≥ 44. El icono es decorativo (`aria-hidden` / no anunciado) y el nombre accesible
   es **Cancelar** / **Cancel**.
3. **Cancelar en cualquier paso**: la X invoca directamente `onCancel` (sin diálogo) en los pasos 1,
   2 y 3, de modo que en alta y edición vuelve al historial y descarta el borrador local. Queda
   deshabilitada solo mientras se está guardando (`saving`) para no abandonar una petición en curso.
4. **Sin duplicidad**: se retira el botón **Cancelar** inferior del paso 1 en web y móvil; la X es la
   única acción de cancelar del wizard. **Atrás** sigue siendo la acción secundaria para retroceder de
   paso (no cancela) y **Continuar** / `=`/`✓` conservan la acción primaria.
5. **Estados y accesibilidad**: la matriz de 8 estados no cambia; la X está presente en carga, error,
   vacío, sin permiso y offline (en edición offline el wizard está en solo lectura y X permite salir).
   No se introduce copy de confirmación ni se toca el sonido de `+`/guardado. En edición con `readOnly`
   la X sigue disponible; en móvil se mantiene el gesto de volver del header de `Page` como navegación
   del contenedor, sin quitar la X del wizard.

### Archivos

```text
frontend-web/
├── components/finance/MovementForm.tsx            # fila Stepper + X, onCancel
├── components/finance/MovementStepCategory.tsx    # retirar botón Cancelar inferior
├── components/finance/MovementStepDetails.tsx     # copy Atrás (finance.new.back)
├── components/finance/MovementStepAmount.tsx      # copy Atrás (finance.new.back)
└── __tests__/{movement-wizard,finance-flow,movement-edit}.test.tsx

frontend-mobile/
├── components/finance/MovementForm.tsx            # fila Stepper + IconButton X, onCancel
├── components/finance/MovementStepCategory.tsx    # retirar botón Cancelar inferior
├── components/finance/MovementStepDetails.tsx     # copy Atrás (finance.new.back)
├── components/finance/MovementStepAmount.tsx      # copy Atrás (finance.new.back)
└── __tests__/{movement-wizard,finance-flow,movement-edit}.test.tsx

shared/i18n/{es,en}.json                           # clave finance.new.back; regenerar mensajes
specs/004-registro-gastos-ingresos/
├── spec.md, plan.md, research.md, quickstart.md, ux-checklist.md
└── contracts/movement-wizard.md
```

### Matriz de estados (X y copy)

| Estado | Comportamiento |
| --- | --- |
| Carga inicial | X visible y operativa en el encabezado del wizard; no bloquea el paso 1 |
| Carga de acción | X deshabilitada mientras `saving` para no abandonar el guardado |
| Vacío | X visible en el paso 1 (catálogo vacío) y permite cancelar |
| Error de carga | X visible junto al error con reintento; cancelar sigue disponible |
| Error de acción local | X disponible; no descarta el error hasta que el usuario decide |
| Sin permiso | X visible; el wizard de solo lectura puede cerrarse |
| Éxito local | Tras guardar, el flujo sigue saliendo por `onSaved`/`onDone`; X no interfiere |
| Offline / timeout | X visible; en alta encola con `✓` o cancela con X sin encolar; en edición bloqueada permite salir |
| Teclado / lector de pantalla | X alcanzable con Tab, foco visible y nombre accesible **Cancelar**; Atrás conserva su nombre |
| Touch | X ≥ 44 y sin solaparse con el Stepper |

### Pruebas

- **Web (Jest/RTL)**: el botón de retroceso muestra **Atrás** y no **Volver** en pasos 2 y 3; la X
  tiene nombre accesible **Cancelar**, aparece en los pasos 1, 2 y 3 y llama a `onCancel` sin pedir
  confirmación; no existe el botón **Cancelar** inferior en el paso 1; `jest-axe` sin violaciones.
- **Móvil (Jest/RNTL)**: mismos escenarios; la X usa `accessibilityLabel` **Cancelar**, touch ≥ 44 y
  `onCancel`; **Atrás** en pasos 2 y 3.
- **e2e web (Playwright)**: actualizar el recorrido de `/movements/new` y edición para abrir con X y
  cancelar desde un paso intermedio; comprobar que el historial recibe la navegación y que **Atrás**
  conserva los valores al retroceder.
- **Manual**: `quickstart.md` escenarios 2, 5 y 12.

### Constitution Check (enmienda)

Sin violaciones. El cambio es de copy/control de interfaz: no añade reglas de negocio ni validaciones
autoritativas (III y V), no cambia el stack ni añade dependencias (II), no introduce integraciones
(IV) y traza a FR-056/FR-057 y a `contracts/movement-wizard.md` §1–§3/§9 (VI). La X reutiliza el
componente de botón icono, tokens y accesibilidad existentes; no hay valores visuales ni claves i18n
sin traducir (UX). La cancelación inmediata es una decisión explícita de la spec y no requiere
confirmación destructiva porque el borrador local no persiste.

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
| FR-053–FR-054 | wizard `MovementForm`/`MovementStep*` (web y móvil), `IconButton` `filled`, `app/(app)/(tabs)/movements.tsx`, `lib/finance/sounds.ts`, `contracts/movement-wizard.md` |
| FR-055 | `lib/finance/{context,cache}.ts`, `MovementForm`, `app/(app)/movements/new` y Movimientos (web y móvil), `CategoryManager`, `contracts/movement-wizard.md` §10 |
| FR-056–FR-057 | `MovementForm` y `MovementStep*` (web y móvil), `shared/i18n/{es,en}.json`, `contracts/movement-wizard.md` §1–§3/§9 |
| SC-001–SC-011 | Testing and Quality Gates + `quickstart.md` |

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
  catálogo; e2e de alta, filtro, cierre y offline con `page.route`. El e2e de alta recorre los tres
  pasos del wizard y guarda con `✓`.
- **Móvil**: `pnpm run lint && pnpm run typecheck && pnpm test`; pruebas de teclado, cola, permisos y
  push (token simulado). Añadido: pasos del wizard, descripción plegable, botón `+` relleno con su
  etiqueta accesible y `lib/finance/sounds.ts` (primer plano, modo silencio y fallo tolerado) con
  `expo-audio` mockeado en `jest.setup.js`.
- **Wizard (paridad)**: las pruebas de web y móvil cubren la misma secuencia (categoría → paso 2 →
  **Continuar** → paso 3 → `=`/`✓`), la ausencia de botón de guardar separado, el retroceso sin pérdida,
  la edición con datos precargados y el modo de solo lectura.
- **Cancelar y copy (FR-056–FR-057)**: en web y móvil, **Atrás** (nunca «Volver») en los botones de
  retroceso del wizard; X visible en los pasos 1–3 con nombre accesible **Cancelar**, touch ≥ 44,
  cancelación inmediata vía `onCancel` y ausencia del botón **Cancelar** inferior del paso 1; e2e y
  `jest-axe` actualizados.
- **Carga del wizard**: pruebas de web y móvil del render inmediato con contexto cacheado y de la
  petición única de categorías al alternar pestañas; la medición temporal en Playwright/dispositivo se
  registra como pendiente hasta contar con navegador y `adb`/Maestro operativos.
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
| El wizard pierde lo escrito al retroceder o cambiar de paso | Medio | Un solo estado de formulario en el orquestador; **Atrás** solo cambia `step` y las pruebas cubren ida y vuelta con valores intactos |
| La edición queda rota por el nuevo flujo (alta y edición comparten asistente) | Alto | Pruebas específicas de edición con datos precargados, descripción plegada y `✓`; el paso 1 arranca con la categoría actual para no forzar cambios |
| El sonido molesta o falla en dispositivos | Bajo | Dos efectos muy cortos, solo en primer plano y con el modo silencio respetado; `expo-audio` envuelto en `try/catch` y mockeado en pruebas: nunca bloquea navegación ni guardado |
| El sonido suena en errores o duplicados | Medio | El sonido de confirmación se dispara únicamente en la rama de guardado exitoso (red o cola); pruebas negativas para validación, red y duplicado |
| `expo-audio` exige build nativo nuevo | Bajo | La app ya usa `expo-dev-client`; validar con `expo-doctor` y confirmar que el fallo de audio no afecta al flujo |
| Catálogo cacheado obsoleto tras mutar categorías | Medio | `CategoryManager` invalida la caché de categorías (memoria, almacenamiento y versión en vuelo) tras crear, renombrar o archivar; pruebas de flujo y tarea de verificación |
| Caché compartida entre usuarios o usada tras `401`/`403` | Alto | Claves y mapas en memoria por `user.id`; un fallo de autenticación no cae a la caché y sigue `useAuthGuard`; `resetFinanceContextForTests` aísla las pruebas |
| Medición de rendimiento no ejecutada en este entorno | Bajo | Tareas T160–T169 cubren pruebas funcionales; T170 queda pendiente para Playwright con Chromium y Maestro/`adb` en dispositivo o emulador |
| Pérdida accidental de un borrador al pulsar X | Medio | Decisión explícita de la spec: cancelar descarta de inmediato como el actual Cancelar; la X está separada de las acciones primarias y deshabilitada mientras se guarda; pruebas cubren cancelación desde los tres pasos |
| Duplicidad entre X y el Cancelar inferior del paso 1 | Bajo | Tarea explícita de retirar el botón **Cancelar** inferior en web y móvil; pruebas verifican que solo queda la X |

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

En la enmienda 2026-12-17 (wizard de 3 pasos y sonidos) se mantiene el veredicto: el asistente es
solo de interfaz y no duplica reglas (I, III y V); `expo-audio` es una dependencia de cliente acotada
a dos efectos y no altera el stack ni la contenedorización (II); no hay integraciones prohibidas (IV);
cada paso traza a FR-053/FR-054 y al contrato de UI, sin código sombra (VI); el botón `+` y el campo
plegable usan roles de token existentes y respetan el movimiento reducido (UX).

En la enmienda 2026-12-18 (carga rápida del wizard) el veredicto también se mantiene: la caché y la
deduplicación son orquestación de cliente sin reglas de negocio nuevas (I, III y V); no hay
dependencias ni servicios nuevos (II, IV); cada punto traza a FR-055/SC-011 y al contrato de UI §10
(VI); no se tocan tokens ni copy (UX).

En la enmienda 2026-12-18 (copy Atrás y cancelar con X) se mantiene el veredicto: solo cambia la
etiqueta del retroceso del wizard y se añade un control de cancelación en el encabezado (I, VI); sin
dependencias, servicios ni cambios de datos (II, IV); el borrador local se descarta por `onCancel`
sin reglas de negocio nuevas (III, V); la X reutiliza tokens y accesibilidad existentes (UX).

## Complexity Tracking

*No violations - tracking not needed.*