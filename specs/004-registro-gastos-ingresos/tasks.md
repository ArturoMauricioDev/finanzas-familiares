---

description: "Task list for 004-registro-gastos-ingresos"
---

# Tasks: Registro de ingresos y gastos por categorías

**Input**: Design documents from `/home/toor/finanzas-familiares/specs/004-registro-gastos-ingresos/`

**Prerequisites**: `plan.md`, `spec.md` (7 historias P1–P7 + enmiendas 2026-12-17, 2026-12-18 y
2026-12-21), `research.md`, `data-model.md`, `contracts/`, `quickstart.md`,
`.specify/memory/constitution.md` (v1.3.0), `.opencode/skills/kitho-ux/SKILL.md`.

**Tests**: Incluidos. El plan (`Testing and Quality Gates`), el DoD de UI (`docs/ux-playbook.md` §10) y
FR-052/SC-010 exigen `pytest`, `lint`, `typecheck`, `test` y `jest-axe` en verde.

**Organization**: Tareas agrupadas por historia de usuario para implementación y prueba independientes.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: paralelizable (archivos distintos, sin dependencias pendientes)
- **[Story]**: US1…US7 (solo en fases de historia)
- Rutas absolutas de proyecto relativas a la raíz del repo

## Path Conventions

Multi-proyecto: `backend/` (FastAPI), `frontend-web/` (Next.js 15), `frontend-mobile/` (Expo SDK 58),
`shared/` (i18n, errores, catálogo) y `design-tokens/`.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: dependencias, configuración, catálogo compartido y regeneración de artefactos.

- [x] T001 Añadir `apscheduler==3.10.*` a `backend/requirements.txt`.
- [x] T002 [P] Añadir a `frontend-mobile/package.json` las dependencias `@react-native-async-storage/async-storage`, `expo-network`, `expo-notifications`, `expo-device` con las versiones compatibles de Expo SDK 58 (`npx expo install`).
- [x] T003 [P] Añadir a `backend/app/core/config.py` las settings `APP_TIMEZONE: str = "UTC"` y `EXPO_PUSH_URL: str = "https://exp.host/--/api/v2/push/send"`.
- [x] T004 [P] Crear `shared/finance/category-catalog.json` con el catálogo visual cerrado: claves de icono permitidas (`home`, `utensils`, `car`, `heart-pulse`, `book-open`, `gamepad-2`, `zap`, `shopping-bag`, `repeat`, `paw-print`, `briefcase`, `sparkles`, `tag`, `rotate-ccw`, `gift`, `more-horizontal`), roles de color permitidos (`primary`, `secondary`, `tertiary`, `error`, `success`, `warning`) y la seed completa: gastos `food`/Alimentación/`utensils`, `home`/Hogar/`home`, `transport`/Transporte/`car`, `health`/Salud/`heart-pulse`, `education`/Educación/`book-open`, `leisure`/Ocio/`gamepad-2`, `services`/Servicios/`zap`, `shopping`/Compras/`shopping-bag`, `subscriptions`/Suscripciones/`repeat`, `pets`/Mascotas/`paw-print`, `other_expense`/Otros/`more-horizontal`; ingresos `salary`/Salario/`briefcase`, `freelance`/Freelance-Extra/`sparkles`, `sales`/Ventas/`tag`, `refunds`/Reembolsos/`rotate-ccw`, `gifts`/Regalos/`gift`, `other_income`/Otros/`more-horizontal`.
- [x] T005 [P] Añadir a `shared/errors/error-keys.json` los códigos `admin_only`, `forbidden_movement`, `author_filter_forbidden`, `category_duplicate`, `category_archived`, `category_not_expense`, `category_not_found`, `category_not_available`, `duplicate_movement`, `movement_not_found`, `period_invalid`, `period_closed`, `period_not_closable`, `not_deleted`, `notification_not_found` con sus claves `errors.details.*`.
- [x] T006 [P] Añadir los textos `finance.*` completos a `shared/i18n/es.json` y `shared/i18n/en.json`: `finance.nav.movements`, pestañas Gastos/Ingresos, rejilla, teclado (dígitos, `+`, `-`, `=`, confirmar), fecha `Hoy`/calendario, producto, nota, estados (carga, vacío, error+reintento, sin permiso, éxito, offline/pendiente), historial (totales ingresos/gastos/balance, subtotal por día, filtros, buscar), catálogo (crear/renombrar/archivar, semilla, solo admin), cierre de mes (banner, confirmación, solo lectura), notificaciones (bandeja, badge, cierre de mes, pendiente/huérfano) y los `errors.details.*` de T005.
- [x] T007 Añadir el servicio `scheduler` a `docker-compose.yml` (mismo `build: ./backend`, `command: python -m app.jobs.scheduler`, `depends_on: db`, `env_file: .env`).
- [x] T008 Ejecutar `node scripts/generate-shared.mjs` y verificar que se regeneran `frontend-web/lib/i18n/messages.generated.ts`, `frontend-mobile/lib/i18n/messages.generated.ts` y los catálogos de errores (depende de T004, T005, T006).

**Checkpoint**: infraestructura y copy compartido listos.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: persistencia, período/ventana, membresía, errores estructurados y lectura de categorías.
**⚠️ CRITICAL**: ninguna historia puede empezar hasta completar esta fase.

- [x] T009 [P] Crear `backend/app/models/category.py` con `Category` (`id` UUID PK; `family_id` FK `families.id` not null on delete cascade; `tipo` Enum `expense|income` not null; `nombre` String(60) not null no vacío; `nombre_normalizado` String(60) not null; `icono` String(40) not null; `color_rol` String(30) not null default `primary`; `orden` Integer not null default 0; `seed_key` String(40) nullable; `archived_at` DateTime(tz) nullable; `created_at`/`updated_at` not null default now con on update) y `Product` (`id` UUID PK; `family_id` FK not null; `category_id` FK `categories.id` not null on delete restrict; `nombre` String(80) not null no vacío; `nombre_normalizado` String(80) not null; `created_by` FK `users.id` not null; `created_at` not null default now). Incluir `UNIQUE (family_id, seed_key)` parcial donde `seed_key IS NOT NULL`, `UNIQUE (family_id, tipo, nombre_normalizado)`, `UNIQUE (category_id, nombre_normalizado)` e índices `(family_id, tipo, archived_at)`, `(family_id, category_id)`, `(family_id, nombre_normalizado)`.
- [x] T010 [P] Crear `backend/app/models/movement.py` con `MovementType` (`expense`, `income`) y `Movement` (`id` UUID PK; `family_id` FK not null on delete cascade; `author_user_id` FK `users.id` not null; `tipo` Enum not null; `monto` Numeric(12,2) not null con `CHECK (monto > 0)`; `category_id` FK not null on delete restrict; `product_id` FK `products.id` nullable on delete restrict; `fecha` Date not null; `nota` String(280) nullable; `client_id` UUID nullable; `created_at`/`updated_at` not null default now con on update; `deleted_at` DateTime(tz) nullable). Incluir `UNIQUE (family_id, client_id)` parcial donde `client_id IS NOT NULL`, el constraint que impide `product_id` en `tipo = 'income'`, e índices `(family_id, fecha DESC)`, `(family_id, category_id, fecha)`, `(family_id, author_user_id, fecha)`, `(family_id, product_id, fecha)`.
- [x] T011 [P] Crear `backend/app/models/monthly_close.py` con `MonthlyClose` (`id` UUID PK; `family_id` FK not null on delete cascade; `period` String(7) `YYYY-MM` not null; `closed_by` FK `users.id` not null; `closed_at` DateTime(tz) not null default now; `origin` Enum(`manual`) not null default `manual`) con `UNIQUE (family_id, period)`.
- [x] T012 [P] Crear `backend/app/models/notification.py` con `NotificationType` (`month_close`) y `Notification` (`id` UUID PK; `family_id` FK not null; `user_id` FK `users.id` not null on delete cascade; `type` Enum not null; `period` String(7) nullable; `payload` JSONB not null default `{}`; `read_at` DateTime(tz) nullable; `pushed_at` DateTime(tz) nullable; `created_at` not null default now) con `UNIQUE (family_id, user_id, type, period)` e índice `(user_id, read_at, created_at DESC)`; y `PushToken` (`id` UUID PK; `user_id` FK not null on delete cascade; `token` String(255) not null unique; `platform` Enum(`web`,`ios`,`android`) not null; `created_at`/`updated_at`) con índice `(user_id)`.
- [x] T013 Registrar las nuevas entidades en `backend/app/models/__init__.py` (importar `Category`, `Product`, `Movement`, `MonthlyClose`, `Notification`, `PushToken`) para que Alembic las descubra.
- [x] T014 Crear `backend/app/core/period.py` con helpers en `APP_TIMEZONE`: `period_of(fecha) -> "YYYY-MM"`, `current_period()`, `previous_period()`, `grace_end(period)`, `is_editable(db, family_id, period)` (mes corriente o mes anterior con día local ≤ 7 y sin `MonthlyClose`) y `can_close(db, family_id, period, role)` (admin, mes anterior, dentro de la gracia, sin cierre).
- [x] T015 Añadir a `backend/app/core/deps.py` la dependencia `require_active_membership` que resuelve `user_id`, `family_id` y `role` desde la membresía activa y devuelve `403 userWithoutFamily` si no existe.
- [x] T016 Extender `backend/app/core/errors.py` para aceptar `detail` como objeto `{code, message, meta}` sin romper la compatibilidad con `detail` string; añadir helper `finance_error(status_code, code, message, meta=None)`.
- [x] T017 [P] Crear `backend/app/services/category_seed.py` con la lista de la seed (11 gastos + 6 ingresos de T004) y una función `seed_family_categories(db, family_id)` idempotente por `seed_key`.
- [x] T018 [P] Crear `backend/app/schemas/category.py` con `CategoryRead` (`id`, `tipo`, `nombre`, `icono`, `color_rol`, `orden`, `seed_key`, `archived_at`, `product_count`) y `CategoryListResponse`.
- [x] T019 Implementar `category_service.list_categories(db, family_id, tipo=None, include_archived=False)` en `backend/app/services/category_service.py`, con conteo de productos activos y orden por `orden`/`nombre`.
- [x] T020 Crear `backend/app/api/v1/categories.py` con `GET /categories` (usa `require_active_membership`) y registrarlo en `backend/app/main.py` con `prefix="/api/v1"`, `tags=["finance"]`.
- [x] T021 Crear `backend/alembic/versions/008_finance_catalog_movements.py`: enums, tablas en orden `categories`, `products`, `movements`, `monthly_closes`, `notifications`, `push_tokens`, índices/constraints, y seed idempotente (`INSERT ... ON CONFLICT DO NOTHING` sobre `(family_id, seed_key)`) para todas las familias activas; `downgrade` elimina tablas en orden inverso.
- [x] T022 Sembrar categorías en `backend/app/services/family_service.create_family` dentro de la misma transacción que crea familia y membresía admin (usa `seed_family_categories` de T017).
- [x] T023 [P] Crear `backend/tests/test_period.py`: `period_of`/`current_period`/`grace_end`/`is_editable`/`can_close` en límites (día 7 editable, día 8 no, mes anterior sin cierre, mes cerrado).
- [x] T024 [P] Crear `backend/tests/test_categories.py` (parte seed/listado): familia nueva recibe 11+6 categorías; la migración no duplica (`seed_key`); `GET /categories` filtra por `tipo` y excluye archivadas; aislamiento por familia.

**Checkpoint**: base lista — las historias pueden comenzar.

---

## Phase 3: User Story 1 - Registrar un gasto o un ingreso en segundos (Priority: P1) 🎯 MVP

**Goal**: alta rápida con pestañas Gastos/Ingresos, rejilla de categorías, calculadora encadenable,
fecha `Hoy` con calendario, producto opcional y aviso de duplicado.

**Independent Test**: abrir Movimientos → **+** → Gastos → categoría → `2500 + 1300 + 800` → `✓`;
el movimiento aparece en el historial y los totales del día cambian.

### Tests for User Story 1

- [x] T025 [P] [US1] `backend/tests/test_movements.py`: alta válida, monto `0`/negativo, más de 2 decimales, fecha futura, producto en ingreso, producto de otra categoría, idempotencia por `client_id` (segundo POST devuelve `200`) y `409 duplicate_movement`.
- [x] T026 [P] [US1] `frontend-web/__tests__/amount-keypad.test.tsx` + `frontend-web/__tests__/money.test.ts`: encadenado `+`/`-`, estado `=`/`✓`, resultado ≤ 0 bloqueado, formato de 2 decimales con moneda de familia.
- [x] T027 [P] [US1] `frontend-mobile/__tests__/amount-keypad.test.tsx` + `frontend-mobile/__tests__/money.test.ts`: misma lógica de calculadora y formato.

### Backend for User Story 1

- [x] T028 [P] [US1] Crear `backend/app/schemas/movement.py` con `MovementCreate`: `tipo` Enum `expense|income`, `monto` `condecimal(max_digits=12, decimal_places=2, gt=0)`, `category_id` UUID, `product_id` UUID|None, `fecha` date, `nota` String(280)|None, `client_id` UUID|None, `allow_duplicate` bool = False; validador de `fecha <= hoy` (en `APP_TIMEZONE`) y de producto solo en gastos.
- [x] T029 [US1] Implementar `movement_service.create_movement` en `backend/app/services/movement_service.py`: verifica `is_editable` (`409 period_closed`), categoría activa y del mismo `tipo` (`409 category_not_available`), producto perteneciente a la categoría y solo gastos, autor desde el JWT, idempotencia por `client_id` y detección de duplicado (familia+fecha+monto+categoría activa) → `409 duplicate_movement` salvo `allow_duplicate`.
- [x] T030 [US1] Añadir `POST /movements` a `backend/app/api/v1/movements.py` y registrar el router en `backend/app/main.py`; respuesta `201` (o `200` si `client_id` repetido).
- [x] T031 [US1] Añadir `MovementRead` (con `category`, `product`, `author`, `created_at`, `updated_at`, `deleted_at`) a `backend/app/schemas/movement.py` y usarlo en las respuestas.

### Web for User Story 1

- [x] T032 [P] [US1] Añadir tipos finance (`Movement`, `MovementType`, `Category`, `Product`) a `frontend-web/lib/types.ts`.
- [x] T033 [P] [US1] Añadir a `frontend-web/lib/api.ts` los métodos `listCategories`, `createMovement` y `getMovement` usando el manejo de errores existente (`ApiError`).
- [x] T034 [P] [US1] Crear `frontend-web/lib/finance/money.ts` (parseo/validación de 2 decimales y formateo con `Intl.NumberFormat` + locale + moneda de familia).
- [x] T035 [P] [US1] Crear `frontend-web/lib/finance/categories.ts` que mapea las claves del catálogo (`shared/finance/category-catalog.json`) a iconos `lucide-react` y a roles de color de `tokens.json`.
- [x] T036 [P] [US1] Crear `frontend-web/components/finance/CategoryGrid.tsx`: rejilla de categorías con icono y nombre, estado seleccionado expuesto (`aria-selected`/`aria-pressed`, no solo color), touch ≥ 44, navegable por teclado.
- [x] T037 [P] [US1] Crear `frontend-web/components/finance/AmountKeypad.tsx`: dígitos, `+`, `-`, botón que muestra `=` con operación pendiente y `✓` sin ella, encadenable, operable por teclado, `role`/live region para el monto.
- [x] T038 [US1] Crear `frontend-web/components/finance/MovementForm.tsx`: pestañas **Gastos**/**Ingresos** (estado de pestaña expuesto), `CategoryGrid`, `AmountKeypad`, botón de fecha `Hoy` con calendario (bloquea futuro), `ProductField` opcional solo en gastos, nota, acción primaria Guardar, confirmación local junto al control, aviso no bloqueante de duplicado y los 8 estados de la matriz.
- [x] T039 [US1] Crear `frontend-web/app/(app)/movements/new/page.tsx` que usa `useAuthGuard`, `MovementForm` y navega al historial tras guardar.
- [x] T040 [P] [US1] `frontend-web/__tests__/finance-flow.test.tsx`: flujo de alta con RTL + `jest-axe` sin violaciones (pestañas, rejilla, teclado, guardado).

### Mobile for User Story 1

- [x] T041 [P] [US1] Añadir tipos finance a `frontend-mobile/lib/types.ts`.
- [x] T042 [P] [US1] Añadir a `frontend-mobile/lib/api.ts` los métodos `listCategories`, `createMovement` y `getMovement`.
- [x] T043 [P] [US1] Crear `frontend-mobile/lib/finance/money.ts` (mismo contrato que web).
- [x] T044 [P] [US1] Crear `frontend-mobile/lib/finance/categories.ts` (iconos `lucide-react-native` y roles de color).
- [x] T045 [P] [US1] Crear `frontend-mobile/components/finance/CategoryGrid.tsx` (equivalente con accesibilidad y touch ≥ 44).
- [x] T046 [P] [US1] Crear `frontend-mobile/components/finance/AmountKeypad.tsx` (teclado propio, no `TextInput` numérico, para controlar `+`/`-`/`=`/`✓`).
- [x] T047 [US1] Crear `frontend-mobile/components/finance/MovementForm.tsx` con la misma estructura y estados que web.
- [x] T048 [US1] Crear `frontend-mobile/app/(app)/movements/new.tsx` con `useAuthGuard` móvil y navegación tras guardar.
- [x] T049 [P] [US1] `frontend-mobile/__tests__/finance-flow.test.tsx`: alta, tabulación, teclado y confirmación.

**Checkpoint**: US1 funcional y probable de forma independiente (MVP).

---

## Phase 4: User Story 2 - Consultar el historial del mes con totales (Priority: P2)

**Goal**: mes completo agrupado por día con subtotales, totales ingresos/gastos/balance, filtros por
categoría/producto/autor, búsqueda por texto y visibilidad por rol.

**Independent Test**: con movimientos registrados, ver totales del mes, agrupado por día, filtro por
categoría y búsqueda; miembro ve lo propio + consolidado aparte, admin ve toda la familia.

### Tests for User Story 2

- [x] T050 [P] [US2] `backend/tests/test_movement_visibility.py`: miembro solo ve los propios + `family_totals`; admin ve todos y filtra por `author_user_id`; `scope` correcto; totales = suma de movimientos (SC-007).
- [x] T051 [P] [US2] `frontend-web/__tests__/movement-list.test.tsx`: agrupado por día con subtotal, filtros, búsqueda, estado vacío y `jest-axe`.

### Backend for User Story 2

- [x] T052 [P] [US2] Añadir a `backend/app/schemas/movement.py` los esquemas de listado/summary (`MovementListResponse` con `days[]`, `totals`, `family_totals`, `scope`, `editable`, paginación; `MovementSummaryResponse` con `by_category` y `last_movement`).
- [x] T053 [US2] Implementar `movement_service.list_movements` en `backend/app/services/movement_service.py`: filtro por `period`, `category_id`, `product_id`, `author_user_id` (solo admin), `q` (nota/producto), paginación; agrupa por día con subtotales; calcula `totals`/`family_totals` con `SUM` SQL sobre `NUMERIC` excluyendo `deleted_at`.
- [x] T054 [US2] Implementar en `backend/app/services/movement_service.py` `movement_service.get_movement` (detalle con permiso de autor o admin → `403 forbidden_movement`) y `movement_service.summary` (`by_category`, `last_movement`, `scope` por rol).
- [x] T055 [US2] Añadir `GET /movements`, `GET /movements/summary` y `GET /movements/{movement_id}` a `backend/app/api/v1/movements.py`.

### Web for User Story 2

- [x] T056 [US2] Añadir la entrada **Movimientos** a `frontend-web/components/navigation/nav-items.ts` (href `/movements`, `labelKey: "finance.nav.movements"`, icono Lucide `Wallet`, `match` por `startsWith`).
- [x] T057 [P] [US2] Añadir a `frontend-web/lib/api.ts` `listMovements` y `getMovementSummary` (depende de T033).
- [x] T058 [P] [US2] Crear `frontend-web/components/finance/MonthTotals.tsx`: totales ingresos/gastos/balance con live region (`role="status"`) y desglose consolidado de familia aparte para miembros.
- [x] T059 [P] [US2] Crear `frontend-web/components/finance/MovementList.tsx`: agrupado por día con subtotal, filas con categoría/icono, producto, nota, autor y marca de pendiente.
- [x] T060 [US2] Crear `frontend-web/app/(app)/movements/page.tsx`: `MonthTotals`, `MovementList`, filtro por categoría y producto, búsqueda, selector de autor (admin), estados vacío/carga/error con reintento y paginación.

### Mobile for User Story 2

- [x] T061 [US2] Añadir la pestaña **Movimientos** a `frontend-mobile/components/navigation/BottomTabs.tsx` (y `frontend-mobile/lib/navigation.ts`) y crear `frontend-mobile/app/(app)/(tabs)/movements.tsx` con el historial equivalente.
- [x] T062 [P] [US2] Añadir a `frontend-mobile/lib/api.ts` `listMovements` y `getMovementSummary` (depende de T042).
- [x] T063 [P] [US2] Crear `frontend-mobile/components/finance/MonthTotals.tsx` y `frontend-mobile/components/finance/MovementList.tsx` (equivalentes móviles).
- [x] T064 [P] [US2] `frontend-mobile/__tests__/movement-list.test.tsx`: agrupado, filtros y estados.

**Checkpoint**: US1 + US2 funcionales de forma independiente.

---

## Phase 5: User Story 3 - Corregir, eliminar y cerrar el mes (Priority: P3)

**Goal**: editar/eliminar (con papelera y deshacer), ventana de gracia de 7 días, cierre de mes del
admin y solo lectura fuera de la ventana.

**Independent Test**: editar y eliminar del mes corriente; deshacer un borrado; comprobar solo
lectura fuera de la ventana; admin cierra el mes y desaparecen banner/push.

### Tests for User Story 3

- [x] T065 [P] [US3] `backend/tests/test_month_close.py`: ventana día 7 editable / día 8 no; edición y borrado rechazados fuera de ventana; `restore` permitido solo si editable; cierre manual idempotente; `can_close` solo admin y mes anterior; escritura directa a mes cerrado → `409 period_closed`.
- [x] T066 [P] [US3] `frontend-web/__tests__/movement-edit.test.tsx`: edición, borrado con deshacer, modo solo lectura y confirmación que nombra el mes.

### Backend for User Story 3

- [x] T067 [P] [US3] Crear `backend/app/schemas/month.py` con `MonthStatusRead` (`period`, `editable`, `closed`, `grace_ends_on`, `can_close`) y `MonthListResponse`.
- [x] T068 [US3] Implementar `month_service` en `backend/app/services/month_service.py`: listar estados por rango, `close_month` (admin, mes anterior, dentro de gracia, idempotente) y `ensure_editable` reutilizable.
- [x] T069 [US3] Implementar `movement_service.update_movement`, `delete_movement` y `restore_movement` en `backend/app/services/movement_service.py`: permisos (autor o admin), validación de período origen y destino, revalidación de categoría/producto, papelera con `restored` solo si el período sigue editable.
- [x] T070 [US3] Añadir `PATCH /movements/{movement_id}`, `DELETE /movements/{movement_id}`, `POST /movements/{movement_id}/restore`, `GET /months` y `POST /months/{period}/close` a `backend/app/api/v1/movements.py` (o nuevo `backend/app/api/v1/months.py` registrado en `main.py`).

### Web for User Story 3

- [x] T071 [US3] Crear `frontend-web/app/(app)/movements/[id]/page.tsx`: edición con las mismas reglas del alta, eliminación con aviso de deshacer, solo lectura con aviso claro si el período no es editable y edición de movimientos ajenos solo para admin.
- [x] T072 [P] [US3] Crear `frontend-web/components/finance/MonthCloseBanner.tsx`: visible solo para admin durante la gracia; acción **Cierre de mes** con confirmación que nombra el mes/familia; desaparece tras cerrar.
- [x] T073 [P] [US3] Añadir a `frontend-web/lib/api.ts` `updateMovement`, `deleteMovement`, `restoreMovement`, `listMonths` y `closeMonth`.

### Mobile for User Story 3

- [x] T074 [US3] Crear `frontend-mobile/app/(app)/movements/[id].tsx` (edición, borrado con deshacer, solo lectura).
- [x] T075 [P] [US3] Crear `frontend-mobile/components/finance/MonthCloseBanner.tsx` y añadir los métodos de mes a `frontend-mobile/lib/api.ts`.
- [x] T076 [P] [US3] `frontend-mobile/__tests__/movement-edit.test.tsx`.

**Checkpoint**: US1–US3 funcionales de forma independiente.

---

## Phase 6: User Story 4 - Gestionar categorías y productos (Priority: P4)

**Goal**: admin crea/renombra/archiva categorías; cualquier integrante crea productos al vuelo con
anti-duplicados; el catálogo es familiar y compartido.

**Independent Test**: admin crea, renombra y archiva una categoría; la semilla existe en familia nueva;
un integrante crea un producto con sugerencia anti-duplicados y filtra por él.

### Tests for User Story 4

- [x] T077 [P] [US4] `backend/tests/test_products.py`: normalización `NFKD` sin acentos, unicidad por categoría, `200` vs `201`, rechazo en categoría de ingreso (`422 category_not_expense`) y `409 category_archived`.
- [x] T078 [P] [US4] Ampliar `backend/tests/test_categories.py`: crear/renombrar/archivar; solo admin (`403 admin_only`); duplicado normalizado (`409 category_duplicate`); icono/color fuera del catálogo (`422`); archivar no altera movimientos históricos.
- [x] T079 [P] [US4] `frontend-web/__tests__/category-manager.test.tsx`: crear/renombrar/archivar, aviso de solo admin y `jest-axe`.

### Backend for User Story 4

- [x] T080 [P] [US4] Añadir a `backend/app/schemas/category.py` `CategoryCreate`, `CategoryUpdate` y `ProductCreate`/`ProductRead`, con validación de `icono`/`color_rol` contra `shared/finance/category-catalog.json`.
- [x] T081 [US4] Implementar en `backend/app/services/category_service.py` `create_category`, `update_category` y `archive_category` (solo admin, normalización de nombre, unicidad, `seed_key` nulo para creadas por el usuario, archivo idempotente).
- [x] T082 [US4] Implementar en `backend/app/services/category_service.py` `list_products` y `create_product` (normalización `unicodedata.normalize("NFKD")` + sin diacríticos + espacios colapsados + minúsculas; devuelve existente `200` o crea `201`; rechaza categorías de ingreso).
- [x] T083 [US4] Añadir `POST /categories`, `PATCH /categories/{category_id}`, `POST /categories/{category_id}/archive`, `GET /categories/{category_id}/products` y `POST /categories/{category_id}/products` a `backend/app/api/v1/categories.py`.

### Web for User Story 4

- [x] T084 [US4] Crear `frontend-web/components/finance/CategoryManager.tsx` (lista, crear, renombrar, archivar con confirmación que nombra la categoría, selector de icono/color del catálogo cerrado) y `frontend-web/app/(app)/movements/categories/page.tsx` con estado sin permiso explicado para miembros.
- [x] T085 [P] [US4] Crear `frontend-web/components/finance/ProductField.tsx` con sugerencias anti-duplicados y alta al vuelo; integrarlo en `MovementForm`.
- [x] T086 [P] [US4] Añadir a `frontend-web/lib/api.ts` los métodos de categorías y productos.

### Mobile for User Story 4

- [x] T087 [US4] Crear `frontend-mobile/app/(app)/movements/categories.tsx` + `frontend-mobile/components/finance/CategoryManager.tsx` (solo admin).
- [x] T088 [P] [US4] Crear `frontend-mobile/components/finance/ProductField.tsx` e integrarlo en `MovementForm`; añadir métodos de categorías/productos a `frontend-mobile/lib/api.ts`.
- [x] T089 [P] [US4] `frontend-mobile/__tests__/category-manager.test.tsx`.

**Checkpoint**: catálogo completo y de gestión independiente.

---

## Phase 7: User Story 5 - Ver el resumen financiero en Home (Priority: P5)

**Goal**: Home muestra balance, desglose por categoría y último movimiento según rol, con acceso a
Movimientos; se retira "Finanzas en camino" y el copy de entrada deja de anunciar finanzas futuras.

**Independent Test**: abrir Home con movimientos y ver balance, desglose y último movimiento; admin ve
desglose familiar, miembro el propio + consolidado; entrada Movimientos presente en web y móvil.

### Tests for User Story 5

- [x] T090 [P] [US5] `frontend-web/__tests__/home-summary.test.tsx`: desglose por rol, último movimiento, estado vacío y `jest-axe`.
- [x] T091 [P] [US5] Actualizar `frontend-web/e2e/specs/brand.spec.ts` (y `locale.spec.ts` si aplica) para verificar que la bienvenida/login ya no anuncian las finanzas como futuras.

### Implementation for User Story 5

- [x] T092 [US5] Reemplazar la tarjeta "Finanzas en camino" en `frontend-web/app/(app)/page.tsx` por el resumen (`getMovementSummary`): balance, `by_category` y `last_movement`, con `scope` por rol y los 8 estados.
- [x] T093 [US5] Reemplazar la tarjeta equivalente en `frontend-mobile/app/(app)/(tabs)/index.tsx` por el resumen, con paridad de contenido y estados.
- [x] T094 [US5] Actualizar el copy de bienvenida y login en `shared/i18n/es.json` y `shared/i18n/en.json` (`app.description`, `auth.*`) para dejar de anunciar finanzas como futuras, y regenerar con `node scripts/generate-shared.mjs`.
- [x] T095 [P] [US5] `frontend-mobile/__tests__/home-summary.test.tsx` (desglose por rol y estado vacío).

**Checkpoint**: Home cierra la promesa y respeta roles.

---

## Phase 8: User Story 6 - Registrar sin conexión y sincronizar (Priority: P6)

**Goal**: cola local de altas nuevas, sincronización automática al recuperar red y reasignación de
huérfanos desde notificación.

**Independent Test**: sin red, registrar movimientos; recuperar red y comprobar sincronización; con
categoría archivada, aparece la notificación que lleva a reasignar.

### Tests for User Story 6

- [x] T096 [P] [US6] `backend/tests/test_offline_sync.py`: reintento con mismo `client_id` no duplica (`200`); `409 category_not_available` con `meta.client_id`; `409 period_closed`.
- [x] T097 [P] [US6] `frontend-web/__tests__/offline-queue.test.ts` y `frontend-mobile/__tests__/offline-queue.test.ts`: encolado, reintento con backoff, idempotencia y estados `pending`/`orphan`.

### Implementation for User Story 6

- [x] T098 [US6] Crear `frontend-web/lib/finance/offline-queue.ts`: cola en `localStorage` (`kitho.finance.queue.v1`), `client_id` UUID, estados `pending`/`syncing`/`orphan`, backoff y sincronización con el evento `online` según `contracts/offline-sync.md`; aislada por `user_id`.
- [x] T099 [US6] Integrar la cola en `MovementForm` (guardar offline) y en `MovementList`/`MonthTotals` (marca de pendiente) de web; crear notificación local de huérfano y bloqueo de edición/borrado sin red.
- [x] T100 [US6] Crear `frontend-mobile/lib/finance/offline-queue.ts` con `@react-native-async-storage/async-storage` y `expo-network` (mismo contrato).
- [x] T101 [US6] Integrar la cola en `frontend-mobile/components/finance/MovementForm.tsx`, `frontend-mobile/app/(app)/(tabs)/movements.tsx` y `frontend-mobile/app/(app)/movements/[id].tsx` (pendiente, huérfano, bloqueo sin red).

**Checkpoint**: registro offline con paridad web/móvil.

---

## Phase 9: User Story 7 - Recibir avisos de cierre y de pendientes (Priority: P7)

**Goal**: bandeja de notificaciones con badge (avisos de cierre + pendientes), banner y push solo a
admins durante la gracia, y scheduler de recordatorios idempotente.

**Independent Test**: durante los primeros 7 días, admin ve banner y recibe push; miembro no; la
bandeja muestra avisos con contador; tras Cierre de mes desaparecen.

### Tests for User Story 7

- [x] T102 [P] [US7] `backend/tests/test_notifications.py`: bandeja, marcar leída/read-all, badge; registro/borrado de push token; creación idempotente de `month_close` (unique por familia/usuario/tipo/period); solo admins reciben avisos.
- [x] T103 [P] [US7] `frontend-web/__tests__/notifications.test.tsx` y `frontend-mobile/__tests__/notifications.test.tsx`: bandeja, badge y apertura de huérfano hacia la edición.

### Backend for User Story 7

- [x] T104 [P] [US7] Crear `backend/app/schemas/notification.py` (`NotificationRead`, `NotificationListResponse` con `unread_count`, `PushTokenCreate`, `PushTokenRead`).
- [x] T105 [US7] Implementar `notification_service` en `backend/app/services/notification_service.py`: listar, marcar leída/read-all, registrar/eliminar push token (reasignar token existente al usuario actual) y `create_month_close_notifications` idempotente solo para admins.
- [x] T106 [US7] Crear `backend/app/api/v1/notifications.py` con `GET /notifications`, `POST /notifications/{id}/read`, `POST /notifications/read-all`, `POST /notifications/push-tokens` y `DELETE /notifications/push-tokens/{token}`; registrar en `main.py`.
- [x] T107 [US7] Crear `backend/app/jobs/__init__.py` y `backend/app/jobs/scheduler.py` con APScheduler: job diario a las 09:00 de `APP_TIMEZONE` que crea avisos de cierre el día 1 y el día 7 solo para admins (idempotente) y envía push con `EXPO_PUSH_URL` marcando `pushed_at`.

### Web and Mobile for User Story 7

- [x] T108 [US7] Crear `frontend-web/app/(app)/notifications/page.tsx`: bandeja que mezcla avisos del servidor y pendientes/huérfanos locales, badge de no leídas y enlace del huérfano a la edición; añadir el badge a la navegación.
- [x] T109 [US7] Crear `frontend-mobile/app/(app)/notifications.tsx` y `frontend-mobile/lib/finance/push.ts` (`expo-notifications`/`expo-device`: permiso, registro de token, apertura de la pantalla correspondiente).
- [x] T110 [P] [US7] Añadir a `frontend-web/lib/api.ts` y `frontend-mobile/lib/api.ts` los métodos de notificaciones y push tokens.

**Checkpoint**: todas las historias funcionales de forma independiente.

---

## Phase 10: Polish & Cross-Cutting Concerns

**Purpose**: métricas, accesibilidad, i18n, deriva de tokens y validación end-to-end.

- [x] T111 [P] Instrumentar las métricas de FR-051 sin PII (entrada/éxito/abandono del alta y sincronización offline): crear `frontend-web/lib/analytics.ts` y `frontend-mobile/lib/analytics.ts` con un emisor delgado y añadir los eventos finance a `specs/003-ux-audit/metrics.md`.
- [x] T112 [P] Verificar paridad i18n es/en sin claves sin traducir: ejecutar `node scripts/generate-shared.mjs` y `node scripts/check-shared.mjs`.
- [X] T113 [P] Barrido de accesibilidad: `jest-axe` en todas las pantallas nuevas de web y revisión de foco/teclado en el flujo principal; comprobar 375/768/1024/1440 px y texto grande.
- [x] T114 Ejecutar `node scripts/check-ui.mjs` y corregir cualquier valor visual fuera de tokens o icono/color no permitido.
- [x] T115 Ejecutar las suites completas en `backend/` (`docker compose exec backend pytest`), `frontend-web/` y `frontend-mobile/` (`pnpm run lint && pnpm run typecheck && pnpm test`); resolver fallos.
- [X] T116 Validar los escenarios de `specs/004-registro-gastos-ingresos/quickstart.md` end-to-end (semilla, alta, historial, gracia/cierre, catálogo, Home, offline, notificaciones).
- [x] T117 Actualizar `specs/003-ux-audit/decision-day-one.md` y `specs/003-ux-audit/audit.md` con el cambio de copy (finanzas ya no "en camino") y cerrar el hallazgo correspondiente.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: sin dependencias.
- **Foundational (Phase 2)**: depende de Setup y **bloquea todas las historias**.
- **Historias (Phase 3–9)**: dependen de Foundational; en paralelo si hay capacidad.
- **Polish (Phase 10)**: depende de las historias que se quieran entregar.
- **Convergencia (Phases 11–12)**: correctivas posteriores a la implementación; cada una depende de las
  historias que corrige.
- **Enmienda 2026-12-17 (Phase 13)**: depende de US1 (alta) y US3 (edición) ya implementadas, porque
  sustituye `MovementForm` y el teclado de ambas apps; T157 depende de T140/T155/T156; T158 depende de
  T154/T155/T156; T159 depende de toda la fase.

### User Story Dependencies

- **US1 (P1)**: tras Foundational. No depende de otras historias. **MVP.**
- **US2 (P2)**: tras Foundational. Usa lecturas de US1 pero es probable de forma independiente.
- **US3 (P3)**: tras Foundational. Reutiliza `movement_service` de US1.
- **US4 (P4)**: tras Foundational. Independiente; el listado de categorías quedó en Foundational.
- **US5 (P5)**: tras Foundational y el endpoint `summary` de US2.
- **US6 (P6)**: tras US1 (alta) y US4 (productos); la cola es ortogonal al resto.
- **US7 (P7)**: tras US3 (cierre) y US6 (pendientes locales).
- **Enmienda 2026-12-17 (Phase 13)**: tras US1 y US3; es un delta de interfaz sobre el mismo
  `MovementForm` y no toca backend ni contrato. No altera la independencia de las historias previas.

### Within Each User Story

- Tests antes de la implementación (deben fallar primero).
- Schemas → services → endpoints → pantallas → integración.
- Cerrar una historia antes de pasar a la siguiente prioridad (o paralelizar por persona).

### Parallel Opportunities

- Setup: T002, T003, T004, T005, T006 en paralelo.
- Foundational: T009–T012, T017, T018, T023, T024 en paralelo.
- Tras Foundational: una persona por historia (US1→US7) si hay capacidad.
- Dentro de cada historia: los bloques `[P]` de web y móvil (tipos, api, money, categories, componentes) corren juntos, y web/móvil pueden hacerse en paralelo al compartir contrato.
- Enmienda 2026-12-17: T134, T135, T136, T138, T139, T140 corren en paralelo; T137 espera a T136. Los tests T141–T146 son paralelos entre sí. Los pasos de web (T147–T149) y los de móvil (T151–T153) se hacen en paralelo entre plataformas; T150 espera a T147–T149 y T154 a T151–T153. `sounds.ts` (T155) y los assets (T156) avanzan en paralelo; el cableado (T157, T158) espera a ambos.

---

## Parallel Example: User Story 1

```bash
# Backend (schemas + servicio)
Task: "Crear backend/app/schemas/movement.py (MovementCreate/MovementRead)"
Task: "Implementar movement_service.create_movement en backend/app/services/movement_service.py"

# Web (paralelo, archivos distintos)
Task: "frontend-web/lib/finance/money.ts"
Task: "frontend-web/lib/finance/categories.ts"
Task: "frontend-web/components/finance/CategoryGrid.tsx"
Task: "frontend-web/components/finance/AmountKeypad.tsx"

# Móvil (paralelo con web)
Task: "frontend-mobile/components/finance/CategoryGrid.tsx"
Task: "frontend-mobile/components/finance/AmountKeypad.tsx"
```

---

## Implementation Strategy

### MVP First (User Story 1)

1. Completar Phase 1: Setup.
2. Completar Phase 2: Foundational (**bloqueante**).
3. Completar Phase 3: US1.
4. **PARAR y VALIDAR** US1 con `quickstart.md` §2–§3 y `jest-axe`.
5. Demo/despliegue si está listo.

### Incremental Delivery

1. Setup + Foundational → base lista.
2. US1 → probar → demo (MVP).
3. US2 → probar → demo (historial y totales).
4. US3 → probar → demo (corrección y cierre).
5. US4 → probar → demo (catálogo).
6. US5 → probar → demo (Home real).
7. US6 → probar → demo (offline).
8. US7 → probar → demo (avisos).
9. Polish → accesibilidad, i18n, métricas y quickstart.

### Enmienda 2026-12-17 (Phase 13)

1. Dependencia, mock, i18n y primitivas `ui` (T134–T140) → `generate-shared` en verde.
2. Escribir los tests del wizard, sonidos y edición (T141–T146) y comprobar que fallan.
3. Web: pasos 1–3 y orquestador (T147–T150); móvil: pasos 1–3 y orquestador (T151–T154) en paralelo.
4. Sonidos (T155–T156) y cableado del `+` y del guardado (T157–T158).
5. Guards, suites completas y `quickstart.md` §2/§5/§10 (T159).

### Parallel Example: Enmienda 2026-12-17

```bash
# Primitivas e i18n (archivos distintos)
Task: "frontend-web/components/ui/TextField.tsx (multilínea)"
Task: "frontend-mobile/components/ui/Field.tsx (multilínea)"
Task: "frontend-mobile/components/ui/IconButton.tsx (tone filled)"
Task: "shared/i18n/{es,en}.json (claves del wizard)"

# Pasos del wizard, web y móvil en paralelo
Task: "frontend-web/components/finance/MovementStepCategory.tsx + MovementStepDetails.tsx + MovementStepAmount.tsx"
Task: "frontend-mobile/components/finance/MovementStepCategory.tsx + MovementStepDetails.tsx + MovementStepAmount.tsx"

# Sonido
Task: "frontend-mobile/lib/finance/sounds.ts"
Task: "frontend-mobile/assets/sounds/{add,confirm}.wav"
```

### Parallel Team Strategy

1. El equipo completa Setup + Foundational.
2. Con la base lista: una persona por historia (US1…US7) y web/móvil en paralelo compartiendo contrato.
3. Integrar y validar por historia antes de avanzar.

---

## Notes

- `[P]` = archivos distintos, sin dependencias pendientes.
- Cada historia es completable y probable de forma independiente.
- Verificar que los tests fallan antes de implementar.
- DoD de UI en cada pantalla: 8 estados, copy es/en, cero valores fuera de tokens, foco/teclado/live regions, `jest-axe` y 375/768/1024/1440 px.
- Sin jerga de modelo en la UI; permisos explicados, nunca ocultos sin explicación.
- Enmienda 2026-12-17: el wizard conserva una única acción primaria por paso, no añade botón de guardar aparte, la descripción plegada no descarta texto y el sonido es refuerzo (nunca la única señal de éxito); se documenta en `contracts/movement-wizard.md`.
- Enmienda 2026-12-18: la caché de familia/catálogo es por usuario, el paso 1 se pinta antes de la red cuando hay caché, las peticiones se deduplican y el catálogo se invalida tras mutaciones; se documenta en `contracts/movement-wizard.md` §10.
- Enmienda 2026-12-21 (rediseño de categorías): paso 1 con tarjetas de dos líneas centradas y botones **Nueva categoría**/**Ajustes** al final solo para admin; **Nueva categoría** abre una pantalla de alta sin listado; **Ajustes** abre filas con icono, título, cantidad de productos y acciones de icono renombrar/eliminar; **Eliminar** es borrado lógico sin **Archivar**; se documenta en `contracts/movement-wizard.md` §11–§12.
- Commit tras cada tarea o grupo lógico.

---

## Phase 11: Convergence

Tareas de remediación derivadas de la auditoría de convergencia contra `spec.md`, `plan.md` y la
constitución (v1.2.0). Se añaden al final; no reescriben ni renumeran tareas existentes.

- [X] T118 Hacer que el botón `✓` del teclado confirme y guarde el movimiento cuando no haya operación pendiente, en web y móvil, manteniendo `=` para resolver operaciones y actualizando las pruebas de flujo per US1/AC4, FR-005, FR-006 (contradicts).
- [X] T119 Cachear familia y catálogo (categorías y productos) en almacenamiento local y usar esa caché para renderizar y validar el alta cuando no haya red, de modo que registrar sin conexión no dependa de `getFamily()` ni `listCategories()` per FR-037, US6/AC1, contracts/offline-sync.md (partial).
- [X] T120 Añadir al historial móvil los filtros por producto y por integrante autor (solo administrador) y conectarlos a `productId`/`authorUserId` del listado per FR-017, FR-036, US2/AC6, US4/AC7 (partial).
- [X] T121 Implementar navegación por flechas, Home y End con tabindex móvil en `frontend-web/components/ui/Tabs.tsx` para que las pestañas Gastos e Ingresos sean alcanzables y operables por teclado per FR-052, SC-010, T113 (partial).
- [X] T122 Distinguir `period_closed` de `category_unavailable` en la cola offline de web y móvil, y mostrar `finance.offline.periodClosed` con la acción de ajustar fecha o categoría antes de reintentar per FR-041, US6/AC5, US7/AC3 (partial).
- [X] T123 Conservar `product_id` y los nombres de categoría/producto al encolar un movimiento offline en web y móvil, en lugar de enviar `product_id: null`, para no perder el producto elegido per FR-037, FR-040, contracts/offline-sync.md (partial).
- [X] T124 Mostrar en móvil los totales consolidados de la familia de ingresos, gastos y balance (no solo el balance) tanto en el historial como en Home per US2/AC5, US5/AC3 (partial).
- [X] T125 Añadir expiración temporizada al aviso de eliminación con deshacer en web y móvil para que desaparezca a los pocos segundos, manteniendo la acción accesible mientras esté visible per FR-025, US3/AC2 (partial).

## Phase 12: Convergence

Tareas de remediación derivadas de la auditoría de convergencia contra `spec.md`, `plan.md`, la
constitución (v1.3.0) y los contratos. Se añaden al final; no reescriben ni renumeran tareas
existentes.

- [X] T126 [US6] No descartar un movimiento offline cuando `POST /movements` responde `409 duplicate_movement`: conservarlo en la cola, mostrar el aviso no bloqueante de duplicado y permitir «guardar igual» con `allow_duplicate=true` o descartarlo explícitamente; nunca marcarlo como sincronizado sin persistir, en web y móvil, con pruebas de cola por FR-014, FR-037, FR-042, SC-005 y `contracts/offline-sync.md` (contradicts).
- [X] T127 [US7] Incluir los pendientes y huérfanos locales en el contador de no leídas de la bandeja y en el badge de navegación (web y móvil), además de los avisos del servidor, por FR-046 y `contracts/offline-sync.md` (partial).
- [X] T128 Alinear `contracts/openapi.yaml` con la API implementada (o implementar lo que falta): `limit`/`offset` en lugar de `page`/`page_size`, `scope` `self`/`family`, forma de `days` (`fecha`/`movements`/`totals`), forma de `summary`, `DELETE /movements` `204`, sin `pending_sync` y `orden` de categorías soportado o retirado del contrato; añadir una prueba de contrato por el plan (`Testing and Quality Gates`) y FR-015/FR-016/FR-017 (contradicts).
- [X] T129 Alinear `contracts/offline-sync.md` con la cola real (o viceversa): clasificar los 4xx no reintentables como huérfanos en vez de reintentar en bucle, definir el tope de cola y la base de backoff, y reconciliar el flujo de huérfano (ruta de edición, vuelta a `pending` tras reasignar y alta sin catálogo en caché) por FR-037, FR-040, FR-041, FR-042 y SC-006 (partial).
- [X] T130 Añadir las pruebas e2e web de Movimientos que exige el plan (alta, historial, cierre y offline simulado con `page.route`), con datos de familia/admin/miembro en los fixtures, por FR-001/FR-015/FR-022/FR-037 y el plan `Testing and Quality Gates` (missing).
- [X] T131 Extender el barrido e2e de accesibilidad y responsive (`a11y-axe`, `a11y-keyboard`, `responsive`) a `/movements`, `/movements/new`, `/movements/categories` y `/notifications` a 375/768/1024/1440 px y texto grande, por FR-052, SC-010 y T113 (partial).
- [X] T132 Validar end-to-end y documentar los escenarios de `quickstart.md` de 004 (semilla, alta, historial, gracia/cierre, catálogo, Home, offline y notificaciones), por T116 y los criterios de salida del quickstart (partial).
- [X] T133 Hacer determinista `frontend-web/__tests__/movement-edit.test.tsx` (fecha del sistema) para que la suite completa de web quede en verde, por T115 y el plan `Testing and Quality Gates` (partial).

### Resultado de la ejecución (2026-12-16, Fase 12)

- Backend: `pytest -q` → **179 passed, 3 skipped** (el test de contrato se omite en el contenedor
  porque `specs/` no está montado; en un checkout completo valida los endpoints documentados).
- Web: `typecheck` y `lint` en verde; suite completa **229 passed**, 33 suites.
- Móvil: `typecheck` y `lint` sin errores (22 warnings previos de `set-state-in-effect`); suite
  completa **228 passed**, 36 suites.
- E2E web con navegador instalado: `finance.spec.ts` **4 passed** (alta, historial, offline y
  ventana de cierre); `a11y-axe`/`a11y-keyboard` **17 passed**; barrido responsive de finance
  **20 passed** (320/375/768/1024/1440 px sin desborde).
- La semilla E2E ahora siembra categorías en las familias de prueba (`seed_family_categories`), de
  modo que los escenarios de quickstart parten del catálogo real.
- Guardas: `check-shared`, `check-contrast` (38 pares), `check-ui` (139 archivos) y
  `git diff --check` en verde.
- Cobertura de quickstart: alta, historial, cierre por ventana y offline verificados por e2e;
  semilla, catálogo, Home y notificaciones por las suites unitarias y el barrido de accesibilidad.
  La validación manual con dos cuentas Google sigue siendo recomendable antes de desplegar.

---

## Phase 13: Enmienda 2026-12-17 — Wizard de 3 pasos y feedback sonoro (FR-053, FR-054)

**Goal**: el alta y la edición usan un único wizard de 3 pasos (Categorías → Fecha/producto/descripción
→ Monto) en web y móvil, con guardado desde el teclado (`=` resuelve, `✓` guarda, sin botón aparte),
descripción multilínea plegada por defecto, botón `+` móvil circular relleno y dos sonidos breves
(`+` y guardado correcto). Sin cambios de backend, contrato ni migraciones.

**Independent Test**: en web y móvil, abrir el alta → tocar una categoría (avanza al paso 2) →
**Continuar** → escribir `2500 + 1300 + 800` → `=` → `✓`; el movimiento aparece en el historial, no
existe botón de guardar aparte y (en móvil) suenan `+` y la confirmación solo en primer plano y sin
modo silencio. Repetir en edición con la descripción plegada.

**Base**: sustituye el formulario de `MovementForm.tsx` creado en US1 (T038/T047) y la edición de US3
(T071/T074). No renumerar ni reescribir tareas anteriores (T001–T133 quedan como están).

### Setup e infraestructura de la enmienda

- [X] T134 [P] Añadir `expo-audio` (versión recomendada del SDK 58, `~58.0.12`) con `npx expo install expo-audio` a `frontend-mobile/package.json`.
- [X] T135 [P] Añadir a `frontend-mobile/jest.setup.js` el mock de `expo-audio`: `setAudioModeAsync` como `jest.fn(async () => {})`, `createAudioPlayer` devolviendo `{ seekTo: jest.fn(async () => {}), play: jest.fn(), release: jest.fn() }` y `AudioModule`/`useAudioPlayer` si aplica, para que las pruebas de sonido corran en Jest.
- [X] T136 [P] Añadir a `shared/i18n/es.json` y `shared/i18n/en.json` las claves `finance.new.steps.category` (Categorías / Categories), `finance.new.steps.details` (Fecha y detalles / Date and details), `finance.new.steps.amount` (Monto / Amount), `finance.new.progress` (Paso {current} de {total} / Step {current} of {total}), `finance.new.continue` (Continuar / Continue), `finance.new.description.expand` (Mostrar descripción / Show description), `finance.new.description.collapse` (Ocultar descripción / Hide description) y `finance.history.register` (Registrar movimiento / Record movement).
- [X] T137 Ejecutar `node scripts/generate-shared.mjs` para regenerar `frontend-web/lib/i18n/messages.generated.ts` y `frontend-mobile/lib/i18n/messages.generated.ts` (depende de T136).
- [X] T138 [P] Ampliar `frontend-web/components/ui/TextField.tsx` con soporte multilínea (renderiza `<textarea>` cuando `multiline`, prop `rows`, `maxLength`, label asociada, foco visible y estilos solo de tokens).
- [X] T139 [P] Ampliar `frontend-mobile/components/ui/Field.tsx` con soporte multilínea (`multiline`, `numberOfLines`, altura mínima y estilos de tokens).
- [X] T140 [P] Añadir el tono `filled` a `frontend-mobile/components/ui/IconButton.tsx` (fondo `colors.primary`, manteniendo el color del icono a cargo del llamador para poder usar `colors.onPrimary`, y `touchTarget.min` ≥ 44).

### Tests de la enmienda

- [X] T141 [P] [US1] Crear `frontend-web/__tests__/movement-wizard.test.tsx`: paso 1→2 al tocar categoría, cambio de pestaña no avanza, **Continuar** lleva al paso 3, **Atrás** conserva valores, `=` resuelve y `✓` guarda, no existe botón de guardar separado, progreso "Paso n de 3" y paso activo expuestos, y `jest-axe` sin violaciones (FR-002–FR-005, FR-053, FR-054, SC-001, SC-009, SC-010).
- [X] T142 [P] [US1] Crear `frontend-mobile/__tests__/movement-wizard.test.tsx` con los mismos escenarios en RNTL, más el anuncio del paso al cambiar y la descripción plegada (FR-004, FR-011, FR-042).
- [X] T143 [P] [US1] Crear `frontend-mobile/__tests__/sounds.test.ts`: `playAddSound`/`playConfirmSound` llaman `play()`; con `AppState.currentState !== "active"` no reproducen; se llama a `setAudioModeAsync` con `playsInSilentMode: false`, `shouldPlayInBackground: false` e `interruptionMode: "mixWithOthers"`; un fallo de `expo-audio` no propaga error (FR-054).
- [X] T144 [P] [US3] Actualizar `frontend-web/__tests__/movement-edit.test.tsx` al wizard de edición: arranca en el paso 1 con la categoría actual, descripción plegada con texto existente que se guarda sin desplegar, guardado con `✓` y solo lectura revisable sin guardar (FR-002, FR-011, FR-026).
- [X] T145 [P] [US3] Actualizar `frontend-mobile/__tests__/movement-edit.test.tsx` con los mismos escenarios de edición (FR-002, FR-011, FR-026).
- [X] T146 [P] [US1] Actualizar `frontend-web/e2e/specs/finance.spec.ts` (y `a11y-keyboard.spec.ts` si toca `/movements/new`) al flujo de tres pasos: categoría → **Continuar** → dígitos → `✓`; mantener los escenarios de historial, cierre y offline (FR-002–FR-005, SC-001).

### Web (US1: alta con wizard)

- [X] T147 [US1] Crear `frontend-web/components/finance/MovementStepCategory.tsx`: pestañas **Gastos**/**Ingresos** arriba de la cuadrícula (estado de pestaña expuesto), `CategoryGrid` con icono y nombre, tocar una categoría la selecciona y llama a `onSelected(categoryId)` para avanzar; cambiar de pestaña limpia la categoría y no avanza; conservar carga, error con reintento y vacío (FR-002, FR-003).
- [X] T148 [US1] Crear `frontend-web/components/finance/MovementStepDetails.tsx`: campos en orden Fecha → Producto (solo `tipo === "expense"`) → Descripción; la acción primaria es **Continuar** (`finance.new.continue`) y **Atrás** (`common.back`) es secundaria; la descripción usa el `TextField` multilínea **plegada por defecto** con un control de flecha que expone `aria-expanded`/`aria-controls` y conserva el texto al plegar; `Continuar` valida `fecha <= hoy` y la presencia de categoría, mostrando el error local sin avanzar (FR-004, FR-009, FR-010, FR-011).
- [X] T149 [US1] Crear `frontend-web/components/finance/MovementStepAmount.tsx`: `AmountKeypad` como única acción (`=` resuelve la operación pendiente y `✓` guarda), con el error de monto, el error de guardado y el banner no bloqueante de duplicado (`InlineBanner` con **Guardar igual**/**Revisar**) anclados al paso; sin botón de guardar separado (FR-005, FR-013, FR-014).
- [X] T150 [US1] Refactorizar `frontend-web/components/finance/MovementForm.tsx` como orquestador del wizard: estado local `step: 1 | 2 | 3`, `Stepper` con los tres títulos y `finance.new.progress`, foco al encabezado del paso al cambiar, conservar la API pública (`currency`, `initial`, `draft`, `readOnly`, `onSaved`, `onDone`, `onCancel`), arrancar en el paso 1 con la categoría de `initial` si existe, permitir recorrer los tres pasos con **Continuar/Atrás** cuando `readOnly` (controles deshabilitados, sin `✓`), y mantener intactos el alta offline, la idempotencia por `client_id` y las métricas de entrada/éxito/abandono; retirar el botón `finance.new.save` (FR-002, FR-004, FR-005, FR-053).

### Móvil (US1: alta con wizard y sonidos)

- [X] T151 [P] [US1] Crear `frontend-mobile/components/finance/MovementStepCategory.tsx` (equivalente móvil con `Tabs`, `CategoryGrid`, `accessibilityState.selected` y touch ≥ 44).
- [X] T152 [P] [US1] Crear `frontend-mobile/components/finance/MovementStepDetails.tsx`: mover `DatePickerDialog` aquí, orden Fecha → Producto (solo gastos) → Descripción, **Continuar**/**Atrás**, descripción `Field` multilínea plegada por defecto con `accessibilityState={{ expanded }}` y texto conservado, y anuncio del paso al cambiar (FR-004, FR-009, FR-010, FR-011, FR-042).
- [X] T153 [P] [US1] Crear `frontend-mobile/components/finance/MovementStepAmount.tsx` (teclado como única acción, `=`/`✓`, error local y `Dialog` de duplicado aquí, sin botón de guardar).
- [X] T154 [US1] Refactorizar `frontend-mobile/components/finance/MovementForm.tsx` como orquestador del wizard con `step`, `Stepper`, anuncio/foco por paso, arranque en el paso 1 con la categoría de `initial`, recorrido en modo `readOnly`, y la cola offline, el `client_id` y las métricas intactos; retirar el botón de guardar separado (FR-002, FR-004, FR-005, FR-053).
- [X] T155 [P] [US1] Crear `frontend-mobile/lib/finance/sounds.ts` con `playAddSound()` y `playConfirmSound()`: `createAudioPlayer` reutilizable con `seekTo(0)` + `play()`, `setAudioModeAsync({ playsInSilentMode: false, shouldPlayInBackground: false, interruptionMode: "mixWithOthers" })`, guarda `AppState.currentState === "active"`, no-op en web y `try/catch` que traga el error (nunca bloquea navegación ni guardado) (FR-054).
- [X] T156 [P] [US1] Añadir a `frontend-mobile/assets/sounds/` los dos efectos breves y distintos `add.wav` y `confirm.wav` (≤ 150 ms, mono, licencia libre o generados), referenciados por `sounds.ts` (FR-054).
- [X] T157 [US1] En `frontend-mobile/app/(app)/(tabs)/movements.tsx`, sustituir el `IconButton` del `+` por `IconButton tone="filled"` con `Plus` en `colors.onPrimary` y etiqueta `finance.history.register`, conservando su posición en el encabezado, y llamar a `playAddSound()` antes de navegar (FR-053, FR-054).
- [X] T158 [US1] Llamar a `playConfirmSound()` en `frontend-mobile/components/finance/MovementForm.tsx` solo tras un guardado correcto (create/update en línea o alta encolada), nunca en error de validación, error de red no encolado ni al abrir el `Dialog` de duplicado; debe sonar al confirmar **Guardar igual** y completarse (FR-054).

### Polish de la enmienda

- [X] T159 Ejecutar `node scripts/check-shared.mjs` y `node scripts/check-ui.mjs`, y en web y móvil `pnpm run lint && pnpm run typecheck && pnpm test` más el e2e de `/movements/new`; corregir regresiones del wizard y validar manualmente los escenarios 2, 5 y 10 de `specs/004-registro-gastos-ingresos/quickstart.md` (FR-053, FR-054, SC-001, SC-009, SC-010).

---

## Phase 14: Enmienda 2026-12-18 — Carga rápida del wizard (FR-055, SC-011)

**Goal**: abrir el alta de movimiento con el menor número de viajes de red y sin bloquear el paso 1:
contexto de familia y catálogo cacheado por usuario, revalidación en segundo plano con peticiones en
paralelo y deduplicadas, catálogo completo solicitado una sola vez para Gastos/Ingresos e invalidación
de categorías tras mutarlas. Sin cambios de backend, contrato ni tokens.

**Independent Test**: con el contexto cacheado de un usuario, abrir el wizard muestra el paso 1 de
inmediato; en la pestaña de red no se duplican `GET /family`/`GET /categories` entre historial y alta,
cambiar Gastos/Ingresos no repite la petición y tras crear/renombrar/archivar una categoría la
siguiente apertura refleja el cambio.

**Base**: complementa la Fase 13 y las tareas de offline T119; no renumera tareas anteriores
(T001–T159 quedan como están).

- [X] T160 [P] [US1] Crear `frontend-web/lib/finance/context.ts` y `frontend-mobile/lib/finance/context.ts`: `peekFamily`/`peekCategories` (memoria y caché local por `user.id`), `refreshFamily`/`refreshCategories` con deduplicación de peticiones en vuelo, versión para ignorar respuestas obsoletas, `invalidateCategories` y `resetFinanceContextForTests` (FR-055, SC-011).
- [X] T161 [P] [US4] Añadir `clearCategoriesCache(userId)` a `frontend-web/lib/finance/cache.ts` y `frontend-mobile/lib/finance/cache.ts` para borrar solo el catálogo del usuario sin tocar la familia (FR-055).
- [X] T162 [US1] Actualizar `frontend-web/components/finance/MovementForm.tsx`: inicializar categorías desde la caché (`peekCategories`) sin estado de carga bloqueante si existen, y revalidar con `refreshCategories` conservando la caché ante error sin `401`/`403` (FR-055, FR-003).
- [X] T163 [US1] Actualizar `frontend-web/app/(app)/movements/new/page.tsx`: hidratar la moneda desde la familia cacheada, lanzar `refreshCategories` y `refreshFamily` en paralelo y mantener los estados de carga/error con reintento existentes cuando no hay caché (FR-055, SC-011).
- [X] T164 [US1] En `frontend-web/app/(app)/movements/page.tsx`, usar `refreshFamily`/`refreshCategories` para calentar el contexto compartido y `router.prefetch("/movements/new")` al montar la pantalla autenticada (FR-055).
- [X] T165 [US1] Actualizar `frontend-mobile/components/finance/MovementForm.tsx`: hidratar categorías desde memoria/caché, llamar a `listCategories()` completo una sola vez sin `tipo`, filtrar las pestañas en cliente sin repetir la petición y conservar el reintento en el paso 1 (FR-055, FR-003, SC-011).
- [X] T166 [US1] Actualizar `frontend-mobile/app/(app)/movements/new.tsx`: hidratar la familia desde caché, lanzar el catálogo en paralelo y no usar la caché ante `401`/`403` (FR-055).
- [X] T167 [US1] En `frontend-mobile/app/(app)/(tabs)/movements.tsx`, usar `refreshFamily`/`refreshCategories` para calentar el mismo contexto compartido que el wizard (FR-055).
- [X] T168 [US4] En `frontend-web/components/finance/CategoryManager.tsx` y `frontend-mobile/components/finance/CategoryManager.tsx`, llamar a `invalidateCategories` tras crear, renombrar o archivar una categoría para que la siguiente apertura del wizard revalide (FR-055, US4).
- [X] T169 [P] [US1] Añadir pruebas de render inmediato con categorías cacheadas en `frontend-web/__tests__/finance-flow.test.tsx` y `frontend-mobile/__tests__/finance-flow.test.tsx`, reiniciar el contexto en `beforeEach` y actualizar la prueba móvil de pestañas para exigir una única llamada `listCategories()` sin `tipo` (FR-055, SC-011).
- [X] T170 [US1] Verificar la enmienda: `node scripts/check-shared.mjs`, `node scripts/check-ui.mjs`, `node scripts/check-contrast.mjs`, `git diff --check`, `pnpm run lint`, `pnpm run typecheck` y suites completas de web y móvil en verde (FR-055, SC-011).
- [X] T171 [US1] Medir la carga del wizard con línea base y resultado en web (Playwright trace/`performance.mark`) y móvil (Maestro + `performance.mark`) y registrar tiempos/peticiones en `quickstart.md`; bloqueado en este entorno por falta de `adb`/Maestro y de dependencias de Chromium (`libnspr4`) (FR-055, SC-011).

### Resultado de la ejecución (2026-12-18, Fase 14)

- Web: `lint`, `typecheck` y suite completa **244 passed**, 34 suites.
- Móvil: `typecheck` y suite completa **248 passed**, 39 suites; `lint` sin errores (warnings
  preexistentes de `set-state-in-effect`/orden de imports).
- Guardas: `check-shared`, `check-ui` (145 archivos), `check-contrast` (38 pares) y `git diff --check`
  en verde; build de producción de Next compilado durante la validación previa.
- T171 (medición) quedó bloqueada en ese momento: no había `adb` ni Maestro en el entorno y Chromium
  no arrancaba por falta de `libnspr4`. Se cerró el 2026-12-18 con la medición web y el export web
  móvil como proxy (ver «Cierre de T159 y T171»).

---

## Phase 15: Enmienda 2026-12-18 — Copy Atrás y cancelar con X (FR-056, FR-057)

**Goal**: en web y móvil, el botón de retroceso del wizard de movimientos dice **Atrás** / **Back**
(solo dentro del wizard) y el encabezado muestra una **X** en la parte superior derecha, visible en
los pasos 1, 2 y 3, que descarta el borrador de inmediato y vuelve al historial sin confirmación; la X
sustituye al botón **Cancelar** inferior del paso 1. Sin cambios de backend, API, datos ni tokens.

**Independent Test**: abrir el alta → comprobar la **X** con nombre accesible **Cancelar** en el
encabezado del paso 1 (sin botón Cancelar inferior) → elegir categoría → ver **Atrás** en el paso 2 →
**Continuar** → ver **Atrás** en el paso 3 → pulsar la **X** en cualquier paso y volver al historial de
inmediato sin diálogo ni guardado. Repetir en edición y en modo de solo lectura.

**Base**: complementa las Fases 13–14 y no renumera tareas anteriores (T001–T171 quedan como están).
Tareas de la enmienda: T172–T185.

### Tests de la enmienda

- [X] T172 [P] [US1] Actualizar `frontend-web/__tests__/movement-wizard.test.tsx`: exigir **Atrás** (y nunca «Volver») en el retroceso de los pasos 2 y 3; **X** con nombre accesible **Cancelar** visible en los pasos 1–3, deshabilitada mientras `saving`, que llama a `onCancel` de inmediato sin diálogo; ausencia del botón **Cancelar** inferior en el paso 1; `jest-axe` sin violaciones (FR-056, FR-057, SC-010).
- [X] T173 [P] [US1] Actualizar `frontend-mobile/__tests__/movement-wizard.test.tsx` con paridad RNTL: **Atrás** en los pasos 2 y 3, **X** con `accessibilityLabel` **Cancelar** y touch ≥ 44 visible en los tres pasos, deshabilitada mientras `saving`, `onPress` invoca `onCancel` sin confirmación y no existe el **Cancelar** inferior del paso 1 (FR-056, FR-057, SC-010).
- [X] T174 [P] [US3] Actualizar `frontend-web/__tests__/movement-edit.test.tsx` y `frontend-mobile/__tests__/movement-edit.test.tsx`: en edición la **X** cancela sin guardar desde los tres pasos, sigue disponible en solo lectura, se deshabilita durante el guardado y **Atrás** conserva los valores al retroceder (FR-056, FR-057).
- [X] T175 [P] [US1] Actualizar `frontend-web/__tests__/finance-flow.test.tsx` y `frontend-mobile/__tests__/finance-flow.test.tsx` para que los flujos del wizard localicen el retroceso por **Atrás** y cancelen con la **X** del encabezado, sin depender del antiguo botón **Cancelar** inferior (FR-056, FR-057, SC-001).
- [X] T176 [P] [US1] Actualizar `frontend-web/e2e/specs/finance.spec.ts` y `frontend-web/e2e/specs/a11y-keyboard.spec.ts`: recorrer `/movements/new` y la edición con el texto exacto **Atrás**, cancelar con la **X** desde un paso intermedio comprobando la vuelta al historial, y verificar que la **X** es alcanzable con Tab y expone el nombre accesible **Cancelar** (FR-056, FR-057, SC-001, SC-010).

### Copy y generación compartida

- [X] T177 [P] [US1] Añadir la clave `finance.new.back` en `shared/i18n/es.json` (`"Atrás"`) y `shared/i18n/en.json` (`"Back"`), sin modificar `common.back` («Volver» / «Back») del resto de la app (FR-056).
- [X] T178 [US1] Ejecutar `node scripts/generate-shared.mjs` para regenerar `frontend-web/lib/i18n/messages.generated.ts` y `frontend-mobile/lib/i18n/messages.generated.ts` (depende de T177).

### Web (US1: X de cancelar y copy Atrás)

- [X] T179 [P] [US1] En `frontend-web/components/finance/MovementForm.tsx`, envolver el `Stepper` y un botón icono `X` de `lucide-react` en una fila superior con la **X** alineada a la derecha, visible en los pasos 1–3, con `type="button"`, `aria-label={t("common.cancel")}`, icono `aria-hidden`, foco visible, tamaño ≥ 44 (`h-11 w-11`), `disabled={saving}` y `onClick={onCancel}`; dejar de pasar `onCancel` a `MovementStepCategory` y conservar el resto del orquestador intacto (FR-057).
- [X] T180 [P] [US1] En `frontend-web/components/finance/MovementStepCategory.tsx`, retirar la prop `onCancel` y el botón **Cancelar** inferior (tanto con `showContinue` como sin él), conservando solo **Continuar** como acción secundaria del paso 1 (FR-057).
- [X] T181 [P] [US1] Cambiar el texto del retroceso a `t("finance.new.back")` en `frontend-web/components/finance/MovementStepDetails.tsx` y `frontend-web/components/finance/MovementStepAmount.tsx`, sin alterar su comportamiento ni el orden de acciones (FR-056).

### Móvil (US1: X de cancelar y copy Atrás)

- [X] T182 [P] [US1] En `frontend-mobile/components/finance/MovementForm.tsx`, envolver el `Stepper` y un `IconButton` con icono `X` de `lucide-react-native` en una fila superior con la **X** alineada a la derecha, visible en los pasos 1–3, con `label={t("common.cancel")}`, touch ≥ 44 mediante `IconButton`, `disabled={saving}` y `onPress={onCancel}`; dejar de pasar `onCancel` a `MovementStepCategory` y conservar el resto del orquestador intacto (FR-057).
- [X] T183 [P] [US1] En `frontend-mobile/components/finance/MovementStepCategory.tsx`, retirar la prop `onCancel` y el botón **Cancelar** inferior, conservando solo **Continuar** cuando corresponda (FR-057).
- [X] T184 [P] [US1] Cambiar el texto del retroceso a `t("finance.new.back")` en `frontend-mobile/components/finance/MovementStepDetails.tsx` y `frontend-mobile/components/finance/MovementStepAmount.tsx`, sin alterar su comportamiento ni el orden de acciones (FR-056).

### Polish de la enmienda

- [X] T185 [US1] Verificar la enmienda: `node scripts/check-shared.mjs`, `node scripts/check-ui.mjs`, `node scripts/check-contrast.mjs`, `git diff --check`, y en web y móvil `pnpm run lint`, `pnpm run typecheck` y `pnpm exec jest --runInBand`; ejecutar el e2e de web si el entorno tiene Chromium operativo y validar manualmente el escenario 12 de `specs/004-registro-gastos-ingresos/quickstart.md` (FR-056, FR-057, SC-001, SC-010).

### Dependencias y paralelismo de la enmienda

- T178 depende de T177. T181 y T184 dependen de T178 para que la clave `finance.new.back` exista al compilar y en las pruebas.
- T172–T176 son paralelas entre sí; T179, T180 y T181 (web) avanzan en paralelo con T182, T183 y T184 (móvil).
- T185 depende de todas las tareas T172–T184. T176 y la parte e2e de T185 quedan sujetas a que Chromium arranque en el entorno; si no, se registra como pendiente sin inventar resultados.

### Resultado de la ejecución (2026-12-18, Fase 15)

- Tests actualizados: T172–T175 en verde. Web: `lint`, `typecheck` y suite completa **250 passed**,
  34 suites. Móvil: `typecheck` y suite completa **254 passed**, 39 suites; `lint` sin errores
  (25 warnings preexistentes de `set-state-in-effect`/orden de imports).
- Guardas: `check-shared`, `check-ui` (145 archivos), `check-contrast` (38 pares) y `git diff --check`
  en verde.
- T176: `finance.spec.ts` y `a11y-keyboard.spec.ts` actualizados con el wizard de alta y edición
  (texto exacto **Atrás**, cancelación con **X** en los tres pasos, X deshabilitada al guardar, X
  alcanzable con Tab y nombre accesible **Cancelar**). Ejecutado con Chromium operativo mediante
  librerías locales: `finance.spec.ts` + `a11y-keyboard.spec.ts` **14 passed**.
- T185: verificación completa en verde (web/móvil, guardas y e2e dirigido). Recorrido del escenario
  12 de `quickstart.md` validado en navegador web en español e inglés (**Atrás**/**Back**, **X** en
  los pasos 1–3, sin **Cancelar** inferior, **Volver** conservado fuera del wizard, foco y área ≥ 44).
  El recorrido manual en móvil no se pudo ejecutar en este entorno (sin `adb`/emulador/Maestro); la
  paridad móvil queda cubierta por la suite RNTL (incluidos wizard, edición y cola offline).
- Suite e2e completa: **133 passed, 4 failed**; los 4 fallos son ajenos a la enmienda y preexistentes
  (pestañas inferiores esperadas 3 vs 4 en `responsive.spec.ts`, desborde de 6px en `/movements` a
  320px y dos pruebas de invitación con copy/botón antiguos en `states.spec.ts`). El fallo de
  sincronización offline observado durante la validación destapó que una entrada interrumpida en
  `syncing` quedaba atascada; se corrigió en `offline-queue.ts` web y móvil (reintento de `syncing`
  huérfano y exclusión de peticiones en vuelo) con una prueba unitaria nueva en cada plataforma.

### Cierre de T159 y T171 (2026-12-18)

- **T159**: guardas en verde (`check-shared`, `check-ui` 145 archivos, `check-contrast` 38 pares,
  `git diff --check`); backend `pytest` **187 passed, 3 skipped**. Web: `lint`, `typecheck`, suite
  completa **251 passed** (34 suites), build de producción y e2e dirigido
  (`finance.spec.ts` + `a11y-keyboard.spec.ts` + `perf-wizard.spec.ts`) **15 passed**. Móvil: `lint`
  sin errores, `typecheck` y suite completa **255 passed** (39 suites). Escenarios 2 y 5 validados en
  web con el e2e de Movimientos (wizard, calculadora, historial, ventana de gracia, cierre y offline);
  escenario 10 cubierto por `sounds.test.ts`/`sounds-unavailable.test.ts` y por la apertura del botón
  `+` en el export web móvil. Sin `adb`/emulador/Maestro no se validó la salida sonora en un
  dispositivo físico (misma limitación de entorno de T185).
- **T171**: marcas `kitho:wizard:open`, `kitho:wizard:step1-ready` y `kitho:perf:start` añadidas en
  `frontend-web/lib/perf.ts` y `frontend-mobile/lib/perf.ts`. Medición registrada en `quickstart.md`
  (escenario 11): web **134 ms** frío / **76 ms** caliente, móvil (export web como proxy) **851 ms**
  frío / **359 ms** caliente; **1** `GET /families/me` + **1** `GET /categories` por apertura y **0**
  `GET /categories` al alternar Gastos/Ingresos en ambas. Medición web reproducible con
  `frontend-web/e2e/specs/perf-wizard.spec.ts`; móvil con
  `frontend-mobile/scripts/measure-wizard-web.mjs`. El binario nativo queda pendiente de un
  dispositivo/emulador con Maestro; las marcas ya están en el código para esa medición.
- **Correcciones destapadas por la medición**: `prefetchedCategories` en `MovementForm` web/móvil y
  pantallas de alta para no repetir `GET /categories` al montar; `useAuthGuard` móvil reutiliza la
  sesión si no cambió y el historial móvil depende de `userId`, evitando la revalidación al navegar.
  Pruebas unitarias nuevas en `finance-flow.test.tsx` de web y móvil.

---

## Phase 16: Enmienda 2026-12-18 — Categorías en el wizard y retiro de «Otros» (FR-003, FR-030, FR-058, FR-059, SC-012)

**Goal**: retirar el acceso **Categorías** de la pantalla Movimientos (web y móvil) conservando el
filtro por categoría; trasladar la gestión al paso 1 del wizard mediante la casilla **Nueva categoría**
(icono `more-horizontal`, solo administradores, en lugar de «Otros») y un diálogo que reutiliza
`CategoryManager` sin perder el borrador; retirar «Otros» de la semilla y archivarla en familias
existentes con una migración idempotente; mostrar los nombres de categoría en una sola línea con
truncado accesible.

**Independent Test**: como administrador, abrir el alta y comprobar que en Gastos e Ingresos aparece
**Nueva categoría** (icono `…`) en lugar de **Otros**, con nombres en una sola línea; pulsarla, crear
una categoría del tipo activo desde el diálogo, verla en la cuadrícula y seleccionarla sin perder el
borrador; renombrar/archivar desde el mismo diálogo. Como miembro, la casilla no aparece; en
`/movements/categories` se explica `adminOnly`. En Movimientos no existe el botón **Categorías**, pero
el filtro por categoría sigue funcionando. En una familia existente, «Otros» queda archivada y sus
movimientos históricos conservan nombre y totales.

**Base**: complementa las Fases 14–15 y no renumera tareas anteriores (T001–T185 quedan como están).
Tareas de la enmienda: T186–T203.

### Backend y datos (US4)

- [X] T186 [P] [US4] Retirar `other_expense` y `other_income` de `EXPENSE_SEED`/`INCOME_SEED`/`CATEGORY_SEED` en `backend/app/services/category_seed.py` y de `seed` en `shared/finance/category-catalog.json`, conservando `more-horizontal` dentro de `icons` y sin tocar la migración histórica `008_finance_catalog_movements.py` ni las constraints `UNIQUE (family_id, tipo, nombre_normalizado)` y `UNIQUE (family_id, seed_key)` (FR-030, FR-033).
- [X] T187 [US4] Crear `backend/alembic/versions/012_archive_other_categories.py` con una actualización idempotente: `UPDATE categories SET archived_at = now() WHERE seed_key IN ('other_expense', 'other_income') AND archived_at IS NULL`; no borrar filas ni movimientos; `downgrade` devuelve `archived_at = NULL` solo para esas claves (FR-030, FR-033; depende de T186).
- [X] T188 [P] [US4] Actualizar `backend/tests/test_categories.py` para cubrir: semilla de familia nueva sin `other_expense`/`other_income`; migración 012 archiva «Otros» existentes una sola vez (idempotente) y no borra filas; movimientos históricos de «Otros» conservan nombre y totales; miembro sigue recibiendo `403 admin_only` al gestionar el catálogo (FR-030, FR-033, FR-049; depende de T187).

### Gestor de categorías embebido (US4/US1)

- [X] T189 [P] [US4] Adaptar `frontend-web/components/finance/CategoryManager.tsx` y `frontend-mobile/components/finance/CategoryManager.tsx` con un modo embebido (props `embedded`, `initialTipo`, `initialCreateOpen`, `onClose`, `onChanged`) para renderizar el gestor sin abrir un diálogo contenedor anidado; conservar crear/renombrar/archivar, `invalidateCategories(userId)` y las claves i18n existentes (`finance.categories.*`) (FR-031, FR-055, FR-059).
- [X] T190 [P] [US1] Crear `frontend-web/components/finance/CategoryManagerDialog.tsx` con `Dialog` de `components/ui` que monta `CategoryManager` embebido con el tipo activo (`expense`/`income`) y el alta abierta; cerrar con X/Escape sin desmontar `MovementForm`; notificar cambios con `onChanged` (FR-059; depende de T189).
- [X] T191 [P] [US1] Crear `frontend-mobile/components/finance/CategoryManagerDialog.tsx` con `Modal`/`Dialog` móvil y paridad de comportamiento, cierre y touch ≥ 44 (FR-059; depende de T189).

### Movimientos sin acceso «Categorías» (US2)

- [X] T192 [P] [US2] En `frontend-web/app/(app)/movements/page.tsx`, retirar el `Button` **Categorías** de las acciones de cabecera y cualquier enlace a `/movements/categories`; conservar el `Select` de categoría, el filtro por producto y `router.prefetch("/movements/new")` (FR-058, FR-017).
- [X] T193 [P] [US2] En `frontend-mobile/app/(app)/(tabs)/movements.tsx`, retirar el `Button` **Categorías** de la fila de enlaces y cualquier enlace a `/movements/categories`; conservar los chips de categoría/producto y el botón `+` (FR-058, FR-017).

### Paso 1: Nueva categoría y nombres en una línea (US1)

- [X] T194 [P] [US1] En `frontend-web/components/finance/CategoryGrid.tsx`, forzar el nombre en una sola línea con `min-w-0 flex-1 truncate whitespace-nowrap` y `title={category.nombre}`; añadir una prop opcional para renderizar una casilla final (**Nueva categoría**) con el mismo layout, icono `more-horizontal` y etiqueta accesible completa (FR-003, FR-058, SC-012).
- [X] T195 [P] [US1] En `frontend-mobile/components/finance/CategoryGrid.tsx`, usar `Text` con `numberOfLines={1}` y `ellipsizeMode="tail"` conservando `accessibilityLabel={category.nombre}`; añadir una prop opcional para la casilla final **Nueva categoría** con touch ≥ 44 (FR-003, FR-058, SC-012).
- [X] T196 [P] [US1] En `frontend-web/components/finance/MovementStepCategory.tsx`, añadir props `isAdmin`/`onCreateCategory` y renderizar **Nueva categoría** al final de la cuadrícula en Gastos e Ingresos solo si `isAdmin` y no `readOnly`, con icono `more-horizontal` (`getCategoryIcon`) y `finance.categories.create`; al pulsarla no se cambia de paso ni se selecciona categoría (FR-058, FR-059; depende de T194).
- [X] T197 [P] [US1] En `frontend-mobile/components/finance/MovementStepCategory.tsx`, añadir paridad móvil de la casilla **Nueva categoría**: solo admin, no `readOnly`, icono `more-horizontal`, etiqueta accesible, touch ≥ 44 y apertura del diálogo sin avanzar de paso (FR-058, FR-059; depende de T195).
- [X] T198 [US1] En `frontend-web/components/finance/MovementForm.tsx`, obtener el rol de la sesión (`isAdmin`), mantener estado local `categoryDialogOpen`/`categoryDialogTipo`, montar `CategoryManagerDialog` y conservar `step`, `tipo`, selección y borrador al abrir/cerrar/mutar; tras cambios en el catálogo llamar a `invalidateCategories(userId)`/`refreshCategories` y actualizar la cuadrícula; pasar `isAdmin`/`onCreateCategory` a `MovementStepCategory` y no ofrecer la casilla en `readOnly` (FR-059, FR-055; depende de T190 y T196).
- [X] T199 [US1] En `frontend-mobile/components/finance/MovementForm.tsx`, añadir paridad del estado del diálogo, conservación del borrador, refresco/invalidación del catálogo y props a `MovementStepCategory`, sin ofrecer la casilla en `readOnly` (FR-059, FR-055; depende de T191 y T197).

### Tests de la enmienda

- [X] T200 [P] [US1] Actualizar `frontend-web/__tests__/movement-wizard.test.tsx`, `frontend-web/__tests__/finance-flow.test.tsx` y `frontend-web/__tests__/category-manager.test.tsx`: admin ve **Nueva categoría** y miembro no; ambas pestañas; diálogo con tipo activo; crear/renombrar/archivar refresca la cuadrícula; borrador intacto en edición; nombre en una sola línea con `title`/nombre completo accesible; Movimientos sin botón **Categorías** y filtro por categoría operativo; `jest-axe` sin violaciones (FR-003, FR-058, FR-059, SC-012).
- [X] T201 [P] [US1] Actualizar `frontend-mobile/__tests__/movement-wizard.test.tsx`, `frontend-mobile/__tests__/finance-flow.test.tsx` y `frontend-mobile/__tests__/category-manager.test.tsx`: paridad RNTL de permisos admin/miembro, casilla **Nueva categoría**, diálogo crear/renombrar/archivar sin perder el borrador, `numberOfLines={1}`/`ellipsizeMode="tail"`, nombre completo accesible y touch ≥ 44 (FR-003, FR-058, FR-059, SC-012).
- [X] T202 [P] [US2] Actualizar `frontend-web/e2e/specs/finance.spec.ts`, `frontend-web/e2e/specs/responsive.spec.ts` y `frontend-web/e2e/specs/a11y-keyboard.spec.ts`: comprobar Movimientos sin botón **Categorías** con filtro por categoría operativo, ausencia de «Otros», creación desde **Nueva categoría** del paso 1 sin perder el borrador, nombre largo truncado en una línea y miembro sin la casilla / con `adminOnly` en `/movements/categories` (FR-003, FR-058, FR-059, SC-012).

### Polish de la enmienda

- [X] T203 [US1] Verificar la enmienda: `node scripts/check-shared.mjs`, `node scripts/check-ui.mjs`, `node scripts/check-contrast.mjs`, `git diff --check`; `docker compose exec backend pytest`; en web y móvil `pnpm run lint`, `pnpm run typecheck` y `pnpm test`; e2e dirigido de Movimientos/accesibilidad; y validación manual de los escenarios 1, 2, 4, 6 y 13 de `specs/004-registro-gastos-ingresos/quickstart.md` (FR-003, FR-030, FR-058, FR-059, SC-012).

### Dependencias y paralelismo de la enmienda

- T187 y T188 dependen de T186. T189 es base de T190 y T191; T194 es base de T196 y T195 de T197.
- T192 y T193 son paralelas entre sí y con el backend/gestor. T190/T191, T194/T195 y T196/T197 pueden avanzar en paralelo por archivo; T198 depende de T190 y T196; T199 de T191 y T197.
- T200–T202 se escriben/ajustan en paralelo, pero su ejecución completa depende de T198 y T199; T203 depende de todas las tareas T186–T202.
- Al desplegar, ejecutar primero backend y la migración `012` (idempotente, sin borrado) y después web/móvil; los movimientos históricos de «Otros» deben seguir contando en totales.

### Resultado de la ejecución (2026-12-18, Fase 16)

- **Backend**: semilla sin `other_expense`/`other_income` (10 gastos y 5 ingresos), migración `012_archive_other_categories.py` idempotente y reversible que archiva «Otros» sin borrar filas ni movimientos; `pytest` completo **188 passed, 3 skipped** (incluye 12 pruebas de categorías con migración e histórico).
- **Web**: `lint`, `typecheck` y suite completa **256 passed** (34 suites). Nuevas pruebas de **Nueva categoría** solo admin, diálogo embebido con tipo activo, creación sin perder borrador, nombres con `truncate`/`title` y modo solo lectura.
- **Móvil**: `lint` sin errores (25 warnings preexistentes), `typecheck` y suite completa **259 passed** (39 suites). Nuevas pruebas de permisos admin/miembro, `numberOfLines={1}`/`ellipsizeMode="tail"`, diálogo embebido y borrador intacto.
- **e2e web dirigido**: `finance.spec.ts` + `a11y-keyboard.spec.ts` + `responsive.spec.ts` → **37 passed, 1 failed**; el único fallo es el desborde preexistente de 6 px en `/movements` a 320 px ya documentado en T185, ajeno a esta enmienda. Los casos nuevos (sin botón **Categorías**, filtro operativo, ausencia de «Otros», creación desde el diálogo sin perder borrador, miembro sin casilla / `adminOnly`, diálogo accesible y sin desborde a 320 px) pasan.
- **Guardas**: `check-shared`, `check-ui` (147 archivos), `check-contrast` (38 pares) y `git diff --check` en verde; migración aplicada correctamente en el PostgreSQL E2E.
- **Validación manual**: escenarios 1, 2, 4, 6 y 13 de `quickstart.md` cubiertos por las suites y el e2e dirigido en web; en móvil por RNTL, sin dispositivo físico/emulador en este entorno.

---

## Phase 17: Enmienda 2026-12-21 — Diálogo «Nueva categoría» desplazable y acción única (FR-059, SC-012)

**Goal**: corregir el diálogo de **Nueva categoría** para que permanezca abierto y dentro de la pantalla, con
el contenido desplazable y adaptado al teclado, de modo que se pueda escribir el nombre y elegir el icono;
ocultar la acción duplicada **Nueva categoría** mientras el formulario embebido está abierto. Sin cambios de
API, backend, tokens ni dependencias.

**Independent Test**: abrir el diálogo en móvil con pantalla pequeña y teclado abierto; comprobar que el panel
no se sale de la pantalla, que el título y el cierre siguen visibles, que se alcanzan el campo de nombre y el
selector de iconos desplazando el cuerpo sin cerrar el diálogo y que solo existe una acción **Nueva
categoría**. Repetir en web.

**Base**: complementa la Fase 16 y no renumera tareas anteriores (T001–T203 quedan como están).
Tareas de la corrección: T204–T207.

### Diálogo desplazable y acción única (US1)

- [X] T204 [P] [US1] En `frontend-mobile/components/ui/Dialog.tsx`, limitar el panel a la altura de la ventana (`useWindowDimensions`), envolver el modal en `KeyboardAvoidingView` (padding en iOS) y hacer el cuerpo desplazable con `ScrollView` (`keyboardShouldPersistTaps="handled"`, `keyboardDismissMode="on-drag"`), manteniendo título y cierre visibles; conservar `accessibilityViewIsModal`, cierre y reduced motion (FR-059, SC-012).
- [X] T205 [P] [US1] En `frontend-web/components/finance/CategoryManager.tsx` y `frontend-mobile/components/finance/CategoryManager.tsx`, ocultar el botón **Nueva categoría** de la barra cuando el modo embebido tiene el formulario de alta abierto (`embedded && createOpen`) para evitar la acción duplicada (FR-059, SC-012).
- [X] T206 [P] [US1] En `frontend-mobile/__tests__/feedback.test.tsx`, añadir una regresión RNTL que verifique que `Dialog` renderiza el cuerpo con `keyboardShouldPersistTaps` y conserva el contenido visible (FR-059, SC-012).
- [X] T207 [US1] Verificar y alinear SpecKit: actualizar `spec.md`, `plan.md`, `research.md`, `data-model.md`, `contracts/movement-wizard.md`, `quickstart.md` y `ux-checklist.md` con el comportamiento del diálogo; ejecutar en web y móvil `pnpm run lint`, `pnpm run typecheck` y `pnpm test`, y `node scripts/check-shared.mjs`, `node scripts/check-ui.mjs`, `node scripts/check-contrast.mjs` y `git diff --check` (FR-059, SC-012).

### Dependencias y paralelismo de la corrección

- T204 y T205 son paralelas; T206 depende de T204; T207 depende de todas y de la actualización de artefactos.

### Resultado de la ejecución (2026-12-21, Fase 17)

- **Móvil**: `lint` sin errores (25 warnings preexistentes), `typecheck` y suite completa **260 passed** (39 suites), incluida la regresión del diálogo desplazable.
- **Web**: `lint`, `typecheck` y suite completa **256 passed** (34 suites).
- **Guardas**: `check-shared`, `check-ui` (147 archivos), `check-contrast` (38 pares) y `git diff --check` en verde.
- **Artefactos alineados**: FR-059/SC-012, escenario 13 de `quickstart.md`, R35 de `research.md`, `data-model.md`, `contracts/movement-wizard.md` §11 y `ux-checklist.md` describen el diálogo con altura limitada, scroll interno, adaptación al teclado y acción única.
- **Validación manual**: sin `adb`/emulador en el entorno para medir en dispositivo físico; la corrección queda cubierta por la regresión RNTL y la revisión del flujo web del diálogo.


---

## Phase 18: Enmienda 2026-12-21 — Tarjetas de dos líneas, alta y Ajustes separados, gestión en filas y eliminación lógica (FR-003, FR-031, FR-033, FR-058, FR-059, SC-012)

**Goal**: sustituir la casilla **Nueva categoría** y el diálogo único de la Fase 16 por el flujo
aprobado el 2026-12-21: tarjetas de categoría de **exactamente dos líneas centradas** en el paso 1;
dos botones separados al final del listado, **Nueva categoría** y **Ajustes**, visibles solo para
administradores; una pantalla de alta dentro del wizard con tipo de movimiento y tarjeta de nombre,
icono y color, sin listado ni acciones de gestión; una pantalla **Ajustes** dentro del wizard con tipo
de movimiento y filas de categorías activas (icono, bloque de dos líneas con nombre y cantidad de
productos, botones de icono **Renombrar** y **Eliminar**); y **Eliminar** como borrado lógico que
conserva movimientos históricos, nombre y totales y retira la categoría de los listados. No hay
cambios de API, backend, esquema, migración, tokens ni dependencias.

**Independent Test**: como administrador, abrir el wizard y comprobar que la cuadrícula solo contiene
tarjetas de dos líneas centradas y que al final hay **Nueva categoría** y **Ajustes**; crear una
categoría desde **Nueva categoría** sin ver listado, volver al paso 1 con el borrador y el tipo activo
intactos y seleccionar la nueva categoría; abrir **Ajustes**, comprobar filas de una sola fila con
icono, título, cantidad de productos y botones de icono, renombrar y eliminar lógicamente una categoría
con movimientos verificando que desaparece de **Ajustes** y del wizard pero el histórico conserva nombre
y totales; comprobar que no existe **Archivar**. Como miembro, no ver ninguno de los dos botones y
seguir viendo `adminOnly` en `/movements/categories`. Verificar que ambas pantallas se desplazan y
siguen siendo usables en pantalla pequeña y con teclado abierto.

**Base**: complementa las Fases 16–17 y no renumera tareas anteriores (T001–T207 quedan como están).
Esta fase reemplaza la casilla/diálogo único de la Fase 16 y la acción **Archivar** por el flujo de
botones y pantallas separadas. Tareas de la enmienda: T208–T228.

### Copy compartido y regeneración (US1)

- [X] T208 [P] [US1] Añadir a `shared/i18n/es.json` y `shared/i18n/en.json` las claves es/en completas `finance.categories.settings` (`Ajustes`/`Settings`), `finance.categories.delete` (`Eliminar`/`Delete`), `finance.categories.deleteConfirm` (confirmación que nombra `{name}` y explica que dejará de ofrecerse conservando historial y totales), y el contador de productos `finance.categories.productCount` (`{count} productos`/`{count} products`), `finance.categories.productCountOne` (`1 producto`/`1 product`) y `finance.categories.productCountZero` (`Sin productos`/`No products`); mantener `finance.categories.rename` y no introducir jerga de modelo ni claves sin traducir (FR-003, FR-031, FR-033, FR-059, SC-012).
- [X] T209 [US1] Ejecutar `node scripts/generate-shared.mjs` para regenerar `frontend-web/lib/i18n/messages.generated.ts` y `frontend-mobile/lib/i18n/messages.generated.ts`, y comprobar que `node scripts/check-shared.mjs` queda en verde (FR-059; depende de T208).

### Paso 1 — tarjetas de dos líneas y botones al final (US1)

- [X] T210 [P] [US1] En `frontend-web/components/finance/CategoryGrid.tsx`, eliminar `CategoryGridAction`/la prop `action` y la casilla final de acción; renderizar únicamente tarjetas de categoría como columnas centradas de **exactamente dos líneas**: línea 1 icono dentro de su círculo de color/estado, línea 2 nombre en una sola línea con `min-w-0 max-w-full truncate whitespace-nowrap`, `title={category.nombre}` y `aria-pressed` conservado; sin contador, insignias ni texto adicional. Mantener el estado vacío sin acción y el `role="group"` de la cuadrícula (FR-003, FR-058, SC-012).
- [X] T211 [P] [US1] En `frontend-mobile/components/finance/CategoryGrid.tsx`, eliminar `CategoryGridAction`/la prop `action` y la casilla final de acción; renderizar tarjetas en columna centrada (`alignItems`/`textAlign: "center"`) con icono en la línea 1 y nombre en la línea 2 con `numberOfLines={1}`, `ellipsizeMode="tail"` y `accessibilityLabel={category.nombre}`, conservando `selected`; sin contador, insignias ni contenido adicional. Mantener el estado vacío sin acción y `accessibilityRole="group"` (FR-003, FR-058, SC-012).
- [X] T212 [P] [US1] En `frontend-web/components/finance/MovementStepCategory.tsx`, dejar de pasar `action` a `CategoryGrid`; añadir la prop `onOpenSettings` y renderizar **al final del listado, fuera de la rejilla**, dos botones separados visibles solo si `isAdmin && !readOnly`: **Nueva categoría** (`finance.categories.create`, icono `Plus`, `onCreateCategory`) y **Ajustes** (`finance.categories.settings`, icono `Settings`, `onOpenSettings`). Deben seguir visibles en el estado vacío, tener touch ≥ 44/foco visible/etiqueta accesible y no renderizarse para miembros ni en `readOnly` (FR-058, FR-059, SC-012; depende de T210).
- [X] T213 [P] [US1] En `frontend-mobile/components/finance/MovementStepCategory.tsx`, aplicar la paridad móvil de T212: quitar `action` de `CategoryGrid`, añadir `onOpenSettings`, mostrar al final y fuera de la cuadrícula los botones **Nueva categoría** (`Plus`) y **Ajustes** (`Settings`) solo para admin y no `readOnly`, con touch ≥ 44, etiqueta accesible y visibles en vacío (FR-058, FR-059, SC-012; depende de T211).

### Pantalla «Nueva categoría» y pantalla «Ajustes» (US1/US4)

- [X] T214 [P] [US1] En `frontend-web/components/finance/CategoryManager.tsx`, añadir un modo explícito `mode: "create" | "settings"` (por defecto `"settings"` para la ruta directa) con `initialTipo` y `onDone`/`onClose` para volver al paso 1. En `mode="create"`, renderizar **solo** la sección de tipo de movimiento (pestañas Gastos/Ingresos inicializadas en `initialTipo`) y la tarjeta de **Nombre**, **Icono** y **Color** con Guardar/Cancelar; sin listado de categorías, sin acciones de renombrar/eliminar/archivar y sin un segundo **Nueva categoría**. Validar nombre no vacío e icono/color del catálogo permitido; al guardar llamar a `POST /categories` con el tipo elegido en la pantalla, `invalidateCategories(getSession()?.user.id ?? null)`, `onChanged`, cerrar con `onDone` y volver al paso 1 conservando borrador y tipo activo (FR-031, FR-059, SC-012; depende de T209 y T210/T211).
- [X] T215 [US4] En `frontend-web/components/finance/CategoryManager.tsx`, implementar el listado de **Ajustes** (`mode="settings"`): cargar solo categorías activas (`api.listCategories()` sin `includeArchived` o filtrando `archived_at === null`) del tipo seleccionado y mostrar cada categoría en **una sola fila** con icono a la izquierda, bloque central de dos líneas (línea 1 nombre truncado con `title`/nombre accesible, línea 2 cantidad de productos usando las claves `productCount*` y `product_count`) y al final botones de icono **Renombrar** (`Pencil`) y **Eliminar** (`Trash2`) con `aria-label`, touch ≥ 44, foco visible y sin texto visible ni insignias. Renombrar se edita en la misma pantalla (campo + Guardar/Cancelar) con `PATCH /categories/{id}`, invalidando/refrescando y conservando histórico; **Eliminar** muestra confirmación en la misma pantalla con `deleteConfirm` nombrando la categoría, llama a `POST /categories/{id}/archive` como borrado lógico, invalida/refresca, retira la fila de **Ajustes** y de la cuadrícula y conserva movimientos, nombre y totales. Sin **Archivar**, sin **Nueva categoría** en el listado; errores de red/permiso con reintento en la pantalla (FR-031, FR-033, FR-059, SC-012; depende de T214).
- [X] T216 [P] [US1] En `frontend-mobile/components/finance/CategoryManager.tsx`, aplicar la paridad móvil del modo `create` de T214: pestañas de tipo inicializadas en `initialTipo`, tarjeta de nombre/icono/color con Guardar/Cancelar, sin listado ni acciones de renombrar/eliminar/archivar, `POST /categories`, `invalidateCategories`, refresco y vuelta al paso 1 conservando borrador/tipo (FR-031, FR-059, SC-012; depende de T209 y T210/T211).
- [X] T217 [US4] En `frontend-mobile/components/finance/CategoryManager.tsx`, aplicar la paridad móvil del listado de **Ajustes** de T215: filas únicas con icono, bloque de dos líneas (nombre truncado con `accessibilityLabel` completo y cantidad de productos), botones de icono `Pencil`/`Trash2` con etiquetas accesibles y touch ≥ 44; renombrar en la misma pantalla con `PATCH /categories/{id}`; eliminar con confirmación que nombra la categoría y `POST /categories/{id}/archive` como borrado lógico; refrescar/invalidar, retirar la fila y conservar histórico; sin **Archivar** ni **Nueva categoría** en el listado; errores con reintento (FR-031, FR-033, FR-059, SC-012; depende de T216).

### Pantallas dentro del wizard y estado (US1)

- [X] T218 [P] [US1] En `frontend-web/components/finance/CategoryManagerDialog.tsx`, admitir `mode: "create" | "settings"` y usar `title` `finance.categories.create` o `finance.categories.settings` según el modo; montar `CategoryManager` solo cuando `open`, pasando `mode`, `initialTipo={tipo}`, `onChanged` y `onDone={onClose}`. Mantener `Dialog` con altura máxima, scroll interno, teclado/Escape y foco en el encabezado; no navegar ni desmontar `MovementForm` (FR-059, SC-012; depende de T214 y T215).
- [X] T219 [P] [US1] En `frontend-mobile/components/finance/CategoryManagerDialog.tsx`, aplicar la paridad móvil de T218: `mode` create/settings, título localizado correcto y `CategoryManager` montado solo al abrir con `mode`, `initialTipo={tipo}`, `onChanged` y `onDone={onClose}`; conservar el `Dialog`/`Modal` desplazable con `KeyboardAvoidingView` y `ScrollView` para ambas pantallas (FR-059, SC-012; depende de T216 y T217).
- [X] T220 [US1] En `frontend-web/components/finance/MovementForm.tsx`, sustituir `categoryDialogOpen`/`categoryDialogTipo` por `categoryScreen: "create" | "settings" | null` y `categoryScreenTipo` inicializado con el `tipo` activo al abrir; pasar `onCreateCategory` y `onOpenSettings` a `MovementStepCategory` (solo si admin y no `readOnly`), renderizar `CategoryManagerDialog` con modo y tipo, y conservar `step`, `tipo`, selección y borrador al abrir/cerrar/mutar. Al recibir `onChanged`, invalidar/refrescar el catálogo (`invalidateCategories`/`loadCategories`) sin repetir `GET /categories` al alternar Gastos/Ingresos (FR-055, FR-059, SC-012; depende de T212 y T218).
- [X] T221 [US1] En `frontend-mobile/components/finance/MovementForm.tsx`, aplicar la paridad móvil de T220: `categoryScreen`/`categoryScreenTipo`, callbacks `onCreateCategory`/`onOpenSettings`, `CategoryManagerDialog` con modo, refresco/invalidación del catálogo y conservación del borrador, tipo y paso (FR-055, FR-059, SC-012; depende de T213 y T219).

### Ruta directa de gestión (US4)

- [X] T222 [P] [US4] En `frontend-web/app/(app)/movements/categories/page.tsx`, hacer que el administrador reutilice el listado de **Ajustes** (`CategoryManager` en modo `settings`, sin crear/archivar desde ahí) y que el miembro conserve `EmptyState` con `finance.categories.adminOnly`; mantener la ruta para enlaces directos sin enlazarla desde Movimientos (FR-058, FR-059; depende de T215).
- [X] T223 [P] [US4] En `frontend-mobile/app/(app)/movements/categories.tsx`, aplicar la paridad móvil de T222: admin con el listado de **Ajustes** y miembro con `adminOnly`; sin acceso desde Movimientos (FR-058, FR-059; depende de T217).

### Tests y accesibilidad de la enmienda

- [X] T224 [P] [US1] Actualizar `frontend-web/__tests__/movement-wizard.test.tsx`, `frontend-web/__tests__/finance-flow.test.tsx` y `frontend-web/__tests__/category-manager.test.tsx`: admin ve **Nueva categoría** y **Ajustes** al final y miembro no; la cuadrícula no contiene tarjeta **Nueva categoría** ni «Otros»; cada tarjeta tiene icono en línea 1 y nombre en línea 2 con `title` y truncado; **Nueva categoría** abre solo tipo + nombre/icono/color sin listado y sin acciones de gestión, y al crear refresca y vuelve al paso 1 sin perder borrador; **Ajustes** muestra filas con icono, título, cantidad de productos y botones de icono renombrar/eliminar sin **Archivar**; eliminar confirma con el nombre, llama a `archiveCategory` como borrado lógico, retira la fila y conserva borrador; ruta directa y `adminOnly`; `jest-axe` sin violaciones (FR-003, FR-031, FR-033, FR-058, FR-059, SC-012; depende de T220 y T222).
- [X] T225 [P] [US1] Actualizar `frontend-mobile/__tests__/movement-wizard.test.tsx`, `frontend-mobile/__tests__/finance-flow.test.tsx`, `frontend-mobile/__tests__/category-manager.test.tsx` y `frontend-mobile/__tests__/feedback.test.tsx`: paridad RNTL de permisos, tarjetas de dos líneas con `numberOfLines={1}`/`ellipsizeMode="tail"` y `accessibilityLabel` completo, botones al final, alta sin listado, filas de **Ajustes** con dos líneas y botones de icono accesibles con touch ≥ 44, eliminación lógica sin **Archivar**, borrador/tipo intactos y `Dialog` desplazable/teclado para ambas pantallas (FR-003, FR-031, FR-033, FR-058, FR-059, SC-012; depende de T221 y T223).
- [X] T226 [P] [US1] Actualizar `frontend-web/e2e/specs/finance.spec.ts`, `frontend-web/e2e/specs/responsive.spec.ts` y `frontend-web/e2e/specs/a11y-keyboard.spec.ts`: Movimientos sin **Categorías** pero con filtro operativo; paso 1 con tarjetas de dos líneas y botones **Nueva categoría**/**Ajustes** al final solo admin; alta sin listado y sin perder borrador; **Ajustes** con filas de una sola fila (icono + título + cantidad de productos) y acciones de icono renombrar/eliminar; eliminar lógicamente sin **Archivar**; nombre largo truncado accesible; ausencia de «Otros»; miembro sin botones y con `adminOnly` en la ruta directa (FR-003, FR-031, FR-033, FR-058, FR-059, SC-012; depende de T220).

### Polish y verificación de la enmienda

- [X] T227 [P] [US1] Alinear `specs/004-registro-gastos-ingresos/ux-checklist.md` con el flujo vigente: eliminar la viñeta duplicada de acciones destructivas, cambiar «archivar esta categoría» por «eliminar esta categoría (borrado lógico)» y describir las pantallas **Nueva categoría**/**Ajustes** con scroll, teclado, filas y eliminación lógica; verificar que el resto de artefactos de SpecKit no contradicen la spec (FR-003, FR-031, FR-033, FR-059, SC-012).
- [X] T228 [US1] Verificar la enmienda completa: ejecutar `node scripts/check-shared.mjs`, `node scripts/check-ui.mjs`, `node scripts/check-contrast.mjs`, `git diff --check`, `docker compose exec backend pytest` (semilla sin «Otros», migración 012 idempotente e histórico conservado), en web y móvil `pnpm run lint`, `pnpm run typecheck` y `pnpm test`, y el e2e dirigido de Movimientos/accesibilidad/responsive; validar manualmente los escenarios 1, 2, 4, 6 y 13 de `specs/004-registro-gastos-ingresos/quickstart.md` en web y, en móvil, mediante RNTL/export web si no hay dispositivo; registrar el resultado en `tasks.md` (FR-003, FR-031, FR-033, FR-058, FR-059, SC-012; depende de T208–T227).

**Resultado de verificación (2026-12-21)**:

- Guardas: `check-shared.mjs` (artefactos sincronizados), `check-ui.mjs` (147 archivos), `check-contrast.mjs` (38 pares) y `git diff --check` en verde.
- Backend: `docker compose exec backend pytest` → **188 passed, 3 skipped** (incluye semilla sin «Otros», migración 012 ejecutada dos veces de forma idempotente, filas y movimientos históricos conservados). Comprobación en base de desarrollo: **17 categorías activas y 2 «Otros» archivadas**; catálogo compartido con 15 entradas de semilla y 0 `other_*`.
- Web: `pnpm run lint` sin errores, `pnpm run typecheck` correcto y `pnpm test --runInBand` → **34 suites, 260 tests passed**.
- Móvil: `pnpm run lint` sin errores (23 warnings preexistentes), `pnpm run typecheck` correcto y `pnpm test --runInBand` → **39 suites, 264 tests passed**. Sin `adb` ni emulador disponibles en el entorno, la validación móvil se realizó mediante RNTL (paridad de flujos, accesibilidad, touch y diálogo desplazable).
- E2E dirigido: `pnpm run test:e2e --grep "Movimientos \(e2e\)|Accesibilidad|Movimientos responsive"` → **50 passed** (incluye axe, teclado, Movimientos responsive a 320/375/768/1024/1440, Nueva categoría/Ajustes a 320px, alta sin perder borrador, filas con cantidad de productos, nombre largo truncado, eliminación lógica con histórico y `adminOnly`).
- Escenarios de `quickstart.md` validados con las suites y comprobaciones anteriores: **1** (semilla/migración 012 y catálogo sin «Otros»), **2** (wizard de alta y borrador), **4** (historial sin acceso **Categorías** y filtros operativos), **6** (catálogo: alta, Ajustes, renombrado, eliminación lógica, miembro y `adminOnly`) y **13** (tarjetas de dos líneas, botones separados, pantallas dentro del wizard, scroll/teclado, filas y borrado lógico).

### Dependencias y paralelismo de la enmienda

- T209 depende de T208. T212 depende de T210 y T213 de T211; ambas parejas web/móvil pueden avanzar en paralelo.
- T214 y T216 pueden avanzar en paralelo tras T209; T215 depende de T214 y T217 de T216. T218 depende de T214/T215 y T219 de T216/T217.
- T220 depende de T212/T218; T221 de T213/T219. T222 depende de T215 y T223 de T217. T224–T226 se escriben/ajustan en paralelo, pero su ejecución completa depende de T220–T223.
- T227 es independiente y puede avanzar con la implementación; T228 depende de todas las tareas T208–T227.
- **Paralelizable por archivo**: `shared/i18n/{es,en}.json` (T208), `CategoryGrid` web/móvil (T210/T211), `MovementStepCategory` web/móvil (T212/T213), `CategoryManager` web/móvil (T214/T216), `CategoryManagerDialog` web/móvil (T218/T219), rutas directas web/móvil (T222/T223) y suites de pruebas (T224–T226).
- No hay tareas de backend nuevas: se reutilizan `POST /categories`, `PATCH /categories/{id}` y `POST /categories/{id}/archive` (borrado lógico) y la migración 012 existente; T228 verifica la regresión.

### Parallel Example: Enmienda 2026-12-21

```bash
# Copy y componentes base por plataforma (archivos distintos)
Task: "shared/i18n/{es,en}.json: claves settings/delete/deleteConfirm/productCount*"
Task: "frontend-web/components/finance/CategoryGrid.tsx: tarjetas de dos líneas centradas"
Task: "frontend-mobile/components/finance/CategoryGrid.tsx: tarjetas de dos líneas centradas"

# Pantallas de gestión por plataforma en paralelo
Task: "frontend-web/components/finance/CategoryManager.tsx: modos create/settings"
Task: "frontend-mobile/components/finance/CategoryManager.tsx: modos create/settings"
Task: "frontend-web/components/finance/CategoryManagerDialog.tsx: modos create/settings"
Task: "frontend-mobile/components/finance/CategoryManagerDialog.tsx: modos create/settings"

# Pruebas de paridad
Task: "frontend-web/__tests__/{movement-wizard,finance-flow,category-manager}.test.tsx"
Task: "frontend-mobile/__tests__/{movement-wizard,finance-flow,category-manager,feedback}.test.tsx"
Task: "frontend-web/e2e/specs/{finance,responsive,a11y-keyboard}.spec.ts"
```

### Enmienda 2026-12-22 — Botones de gestión a ancho completo del contenedor

Clarificación: **Nueva categoría** y **Ajustes** del paso 1 se apilan y cada uno ocupa el 100 % del ancho del contenedor en web y móvil (FR-058, SC-012; sin cambios de contrato). Tareas: T229–T232.

- [X] T229 [P] [US1] Web: en `frontend-web/components/finance/MovementStepCategory.tsx` apilar los botones **Nueva categoría** y **Ajustes** en columna y aplicar `w-full` a cada uno; en `frontend-web/__tests__/movement-wizard.test.tsx` comprobar `w-full`, contenedor `flex-col` sin `flex-wrap` y que ambos comparten contenedor; en `frontend-web/e2e/specs/finance.spec.ts` medir que cada botón iguala el ancho del contenedor y queda debajo del anterior; en `frontend-web/e2e/specs/responsive.spec.ts` comprobar a 320 px que ambos igualan el ancho del contenedor (FR-058, SC-012).
- [X] T230 [P] [US1] Móvil: en `frontend-mobile/components/finance/MovementStepCategory.tsx` apilar las acciones en columna (`flexDirection: "column"`) y aplicar `alignSelf: "stretch"` a cada botón; en `frontend-mobile/__tests__/movement-wizard.test.tsx` comprobar `alignSelf: "stretch"` en ambos y `flexDirection: "column"` en el contenedor (FR-058, SC-012).
- [X] T231 [P] [US1] Documentación: registrar la clarificación 2026-12-22 en `specs/004-registro-gastos-ingresos/spec.md` y actualizar FR-058, casos límite, escenario 13, criterio de prueba independiente y SC-012; alinear `specs/004-registro-gastos-ingresos/ux-checklist.md` (FR-058, SC-012).
- [X] T232 [US1] Verificar la enmienda: `check-shared`, `check-ui`, `check-contrast`, `git diff --check`, `lint`, `typecheck` y `test` en web y móvil, y e2e dirigido de Movimientos/responsive (FR-058, SC-012; depende de T229–T231).

**Resultado de verificación (2026-12-22)**:

- Guardas: `check-shared.mjs` (sincronizado), `check-ui.mjs` (147 archivos), `check-contrast.mjs` (38 pares) y `git diff --check` en verde.
- Web: `pnpm run lint` sin errores, `pnpm run typecheck` correcto y `pnpm test --runInBand` → **34 suites, 260 tests passed**.
- Móvil: `pnpm run typecheck` correcto y `pnpm test --runInBand` → **39 suites, 264 tests passed** (sin `adb`/emulador; validación por RNTL).
- E2E dirigido: `pnpm run test:e2e --grep "Movimientos \(e2e\)|Movimientos responsive"` → **31 passed** (incluye ancho completo y apilado en `finance.spec.ts` y comprobación de ancho a 320 px en `responsive.spec.ts`).

### Enmienda 2026-12-22 — Botón de filtros y sección plegable en Movimientos

Clarificación: en Movimientos (web y móvil) hay un botón de icono **Filtros** en la fila superior, en la sección de acciones a la derecha; la sección con todos los filtros y la búsqueda está oculta por defecto y se muestra u oculta con el botón; los filtros aplicados persisten ocultos y el botón lo indica (FR-060, SC-013). Tareas: T233–T236.

- [X] T233 [P] [US2] Añadir las claves `finance.history.filters` y `finance.history.filtersActive` en `shared/i18n/es.json` y `shared/i18n/en.json` y regenerar los artefactos compartidos (FR-050, FR-060).
- [X] T234 [P] [US2] Web: en `frontend-web/app/(app)/movements/page.tsx` añadir el botón de icono **Filtros** en las acciones superiores (nombre accesible **Filtros**/**Filtros (activos)**, `aria-expanded`, indicador visual con filtros activos ocultos) y renderizar la sección de filtros y búsqueda solo cuando está abierta, conservando el estado aplicado; prueba unitaria en `frontend-web/__tests__/movements-filters.test.tsx` y e2e en `frontend-web/e2e/specs/finance.spec.ts` (FR-060, SC-013).
- [X] T235 [P] [US2] Móvil: extender `frontend-mobile/components/ui/IconButton.tsx` con `expanded`/`selected` en `accessibilityState`; en `frontend-mobile/app/(app)/(tabs)/movements.tsx` añadir el botón de icono **Filtros** junto al `+` en la fila del periodo, con indicador visual y nombre accesible cuando hay filtros activos, y mostrar categoría, producto, integrante y búsqueda solo con la sección abierta; actualizar `frontend-mobile/__tests__/movement-list.test.tsx` (FR-060, SC-013).
- [X] T236 [US2] Actualizar `specs/004-registro-gastos-ingresos/{spec,quickstart,ux-checklist}.md` y verificar la enmienda: guardas (`check-shared`, `check-ui`, `check-contrast`, `git diff --check`), `lint`, `typecheck` y `test` en web y móvil, y e2e dirigido de Movimientos/accesibilidad/responsive (FR-060, SC-013; depende de T233–T235).

**Resultado de verificación (2026-12-22)**:

- Guardas: `check-shared.mjs` (sincronizado), `check-ui.mjs` (147 archivos), `check-contrast.mjs` (38 pares) y `git diff --check` en verde.
- Web: `pnpm run lint` sin errores, `pnpm run typecheck` correcto y `pnpm test --runInBand` → **35 suites, 261 tests passed**.
- Móvil: `pnpm run lint` sin errores (23 warnings preexistentes), `pnpm run typecheck` correcto y `pnpm test --runInBand` → **39 suites, 265 tests passed** (validación por RNTL; sin `adb`/emulador).
- E2E dirigido: `pnpm run test:e2e --grep "Movimientos \(e2e\)|Accesibilidad|Movimientos responsive"` → **50 passed** (filtros ocultos por defecto, apertura/cierre con **Filtros**, indicador **Filtros (activos)**, filtros conservados, miembro sin filtro de integrante y sin desbordes a 320px).

### Ajuste 2026-12-22 — Sin subtítulo de periodo duplicado en Movimientos móvil

- [X] T237 [US2] En `frontend-mobile/app/(app)/(tabs)/movements.tsx` retirar el `subtitle` del encabezado **Movimientos** para no repetir el periodo que ya aparece en la fila del mes; en `frontend-mobile/__tests__/movement-list.test.tsx` comprobar que el encabezado no tiene subtítulo duplicado. Verificación: `pnpm run typecheck`, `pnpm run lint` (0 errores) y `pnpm test --runInBand` → **39 suites, 265 tests passed**; guardas `check-shared`, `check-ui`, `check-contrast` y `git diff --check` en verde (FR-016).

---

## Phase 19: Enmienda 2026-12-22 — Notificaciones en Perfil y contador en el icono (FR-046, FR-061, SC-014)

**Goal**: mover las notificaciones de Movimientos/Inicio/campana web a la pestaña **Notificaciones** de
**Perfil** en web y móvil, conservar arriba avatar/nombre/email/rol y debajo las pestañas
**Notificaciones** / **Perfil**, mostrar el número de no leídas (servidor + pendientes locales/huérfanos)
en el icono de **Perfil** de la navegación, retirar accesos duplicados y hacer que `/notifications` y
el toque en push abran Perfil en **Notificaciones**. Sin cambios de backend, API, datos ni tokens.

**Independent Test**: abrir Perfil en web y móvil y comprobar identidad + pestañas en orden
**Notificaciones** / **Perfil**; con no leídas se abre **Notificaciones** y el icono de Perfil muestra el
número, sin no leídas se abre **Perfil** y no muestra número; abrir la pestaña no marca leídas; marcar
un aviso o **Marcar todas como leídas** baja el número y lo hace desaparecer en cero; `/notifications`
y un toque push abren **Notificaciones**; Movimientos, Inicio móvil y barra superior web no muestran
accesos a notificaciones.

**Base**: complementa la Fase 9 (US7) y no renumera tareas anteriores (T001–T237 quedan como están).
Tareas de la enmienda: T238–T250. Referencias: `specs/004-registro-gastos-ingresos/plan.md`
(Enmienda 2026-12-22), `data-model.md` (Perfil/notificaciones/filtros), `contracts/movement-wizard.md`
§13, `research.md` R42–R46 y `quickstart.md` escenario 9.

### Copy compartido y regeneración (US7)

- [X] T238 [P] [US7] Añadir a `shared/i18n/es.json` y `shared/i18n/en.json` las claves es/en completas `profile.tabs.notifications` (`Notificaciones`/`Notifications`), `profile.tabs.profile` (`Perfil`/`Profile`) y `finance.notifications.badge` (`{count} notificaciones sin leer`/`{count} unread notifications` y singular si aplica); ejecutar `node scripts/generate-shared.mjs` para regenerar `frontend-web/lib/i18n/messages.generated.ts` y `frontend-mobile/lib/i18n/messages.generated.ts`, y comprobar `node scripts/check-shared.mjs` (FR-046, FR-061, SC-014).

### Web: bandeja reutilizable y contador compartido (US7)

- [X] T239 [P] [US7] En `frontend-web/components/finance/NotificationInbox.tsx`, extraer la bandeja y acciones actuales de `frontend-web/app/(app)/notifications/page.tsx` (contador de no leídas, avisos locales pendientes/huérfanos, acciones por aviso, **Marcar todas como leídas**, estados de carga/vacío/error con reintento y live regions), aceptando props para ocultar el `Page`/encabezado y notificar cambios de no leídas; en `frontend-web/lib/finance/notification-events.ts` (o módulo equivalente) exponer un evento/`subscribe` para invalidar el contador tras `markRead`, `markAll`, `discard` o sincronización; en `frontend-web/hooks/useNotificationUnread.ts` combinar `api.listNotifications().unread_count` con `useOfflineSync().pending/orphans`, escuchar el evento y `window.focus`, y tolerar errores sin romper la navegación. Extraer también un componente `frontend-web/components/navigation/ProfileNavBadge.tsx` (o lógica compartida) con badge numérico y nombre accesible usando `finance.notifications.badge` y tokens existentes (FR-046, SC-014; depende de T238).
- [X] T240 [US7] En `frontend-web/app/(app)/profile/page.tsx`, conservar el bloque de identidad (avatar, nombre, email y rol) y renderizar debajo el componente `Tabs` existente con las pestañas en orden **Notificaciones** (`profile.tabs.notifications`) y **Perfil** (`profile.tabs.profile`), con `activeId`, `onChange` y etiqueta accesible; en **Notificaciones** montar `NotificationInbox` y en **Perfil** los botones actuales **Editar perfil**, **Editar avatar**, **Ajustes** y **Cerrar sesión** con sus diálogos/flujos. Leer el parámetro `?tab=notifications` (con el manejo de `searchParams`/`Suspense` que requiera Next 15) para abrir **Notificaciones** cuando se llega desde `/notifications` o push; sin parámetro elegir **Notificaciones** si `useNotificationUnread()` es `> 0` y **Perfil** si es `0`. Abrir la pestaña **Notificaciones** no debe llamar a `markNotificationRead`/`markAllNotificationsRead` (FR-046, FR-061, SC-014; depende de T239).
- [X] T241 [P] [US7] En `frontend-web/app/(app)/notifications/page.tsx`, convertir la ruta en redirección a `/profile?tab=notifications` (cliente o servidor) conservando enlaces existentes; no renderizar una bandeja duplicada ni la campana (FR-046, SC-014; depende de T240).
- [X] T242 [P] [US7] En `frontend-web/components/navigation/TopAppBar.tsx` retirar `NotificationBell`; retirar `frontend-web/components/navigation/NotificationBell.tsx` si queda sin uso; en `Sidebar.tsx`, `NavigationRail.tsx` y `BottomNavigation.tsx` mostrar en el ítem **Perfil** (`/profile`) el badge numérico con `useNotificationUnread`/`ProfileNavBadge` cuando `> 0`, con nombre accesible que incluya la cantidad y sin mostrar `0`; conservar touch ≥ 44, foco visible y `aria-current`. (FR-046, SC-014; depende de T239).
- [X] T243 [P] [US7] En `frontend-web/app/(app)/movements/page.tsx` retirar la sección/aviso de notificaciones y cualquier enlace a `/notifications` (incluido el aviso de huérfanos si enlaza allí), conservando la barra de pendientes/cola offline sin acceso a notificaciones; verificar que no hay otro acceso fuera de Perfil (FR-046, SC-014).

### Móvil: bandeja reutilizable, pestañas y contador (US7)

- [X] T244 [P] [US7] En `frontend-mobile/components/finance/NotificationInbox.tsx`, extraer la bandeja y acciones actuales de `frontend-mobile/app/(app)/notifications.tsx` (contador, pendientes/huérfanos, acciones, **Marcar todas como leídas**, carga/vacío/error con reintento, live regions y `useOfflineSync`), sin el `Page`/`onBack`; en `frontend-mobile/lib/finance/notification-events.ts` (o equivalente) exponer un emisor/suscripción para invalidar el contador tras marcar leídas, descartar o sincronizar; actualizar `frontend-mobile/hooks/useNotificationUnread.ts` para combinar `unread_count` + `pending` + `orphans`, refrescar por evento/foco y mantener el número solo cuando `> 0` (FR-046, SC-014; depende de T238).
- [X] T245 [US7] En `frontend-mobile/app/(app)/(tabs)/profile.tsx`, conservar el bloque de identidad (avatar, nombre, email y rol) y renderizar debajo `Tabs` (UI existente) con las pestañas en orden **Notificaciones** y **Perfil**; en **Notificaciones** montar `NotificationInbox` y en **Perfil** los botones actuales **Editar perfil**, **Editar avatar**, **Ajustes** y **Cerrar sesión** con su `Dialog` de cierre de sesión. Leer el parámetro `tab=notifications` (`useLocalSearchParams`) para abrir **Notificaciones** al llegar desde `/notifications` o push; sin parámetro abrir **Notificaciones** si `useNotificationUnread() > 0` y **Perfil** si es `0`; abrir la pestaña no debe marcar avisos como leídos (FR-046, FR-061, SC-014; depende de T244).
- [X] T246 [P] [US7] En `frontend-mobile/app/(app)/notifications.tsx`, convertir la pantalla en redirección a `/profile?tab=notifications` sin bandeja duplicada; en `frontend-mobile/app/(app)/_layout.tsx`, cambiar el manejador de toque push para que cualquier notificación (incluidos avisos de movimiento) abra `/profile?tab=notifications`; en `frontend-mobile/components/navigation/BottomTabs.tsx`, mostrar en la pestaña `profile` el número de no leídas con `useNotificationUnread` cuando `> 0`, con `tabBarAccessibilityLabel`/nombre accesible que incluya la cantidad y sin mostrar `0`, conservando tokens y touch ≥ 44 (FR-046, SC-014; depende de T244).
- [X] T247 [P] [US7] En `frontend-mobile/app/(app)/(tabs)/index.tsx`, retirar la fila **Notificaciones** (`notificationsRow`, botón y badge/campana asociados) y el uso de `useNotificationUnread` en Home; en `frontend-mobile/app/(app)/(tabs)/movements.tsx`, retirar el botón **Notificaciones** y el acceso a notificaciones para huérfanos, conservando el estado de pendientes/sincronización sin enlazar a notificaciones (FR-046, SC-014).

### Pruebas de la enmienda

- [X] T248 [P] [US7] Actualizar `frontend-web/__tests__/notifications.test.tsx`, `frontend-web/__tests__/navigation.test.tsx` y añadir pruebas de Perfil (p. ej. `frontend-web/__tests__/profile-tabs.test.tsx`): Perfil muestra identidad + pestañas en orden; pestaña inicial **Notificaciones** con no leídas (servidor/local) y **Perfil** sin ellas; `?tab=notifications` fuerza **Notificaciones**; abrir la pestaña no llama a marcar leídas; marcar aviso o todas baja/oculta el badge del icono de Perfil; `/notifications` redirige a Perfil; `TopAppBar` sin campana; Movimientos sin acceso a notificaciones; `jest-axe` sin violaciones (FR-046, FR-061, SC-014; depende de T240–T243).
- [X] T249 [P] [US7] Actualizar `frontend-mobile/__tests__/notifications.test.tsx`, `frontend-mobile/__tests__/navigation.test.tsx` y añadir pruebas de Perfil (p. ej. `frontend-mobile/__tests__/profile-tabs.test.tsx`): paridad de identidad + pestañas, pestaña inicial según no leídas, `tab=notifications`, abrir pestaña no marca leídas, badge numérico accesible en `BottomTabs` que baja y desaparece en cero, `/notifications` y toque push redirigen a `/profile?tab=notifications`, Home y Movimientos sin accesos a notificaciones, estado offline con pendientes/huérfanos en el contador (FR-046, FR-061, SC-014; depende de T245–T247).
- [X] T250 [US7] Actualizar e2e web (`frontend-web/e2e/specs/finance.spec.ts`, `responsive.spec.ts`, `a11y-keyboard.spec.ts` si aplica) y alinear documentación (`specs/004-registro-gastos-ingresos/quickstart.md`, `ux-checklist.md`): sin campana en barra superior; `/notifications`/push abren Perfil en **Notificaciones**; pestañas y badge en el icono de Perfil; marcar leídas actualiza/oculta el número; sin accesos en Movimientos; validar escenario 9 y ejecutar `check-shared`, `check-ui`, `check-contrast`, `git diff --check`, `lint`, `typecheck`, `test` en web y móvil y e2e dirigido de Movimientos/accesibilidad/responsive/Perfil. Verificación: `lint` y `typecheck` en verde en web y móvil (0 errores), web **37 suites / 272 tests**, móvil **41 suites / 275 tests**, e2e dirigido (Notificaciones en Perfil, Navegación responsive y Movimientos responsive) **33 passed**, guardas `check-shared`, `check-ui`, `check-contrast` y `git diff --check` en verde (FR-046, FR-061, SC-014; depende de T238–T249).

### Dependencias y paralelismo de la enmienda

- T238 es la base de copy para web/móvil; T239 y T244 pueden avanzar en paralelo tras T238.
- T240 depende de T239; T241 y T242 dependen de T239/T240; T243 es independiente tras T239.
- T245 depende de T244; T246 y T247 dependen de T244/T245.
- T248–T250 se escriben/ajustan en paralelo, pero su ejecución completa depende de T240–T247; T250 es la verificación final.
- **Paralelizable por archivo**: `shared/i18n/{es,en}.json` (T238), `NotificationInbox` web/móvil (T239/T244), `profile` web/móvil (T240/T245), navegación web/móvil (T242/T246), retiro de accesos web/móvil (T243/T247), pruebas web/móvil/e2e (T248–T250).
- No hay tareas de backend ni de contrato: se reutilizan las consultas/mutaciones existentes de notificaciones y la cola offline.

### Parallel Example: Enmienda 2026-12-22 (notificaciones en Perfil)

```bash
# Copy compartido y bandejas reutilizables por plataforma (archivos distintos)
Task: "shared/i18n/{es,en}.json: claves de pestañas y badge de notificaciones"
Task: "frontend-web/components/finance/NotificationInbox.tsx + hooks/useNotificationUnread.ts"
Task: "frontend-mobile/components/finance/NotificationInbox.tsx + hooks/useNotificationUnread.ts"

# Perfil y navegación en paralelo tras las bandejas
Task: "frontend-web/app/(app)/profile/page.tsx: pestañas y pestaña inicial"
Task: "frontend-mobile/app/(app)/(tabs)/profile.tsx: pestañas y pestaña inicial"
Task: "frontend-web/components/navigation/{TopAppBar,Sidebar,NavigationRail,BottomNavigation}.tsx"
Task: "frontend-mobile/components/navigation/BottomTabs.tsx + app/(app)/_layout.tsx"

# Pruebas de paridad y verificación
Task: "frontend-web/__tests__/{notifications,navigation,profile-tabs}.test.tsx"
Task: "frontend-mobile/__tests__/{notifications,navigation,profile-tabs}.test.tsx"
```

### Implementation Strategy (enmienda 2026-12-22)

1. **MVP de la enmienda**: T238–T245 (copy, bandejas reutilizables, Perfil con pestañas y pestaña
   inicial) para que las notificaciones vivan en Perfil en ambas plataformas; validar manualmente
   Perfil y la bandeja.
2. **Navegación y accesos**: T242–T243 y T246–T247 para el badge del icono de Perfil, el retiro de
   accesos duplicados y las redirecciones de `/notifications`/push; validar la navegación completa.
3. **Calidad**: T248–T250 (pruebas, e2e, documentación y guardas); no desplegar hasta que
   `lint`, `typecheck`, suites, e2e dirigido y guardas queden en verde.

---

## Phase 20: Enmienda 2026-12-22 — Home sin botones retirados y orden de pestañas de Perfil (FR-043, FR-061, SC-014, SC-015)

**Goal**: retirar de Home (web y móvil) los botones **Ver familia**, **Editar perfil** y **Abrir ajustes**,
manteniendo esos destinos accesibles desde la navegación principal y la pestaña **Perfil**; y mostrar en
Perfil las pestañas en orden **Perfil** y luego **Notificaciones** sin alterar la pestaña inicial. Sin
cambios de backend, API, datos, dependencias ni tokens.

**Independent Test**: abrir Home en web y móvil y comprobar que no aparecen **Ver familia**, **Editar
perfil** ni **Abrir ajustes**, mientras siguen visibles el resumen, la tarjeta de familia y el checklist,
y que familia/perfil/ajustes se alcanzan desde la navegación o **Perfil**; abrir Perfil en web y móvil y
comprobar el orden **Perfil** / **Notificaciones**, que con no leídas se abre **Notificaciones**, sin no
leídas se abre **Perfil**, y que `?tab=notifications` sigue abriendo **Notificaciones**.

**Base**: complementa las fases 9 y 19 sin renumerar tareas anteriores (T001–T250 quedan como están).
Tareas de la enmienda: T251–T257. Referencias: `specs/004-registro-gastos-ingresos/plan.md`
(Enmienda 2026-12-22 y Fase K), `spec.md` (FR-043, FR-061, SC-014, SC-015), `research.md` R42, R44, R47
y R48, `data-model.md` (Perfil, notificaciones y filtros), `contracts/movement-wizard.md` §13 y Home, y
`quickstart.md` escenarios 7 y 9.

### Web y móvil: retiro de botones de Home (US5)

- [X] T251 [P] [US5] En `frontend-web/app/(app)/page.tsx`, retirar el bloque de botones **Ver familia**, **Editar perfil** y **Abrir ajustes** (`dashboard.membersCta`, `dashboard.profileCta`, `dashboard.settingsCta`) y cualquier import o handler asociado a `/family/members`, `/profile/edit` y `/settings` que quede sin uso; conservar tarjeta de familia, checklist (incluido el CTA **Invitar integrante** cuando hay invitación pendiente y es admin), `MonthSummary` y estados de carga/error. En `frontend-web/__tests__/flows.test.tsx`, comprobar que Home no muestra esos tres botones y que sí conserva resumen, familia y checklist; comprobar que los destinos siguen disponibles desde la navegación o **Perfil** (FR-043, SC-015).
- [X] T252 [P] [US5] En `frontend-mobile/app/(app)/(tabs)/index.tsx`, retirar los tres botones **Ver familia**, **Editar perfil** y **Abrir ajustes** (`dashboard.membersCta`, `dashboard.profileCta`, `dashboard.settingsCta`) y sus `router.push` a `/family/members`, `/profile/edit` y `/settings`; conservar `HomeSummaryCard`, tarjeta de familia y checklist con su CTA de invitación. En `frontend-mobile/__tests__/flows.test.tsx`, comprobar la ausencia de los tres botones en Home y que el resumen, la familia y el checklist siguen renderizando (FR-043, SC-015).

### Web y móvil: orden de pestañas de Perfil (US7)

- [X] T253 [P] [US7] En `frontend-web/app/(app)/profile/page.tsx`, cambiar el orden de las pestañas a **Perfil** (`profile.tabs.profile`) y luego **Notificaciones** (`profile.tabs.notifications`), conservando la lógica de `activeTab` sin cambios (con no leídas o `?tab=notifications` abre **Notificaciones**; sin no leídas abre **Perfil**). En `frontend-web/__tests__/profile-tabs.test.tsx`, verificar el orden de `getAllByRole("tab")`, mantener las pruebas de pestaña inicial, `?tab=notifications`, no marcar leídas al abrir y acciones de **Perfil** (FR-061, SC-014).
- [X] T254 [P] [US7] En `frontend-mobile/app/(app)/(tabs)/profile.tsx`, cambiar el orden de las pestañas a **Perfil** y luego **Notificaciones**, conservando la selección inicial actual (`tab=notifications` o no leídas → **Notificaciones**; sin no leídas → **Perfil**). En `frontend-mobile/__tests__/profile-tabs.test.tsx`, verificar el orden de las pestañas y mantener las pruebas de pestaña inicial, `tab=notifications`, no marcar leídas al abrir y acciones de **Perfil** (FR-061, SC-014).

### E2E, documentación y verificación (US5/US7)

- [X] T255 [P] [US5] Actualizar los e2e web: en `frontend-web/e2e/specs/a11y-axe.spec.ts` (test **Inicio**) comprobar que no aparecen **Ver familia**, **Editar perfil** ni **Abrir ajustes** y que el resumen/familia/checklist siguen visibles; en el test **Notificaciones en Perfil** comprobar el orden **Perfil** / **Notificaciones** además de la pestaña seleccionada; revisar `frontend-web/e2e/specs/finance.spec.ts` y `responsive.spec.ts` para retirar expectativas obsoletas de Home si las hubiera y confirmar que no hay desbordes a 320 px (FR-043, FR-061, SC-014, SC-015).
- [X] T256 [P] [US7] Actualizar `specs/004-registro-gastos-ingresos/ux-checklist.md` con el veredicto de accesibilidad de los cambios (Home sin botones retirados y orden de pestañas **Perfil** / **Notificaciones** sin alterar la pestaña inicial) y comprobar que `quickstart.md` escenarios 7 y 9, `contracts/movement-wizard.md` §13 y `data-model.md` reflejan ambas clarificaciones (FR-043, FR-061, SC-014, SC-015).
- [X] T257 [US5] Verificar la enmienda: guardas (`check-shared`, `check-ui`, `check-contrast`, `git diff --check`), `lint`, `typecheck` y `test` en web y móvil, y e2e dirigido de Inicio/Accesibilidad/Notificaciones en Perfil/responsive; registrar resultados en `specs/004-registro-gastos-ingresos/tasks.md` y marcar T251–T257 como completadas (FR-043, FR-061, SC-014, SC-015; depende de T251–T256).

### Dependencias y paralelismo de la enmienda

- T251, T252, T253 y T254 tocan archivos distintos y pueden ejecutarse en paralelo.
- T255 depende de T251–T254; T256 es documentación independiente tras confirmar el alcance; T257 es la verificación final y depende de T251–T256.
- **Paralelizable por archivo**: `frontend-web/app/(app)/page.tsx` + `frontend-web/__tests__/flows.test.tsx` (T251), `frontend-mobile/app/(app)/(tabs)/index.tsx` + `frontend-mobile/__tests__/flows.test.tsx` (T252), `frontend-web/app/(app)/profile/page.tsx` + `frontend-web/__tests__/profile-tabs.test.tsx` (T253), `frontend-mobile/app/(app)/(tabs)/profile.tsx` + `frontend-mobile/__tests__/profile-tabs.test.tsx` (T254), e2e (T255), documentación (T256).
- No hay tareas de backend, contrato ni i18n: los textos retirados dejan de renderizarse y no se eliminan claves compartidas para no romper pruebas ni traducciones existentes.

### Parallel Example: Enmienda 2026-12-22 (Home limpio y orden de pestañas)

```bash
# Home web y móvil (archivos distintos)
Task: "frontend-web/app/(app)/page.tsx + frontend-web/__tests__/flows.test.tsx: retirar botones de Home"
Task: "frontend-mobile/app/(app)/(tabs)/index.tsx + frontend-mobile/__tests__/flows.test.tsx: retirar botones de Home"

# Perfil web y móvil (archivos distintos)
Task: "frontend-web/app/(app)/profile/page.tsx + frontend-web/__tests__/profile-tabs.test.tsx: orden Perfil / Notificaciones"
Task: "frontend-mobile/app/(app)/(tabs)/profile.tsx + frontend-mobile/__tests__/profile-tabs.test.tsx: orden Perfil / Notificaciones"

# E2E y documentación
Task: "frontend-web/e2e/specs/a11y-axe.spec.ts: Home sin botones y orden de pestañas"
Task: "specs/004-registro-gastos-ingresos/ux-checklist.md: veredicto de accesibilidad"
```

### Implementation Strategy (enmienda 2026-12-22, Home y pestañas)

1. **MVP de la enmienda**: T251–T254 (Home limpio y orden de pestañas en web y móvil) para cumplir
   FR-043/FR-061/SC-014/SC-015 en paridad.
2. **Pruebas y documentación**: T255–T256 (e2e y `ux-checklist.md`).
3. **Calidad**: T257 (guardas, lint, typecheck, suites, e2e dirigido y registro de resultados); no
   cerrar hasta que todo quede en verde.

**Resultado de verificación de la Fase 20 (2026-12-22)**:

- Guardas: `check-shared` (sincronizado), `check-ui` (149 archivos), `check-contrast` (38 pares) y `git diff --check` en verde.
- Web: `pnpm run lint` sin errores ni warnings, `pnpm run typecheck` correcto y `pnpm test --runInBand` → **37 suites, 273 tests passed**.
- Móvil: `pnpm run lint` sin errores (24 warnings preexistentes), `pnpm run typecheck` correcto y `pnpm test --runInBand` → **41 suites, 276 tests passed** (validación por RNTL; sin `adb`/emulador).
- E2E dirigido: `pnpm test:e2e --grep "Inicio|Notificaciones en Perfil|Navegación responsive|Ajustes y Perfil"` → **14 passed** (Home sin botones retirados, orden **Perfil** / **Notificaciones**, a11y y responsive).
- Documentación: `ux-checklist.md` actualizado con el orden de pestañas y el retiro de botones de Home; `quickstart.md`, `contracts/movement-wizard.md`, `data-model.md`, `research.md` y `plan.md` alineados.

---

## Phase 21: Enmienda 2026-12-22 — Ajustes: edición en modal y acciones compactas (FR-031, FR-033, FR-059, SC-012)

**Goal**: en el listado de **Ajustes** (web y móvil), reducir visualmente los botones **Editar** y
**Eliminar** de cada fila manteniendo un área táctil ≥ 44; hacer que **Editar** abra un modal con
nombre, icono y color de la categoría; y conservar **Eliminar** como borrado lógico de la categoría que
retira la fila de **Ajustes** y del wizard sin ocultar ni modificar los movimientos históricos. Sin
cambios de backend, API, datos, dependencias ni tokens.

**Independent Test**: como administrador, abrir **Ajustes** en web y móvil, comprobar que cada fila
muestra botones compactos **Editar**/**Eliminar** con nombre accesible y touch ≥ 44; pulsar **Editar**,
ver el modal con nombre, icono y color actuales, cambiar los tres valores, guardar y comprobar fila y
cuadrícula actualizadas y movimientos intactos; cancelar sin cambios; pulsar **Eliminar**, confirmar y
comprobar que la categoría desaparece de **Ajustes** y del wizard mientras sus movimientos siguen
visibles en Movimientos y en los totales.

**Base**: complementa las fases 9, 19 y 20 sin renumerar tareas anteriores (T001–T257 quedan como están).
Tareas de la enmienda: T258–T263. Referencias: `specs/004-registro-gastos-ingresos/plan.md`
(Enmienda 2026-12-22 — Ajustes y Fase L), `spec.md` (FR-031, FR-033, FR-059, SC-012), `research.md`
R34/R35/R38 y R49–R52, `data-model.md` (Catálogo en el paso 1, Nueva categoría y Ajustes) y
`contracts/movement-wizard.md` §9/§11, y `quickstart.md` escenarios 6 y 13.

### Copy compartido (US4)

- [X] T258 [P] [US4] Añadir a `shared/i18n/es.json` y `shared/i18n/en.json` las claves `finance.categories.edit` (**Editar**/Edit) y `finance.categories.editTitle` (**Editar categoría**/Edit category); retirar el uso de `finance.categories.rename` en la UI (mantener la clave si otras pruebas la referencian o actualizarlas); ejecutar `node scripts/generate-shared.mjs` y comprobar `node scripts/check-shared.mjs` (FR-031, FR-059, SC-012).

### Web: modal de edición y botones compactos (US4)

- [X] T259 [P] [US4] En `frontend-web/components/finance/CategoryManager.tsx` (modo `settings`) sustituir la edición inline por un modal `Dialog` titulado `finance.categories.editTitle` con `TextField` de **Nombre** (`maxLength={40}`, validación de no vacío) y los selectores `IconPicker`/`ColorPicker` existentes con los valores actuales; **Guardar** llama a `api.updateCategory(category.id, { nombre, icono, color_rol })` (icono/color del catálogo cerrado), invalida la caché, actualiza fila y cuadrícula, cierra el modal, devuelve el foco al botón **Editar** y muestra `finance.categories.updated`; **Cancelar**/cerrar/Escape no llama a la API; error con **Reintentar** dentro del modal sin cerrarlo; conservar movimientos y borrador del wizard. Reducir los botones de fila a un contenedor visual de 32 con icono de 18 dentro de un área táctil `min-h-12 min-w-12` (≥ 44), sin texto visible, con `aria-label` **Editar**/**Eliminar** (`finance.categories.edit`/`delete`). Actualizar `frontend-web/__tests__/category-manager.test.tsx`: botones **Editar**/**Eliminar** compactos y accesibles, abrir modal, valores iniciales, guardar con los tres campos, cancelar sin API, error con reintento y foco, eliminar conserva movimientos (FR-031, FR-033, FR-059, SC-012; depende de T258).
- [X] T260 [P] [US4] En `frontend-mobile/components/finance/CategoryManager.tsx` (modo `settings`) sustituir la edición inline por un `Dialog` titulado `finance.categories.editTitle` con `Field` de **Nombre** (`maxLength={40}`, validación de no vacío) y los selectores `IconPicker`/`ColorPicker` existentes con los valores actuales; **Guardar** llama a `api.updateCategory(category.id, { nombre, icono, color_rol })`, invalida la caché, actualiza fila y cuadrícula, cierra el modal, devuelve el foco al botón **Editar** y muestra `finance.categories.updated`; **Cancelar**/cerrar no llama a la API; error con **Reintentar** dentro del modal sin cerrarlo; conservar movimientos y borrador del wizard. Reducir los botones de fila a un contenedor visual circular de 32 (`spacing[8]`) con icono `iconSize.sm` (18) dentro de un `Pressable` de 48 (`touchTarget.min`) con `hitSlop`, sin texto visible, con `accessibilityLabel` **Editar**/**Eliminar**. Actualizar `frontend-mobile/__tests__/category-manager.test.tsx`: botones compactos con touch ≥ 44 y nombres accesibles, modal de edición con campos actuales, guardar/cancelar/error y conservación de movimientos (FR-031, FR-033, FR-059, SC-012; depende de T258).

### E2E, documentación y verificación (US4)

- [X] T261 [P] [US4] Actualizar `frontend-web/e2e/specs/finance.spec.ts` y `frontend-web/e2e/specs/a11y-keyboard.spec.ts`: sustituir expectativas de **Renombrar** por **Editar**; comprobar botones compactos **Editar**/**Eliminar** con nombre accesible y área táctil ≥ 44; abrir **Ajustes**, pulsar **Editar**, verificar el modal con nombre/icono/color, guardar y ver los cambios en la fila y la cuadrícula; cancelar/Escape no guarda y devuelve el foco; confirmar que **Eliminar** deja de mostrar la categoría pero sus movimientos siguen visibles en Movimientos y en los totales; comprobar que no hay desbordes a 320 px (FR-031, FR-033, FR-059, SC-012; depende de T259–T260).
- [X] T262 [P] [US4] Actualizar `specs/004-registro-gastos-ingresos/ux-checklist.md` con el veredicto de accesibilidad de los botones compactos (touch ≥ 44, nombre accesible) y del modal **Editar categoría** (foco, teclado, error, retorno de foco), y comprobar la alineación de `quickstart.md` escenarios 6 y 13, `contracts/movement-wizard.md` §9/§11 y `data-model.md` (FR-031, FR-033, FR-059, SC-012; depende de T258).
- [X] T263 [US4] Verificar la enmienda: guardas (`check-shared`, `check-ui`, `check-contrast`, `git diff --check`), `lint`, `typecheck` y `test` en web y móvil, y e2e dirigido de Categorías/Ajustes/Accesibilidad/responsive; registrar resultados en `specs/004-registro-gastos-ingresos/tasks.md` y marcar T258–T263 como completadas (FR-031, FR-033, FR-059, SC-012; depende de T258–T262).

### Dependencias y paralelismo de la enmienda

- T258 es la base de copy para web y móvil; T259 y T260 pueden ejecutarse en paralelo tras T258.
- T261 depende de T259–T260; T262 es documentación independiente tras T258; T263 es la verificación final y depende de T258–T262.
- **Paralelizable por archivo**: `shared/i18n/{es,en}.json` + artefactos (T258), `frontend-web/components/finance/CategoryManager.tsx` + `frontend-web/__tests__/category-manager.test.tsx` (T259), `frontend-mobile/components/finance/CategoryManager.tsx` + `frontend-mobile/__tests__/category-manager.test.tsx` (T260), e2e web (T261), `ux-checklist.md` (T262).
- No hay tareas de backend, contrato de API, datos ni tokens: `PATCH /categories/{id}` ya admite `nombre`, `icono` y `color_rol`, y **Eliminar** sigue usando `POST /categories/{id}/archive` sin modificar movimientos.

### Parallel Example: Enmienda 2026-12-22 (Ajustes: edición y acciones compactas)

```bash
# Copy compartido (base)
Task: "shared/i18n/{es,en}.json + node scripts/generate-shared.mjs: claves edit/editTitle"

# Modal y botones compactos por plataforma (archivos distintos)
Task: "frontend-web/components/finance/CategoryManager.tsx + __tests__/category-manager.test.tsx"
Task: "frontend-mobile/components/finance/CategoryManager.tsx + __tests__/category-manager.test.tsx"

# E2E, documentación y verificación
Task: "frontend-web/e2e/specs/{finance,a11y-keyboard}.spec.ts: modal Editar y botones compactos"
Task: "specs/004-registro-gastos-ingresos/ux-checklist.md: accesibilidad del modal y botones"
```

### Implementation Strategy (enmienda 2026-12-22, Ajustes)

1. **MVP de la enmienda**: T258–T260 (copy, modal **Editar** y botones compactos en web y móvil) para
   cumplir FR-031/FR-059/SC-012 en paridad.
2. **E2E y documentación**: T261–T262 (flujo real de edición/eliminación y checklist UX).
3. **Calidad**: T263 (guardas, lint, typecheck, suites, e2e dirigido y registro de resultados); no
   cerrar hasta que todo quede en verde.

**Resultado de verificación de la Fase 21 (2026-12-22)**:

- Copy y guardas: `shared/i18n/{es,en}.json` con `finance.categories.edit`/`editTitle`, artefactos regenerados; `check-shared` sincronizado, `check-ui` (149 archivos), `check-contrast` (38 pares) y `git diff --check` en verde.
- Web: `pnpm run lint` sin errores ni warnings, `pnpm run typecheck` correcto y `pnpm test --runInBand` → **37 suites, 275 tests passed**.
- Móvil: `pnpm run lint` sin errores (24 warnings preexistentes), `pnpm run typecheck` correcto y `pnpm test --runInBand` → **41 suites, 278 tests passed** (validación por RNTL; sin `adb`/emulador).
- E2E dirigido: `pnpm test:e2e --grep "Ajustes|Nueva categoría y Ajustes"` → **8 passed** (modal **Editar categoría** con nombre/icono/color, cancelar y devolver foco, botones compactos con touch ≥ 44, eliminación conserva movimientos visibles, a11y y 320 px).
- Documentación: `ux-checklist.md` actualizado con el modal y los botones compactos; `quickstart.md`, `contracts/movement-wizard.md`, `data-model.md`, `research.md` y `plan.md` alineados.
