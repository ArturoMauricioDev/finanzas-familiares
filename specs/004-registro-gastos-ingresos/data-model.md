# Data Model: Registro de ingresos y gastos por categorías

**Feature**: 004-registro-gastos-ingresos
**Date**: 2026-11-30

## Overview

Seis entidades nuevas en PostgreSQL. Todas pertenecen a una familia y todas las consultas se filtran
por `family_id` derivado de la membresía activa del usuario autenticado. Los montos usan
`NUMERIC(12,2)`. Las fechas de período se almacenan como `DATE`; el período (`YYYY-MM`) se deriva de
la fecha y de `APP_TIMEZONE`.

```
Family 1──* Category 1──* Product
   │            │
   │            └──* Movement *──1 User (author)
   ├──* Movement
   ├──* MonthlyClose
   ├──* Notification *──1 User
   └──* PushToken    *──1 User
```

## Entities

### Category

Clasificación del catálogo familiar.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| id | UUID (PK) | not null | Identificador |
| family_id | UUID FK -> families.id | not null, on delete cascade | Familia propietaria |
| tipo | Enum(`expense`,`income`) | not null | Tipo de movimiento |
| nombre | String(60) | not null, no vacío | Nombre visible |
| nombre_normalizado | String(60) | not null | Para unicidad y búsqueda |
| icono | String(40) | not null | Clave del catálogo cerrado de iconos |
| color_rol | String(30) | not null, default `primary` | Rol semántico de `tokens.json` |
| orden | Integer | not null, default 0 | Orden en la rejilla |
| seed_key | String(40) | nullable | Clave de semilla; única por familia |
| archived_at | DateTime(tz) | nullable | Marca de eliminación lógica (la UI la presenta como **Eliminar**); nunca se borra la fila |
| created_at | DateTime(tz) | not null, default now | |
| updated_at | DateTime(tz) | not null, default now, on update now | |

**Constraints**:
- `UNIQUE (family_id, seed_key)` parcial donde `seed_key IS NOT NULL`.
- `UNIQUE (family_id, tipo, nombre_normalizado)` para evitar duplicados por mayúsculas/acentos.
- Índice `(family_id, tipo, archived_at)` para listar el catálogo activo.
- `icono` y `color_rol` se validan contra `shared/finance/category-catalog.json`.
- Las categorías eliminadas lógicamente (`archived_at` no nulo) no se ofrecen para nuevas altas ni
  aparecen en **Ajustes**, pero siguen existiendo para los movimientos históricos. No existe una acción
  de UI **Archivar** separada: **Eliminar** aplica este borrado lógico y deja los movimientos visibles
  en Movimientos y en los totales con su nombre histórico (actualizado el 2026-12-22).

**Seed** (`seed_key`):
- Gastos: `food` (Alimentación, `utensils`), `home` (Hogar, `home`), `transport` (Transporte, `car`),
  `health` (Salud, `heart-pulse`), `education` (Educación, `book-open`), `leisure` (Ocio,
  `gamepad-2`), `services` (Servicios, `zap`), `shopping` (Compras, `shopping-bag`),
  `subscriptions` (Suscripciones, `repeat`), `pets` (Mascotas, `paw-print`).
- Ingresos: `salary` (Salario, `briefcase`), `freelance` (Freelance/Extra, `sparkles`), `sales`
  (Ventas, `tag`), `refunds` (Reembolsos, `rotate-ccw`), `gifts` (Regalos, `gift`).

La semilla nueva **no incluye «Otros»** (`other_expense`/`other_income`). Las categorías «Otros» de
familias existentes se eliminan lógicamente (`archived_at`) mediante la migración 012; no se borran
filas ni movimientos y los movimientos históricos conservan su `category_id`, nombre y totales.

### Product

Segundo nivel del catálogo, dependiente de una categoría de gasto.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| id | UUID (PK) | not null | Identificador |
| family_id | UUID FK -> families.id | not null, on delete cascade | Familia (desnormalizado para filtros) |
| category_id | UUID FK -> categories.id | not null, on delete restrict | Categoría a la que pertenece |
| nombre | String(80) | not null, no vacío | Nombre visible |
| nombre_normalizado | String(80) | not null | Unicidad por categoría |
| created_by | UUID FK -> users.id | not null | Integrante que lo creó |
| created_at | DateTime(tz) | not null, default now | |

**Constraints**:
- `UNIQUE (category_id, nombre_normalizado)`.
- Índice `(family_id, category_id)` y `(family_id, nombre_normalizado)` para búsqueda/sugerencia.
- Solo aplica a categorías `tipo = 'expense'`; el backend rechaza productos en ingresos.
- No se archiva ni elimina en esta spec.

### Movement

Registro financiero.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| id | UUID (PK) | not null | Identificador |
| family_id | UUID FK -> families.id | not null, on delete cascade | Familia |
| author_user_id | UUID FK -> users.id | not null | Autor; se toma del JWT |
| tipo | Enum(`expense`,`income`) | not null | Tipo |
| monto | Numeric(12,2) | not null, `> 0` | Monto positivo; el tipo define el signo |
| category_id | UUID FK -> categories.id | not null, on delete restrict | Categoría |
| product_id | UUID FK -> products.id | nullable, on delete restrict | Solo en gastos |
| fecha | Date | not null, `<= hoy` | Fecha del movimiento |
| nota | String(280) | nullable | Descripción libre |
| client_id | UUID | nullable | Idempotencia de la cola offline |
| created_at | DateTime(tz) | not null, default now | |
| updated_at | DateTime(tz) | not null, default now, on update now | |
| deleted_at | DateTime(tz) | nullable | Papelera/deshacer |

**Constraints**:
- `CHECK (monto > 0)`.
- `CHECK (fecha <= CURRENT_DATE)` no se puede expresar con `now()` en PostgreSQL (no es inmutable);
  la validación de fecha futura vive en el servicio y en la UI. Se puede añadir un trigger si se
  desea defensa en profundidad, pero no es obligatorio.
- `UNIQUE (family_id, client_id)` parcial donde `client_id IS NOT NULL`.
- `CHECK (tipo = 'income' AND product_id IS NULL) OR tipo = 'expense'` para impedir producto en
  ingresos (o validación equivalente en servicio).
- Índices: `(family_id, fecha DESC)`, `(family_id, category_id, fecha)`,
  `(family_id, author_user_id, fecha)`, `(family_id, product_id, fecha)`.
- Los movimientos con `deleted_at` no cuentan en totales ni se listan por defecto.

### MonthlyClose

Estado de cierre explícito de un período.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| id | UUID (PK) | not null | |
| family_id | UUID FK -> families.id | not null, on delete cascade | |
| period | String(7) | not null, `YYYY-MM` | Período cerrado |
| closed_by | UUID FK -> users.id | not null | Admin que ejecutó el cierre |
| closed_at | DateTime(tz) | not null, default now | |
| origin | Enum(`manual`) | not null, default `manual` | El cierre automático se deriva por fecha |

**Constraints**:
- `UNIQUE (family_id, period)`.
- El cierre manual solo se acepta sobre el mes anterior y dentro de la gracia.

### Notification

Aviso persistente dirigido a un integrante.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| id | UUID (PK) | not null | |
| family_id | UUID FK -> families.id | not null, on delete cascade | |
| user_id | UUID FK -> users.id | not null, on delete cascade | Destinatario |
| type | Enum(`month_close`) | not null | Tipo de aviso de servidor |
| period | String(7) | nullable | Período asociado |
| payload | JSONB | not null, default `{}` | Datos para la UI (mes, familia) |
| read_at | DateTime(tz) | nullable | Lectura |
| pushed_at | DateTime(tz) | nullable | Último push enviado |
| created_at | DateTime(tz) | not null, default now | |

**Constraints**:
- `UNIQUE (family_id, user_id, type, period)` para idempotencia del recordatorio.
- Índice `(user_id, read_at, created_at DESC)` para la bandeja y el badge.
- Los avisos de movimiento huérfano/pendiente son locales al dispositivo y se mezclan en la bandeja;
  no se persisten aquí porque el movimiento aún no existe en el servidor.

### PushToken

Token de notificación push por dispositivo.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| id | UUID (PK) | not null | |
| user_id | UUID FK -> users.id | not null, on delete cascade | |
| token | String(255) | not null, unique | Token de Expo |
| platform | Enum(`web`,`ios`,`android`) | not null | |
| created_at | DateTime(tz) | not null, default now | |
| updated_at | DateTime(tz) | not null, default now, on update now | |

**Constraints**:
- `UNIQUE (token)`; al registrar un token existente se actualiza el `user_id` y `updated_at`.
- `DELETE /notifications/push-tokens/{token}` al cerrar sesión o desinstalar.

## Period and editability rules

```text
period(fecha) = YYYY-MM en APP_TIMEZONE
current       = period(hoy)
previous      = period(hoy - 1 mes)

editable(period) =
  period == current
  OR (period == previous AND day_of_month(hoy) <= 7 AND NOT exists MonthlyClose(period))

can_close(period) =
  es admin AND period == previous AND day_of_month(hoy) <= 7
  AND NOT exists MonthlyClose(period)
```

- El backend calcula `editable` para cada operación de escritura; la UI solo lo refleja.
- Cualquier escritura sobre un período no editable responde `409 {code: "period_closed"}`.
- La fecha destino al editar también debe ser editable; mover un movimiento a un período cerrado se
  rechaza.

## Permission matrix

| Acción | Admin | Member |
|--------|:-----:|:------:|
| Ver movimientos de la familia | ✅ | ❌ (solo propios) |
| Ver totales consolidados | ✅ | ✅ (agregados) |
| Crear movimiento | ✅ | ✅ |
| Editar/borrar movimiento propio | ✅ | ✅ (si el período es editable) |
| Editar/borrar movimiento ajeno | ✅ | ❌ |
| Crear/editar/eliminar lógicamente categoría | ✅ | ❌ |
| Crear producto al vuelo | ✅ | ✅ |
| Cerrar mes | ✅ | ❌ |
| Recibir avisos de cierre / push | ✅ | ❌ |
| Ver bandeja de notificaciones | ✅ | ✅ (solo las propias) |

## State transitions

### Movement

```text
(alta) ──> active ──delete──> deleted ──restore──> active
```

- `deleted` queda fuera de listas y totales por defecto.
- `restore` solo si el período del movimiento sigue siendo editable.
- `active` no cambia de familia ni de autor.

### Category

```text
active ──delete (logical, archived_at)──> deleted
```

- `deleted` (`archived_at` no nulo) no se ofrece en el alta ni aparece en **Ajustes**; los movimientos
  existentes siguen visibles en Movimientos y la conservan con nombre y totales.
- La UI llama **Eliminar** a esta transición (no existe **Archivar** en la UI); el backend reutiliza
  `POST /categories/{id}/archive` como operación de borrado lógico.
- No hay restauración/desarchivado en esta spec (se puede añadir después sin migración).

### MonthlyClose

```text
(no existe) ──close (admin)──> closed
```

- El cierre por fecha no crea fila; `is_editable` se calcula.
- Un segundo cierre manual del mismo período es idempotente (no error visible).

## Wizard de movimiento (estado de UI, no persistido)

La enmienda 2026-12-17 **no añade entidades, columnas ni migraciones**. El asistente de alta/edición es
estado de cliente en `MovementForm` y no viaja al backend: la API sigue recibiendo el movimiento
completo (`tipo`, `monto`, `category_id`, `product_id`, `fecha`, `nota`, `client_id`) en un único
`POST`/`PATCH`.

```text
step 1 (categorías) ──tap categoría──> step 2 (fecha · producto · descripción)
        ^                                   │
        └──────────── Atrás ────────────────┤
                                            │ Continuar (fecha válida y categoría)
                                            v
                                   step 3 (monto =/✓) ──✓──> POST /movements | PATCH /movements/{id}
                                                                  (o cola offline si es alta sin red)
```

| Estado de UI | Tipo | Regla |
|--------------|------|-------|
| `step` | `1 \| 2 \| 3` | Local, sin URL ni persistencia. En edición arranca en 1 con la categoría actual. |
| `tipo` | `expense \| income` | Persiste entre pasos; cambiarlo limpia `category_id` y no avanza. |
| `categoryId` | UUID \| null | Obligatorio para pasar al paso 3 (FR-003, FR-004). |
| `fecha` | `YYYY-MM-DD` | Primer campo del paso 2; futuro bloqueado (FR-009). |
| `producto` | texto libre \| null | Solo gastos; segundo campo del paso 2 (FR-010). |
| `descripcion` | texto \| null | Tercer campo del paso 2; plegada por defecto y enviada aunque esté plegada (FR-011). |
| `descripcionExpandida` | booleano | Local, por defecto `false` en alta y en edición con texto. |
| `expression` | `string` | Paso 3; `=` resuelve y `✓` guarda (FR-005). |

- El estado del wizard se descarta al salir; solo la cola offline existente persiste altas pendientes.
- Con `readOnly` (mes cerrado u offline en edición) el wizard se recorre para revisar, pero no escribe.
- Los sonidos (FR-054) no forman parte del modelo: son efectos de interfaz con guarda de primer plano y
  modo silencio.

### Catálogo en el paso 1, Nueva categoría y Ajustes (enmiendas 2026-12-18 y 2026-12-21)

| Estado de UI | Tipo | Regla |
|--------------|------|-------|
| `categoryScreen` | `"create" \| "settings" \| null` | Local; abre la pantalla de alta o **Ajustes** dentro del wizard sin cambiar `step` ni el borrador. |
| `categoryScreenTipo` | `expense \| income` | Tipo local de la pantalla abierta; se inicializa con el `tipo` activo del paso 1. Cambiarlo dentro de la pantalla no altera el `tipo` activo del wizard al cerrar. |
| `categories` | `Category[]` | Revalidada tras crear/editar/eliminar lógicamente con `invalidateCategories(userId)` y `refreshCategories`; incluye solo activas o se filtra `archived_at === null` para **Ajustes**. |
| `categoryGrid` | UI | Cada tarjeta muestra exactamente dos líneas centradas: icono en línea 1 y nombre en línea 2; el nombre se trunca con elipsis en esa línea y conserva el nombre completo accesible (`title`/`accessibilityLabel`). Sin más contenido. |
| Botones del paso 1 | UI | Al final del listado, fuera de la rejilla, **Nueva categoría** y **Ajustes**; visibles solo para administradores y ocultos en `readOnly`. No existe tarjeta **Nueva categoría** ni «Otros» dentro de la rejilla. |
| Pantalla `Nueva categoría` | UI | Contiene solo la sección de tipo de movimiento y la tarjeta de nombre, icono y color con guardar/cancelar/cerrar; sin listado ni acciones de editar/eliminar/archivar ni alta duplicada. Al crear: `POST /categories`, refresco, cierre y vuelta al paso 1 con borrador y tipo activos intactos. |
| Pantalla `Ajustes` | UI | Contiene la sección de tipo de movimiento y el listado de categorías activas de ese tipo. Cada categoría ocupa una fila: icono, bloque de texto de dos líneas (título y cantidad de productos desde `product_count`) y botones compactos de icono **Editar** (`Pencil`) y **Eliminar** (`Trash2`), con contenedor visual 32/icono 18 y área táctil 48. Sin **Archivar** ni **Nueva categoría** en el listado. |
| `editCategory` / `editForm` | UI | `Category` seleccionada y campos locales de edición (`nombre`, `icono`, `color_rol`) en el modal **Editar categoría**; se inicializan con los valores actuales. Guardar llama a `PATCH /categories/{id}` con los tres campos; cancelar/cerrar descarta sin API. Error local en el modal con reintento. |
| `Editar` | Acción | Abre el modal **Editar categoría** en web y móvil con nombre, icono y color; al guardar invalida/refresca la caché, actualiza la fila y la cuadrícula y conserva los movimientos históricos; devuelve el foco al botón **Editar**. |
| `Eliminar` | Acción | Confirmación dentro de la pantalla que nombra la categoría y explica que el histórico se conserva; llama al borrado lógico existente (`POST /categories/{id}/archive` → `archived_at`), invalida/refresca el catálogo y retira la categoría de **Ajustes** y del wizard; los movimientos no se modifican y siguen visibles en Movimientos y en los totales con su nombre histórico. |
| `categoryScreen` contenedor | UI | Panel modal limitado a la altura visible con cuerpo desplazable y adaptación al teclado (web: `max-height` + scroll; móvil: `KeyboardAvoidingView` + `ScrollView`); título y cierre permanecen visibles. Aplica a ambas pantallas. |

Las pantallas reutilizan `CategoryManager`/`CategoryManagerDialog` y las operaciones existentes
`POST /categories`, `PATCH /categories/{id}` y `POST /categories/{id}/archive` (como borrado lógico);
no añaden estado persistido ni endpoints. El panel acota su altura y desplaza el contenido para que
tipo, nombre, selector de icono, listado, acciones y cierre sigan siendo alcanzables en pantallas
pequeñas o con el teclado abierto. Un miembro no ve los botones **Nueva categoría** ni **Ajustes** y,
si entra a `/movements/categories`, ve el estado `adminOnly`.

### Perfil, notificaciones y filtros (enmienda 2026-12-22)

La enmienda **no añade entidades, columnas ni migraciones**. Las pestañas de Perfil, el contador del
icono de Perfil y la sección plegable de filtros son estado de UI y navegación; la bandeja sigue
leyendo `Notification` del servidor y los avisos locales de la cola offline.

| Estado de UI | Tipo | Regla |
|--------------|------|-------|
| `profileTab` | `"notifications" \| "profile"` | Local a la pantalla Perfil. Las pestañas se muestran en orden **Perfil** y luego **Notificaciones**. Sin destino explícito arranca en `"notifications"` si hay no leídas (servidor + pendientes locales) y en `"profile"` si no hay ninguna; el orden visual no altera la selección inicial. `/notifications` o un toque push fijan `"notifications"`. |
| `unreadCount` | número ≥ 0 | Derivado de la misma fuente que la bandeja: `serverUnread + pendientesLocales + huérfanos`. Se muestra en el icono de Perfil (nav web y pestaña móvil) solo si es `> 0`; baja al marcar como leídas y desaparece en cero. Un fallo de consulta no bloquea la navegación ni Perfil. |
| `filtersOpen` | booleano | Local a Movimientos; `false` por defecto. El botón **Filtros** lo alterna y expone `expanded`/`aria-expanded`. |
| `filters` / `search` | estado existente | Viven fuera de la sección plegable; ocultarla no los limpia y el historial sigue filtrado. |
| `hasActiveFilters` | booleano | Derivado de los filtros/búsqueda aplicados; si `filtersOpen === false` y es verdadero, el botón muestra indicador visual y accesible de filtros activos. |
| `markAllRead`/`markRead` | Acción | Solo se ejecutan por acción explícita del usuario (abrir un aviso o **Marcar todas como leídas**); abrir la pestaña **Notificaciones** no marca nada. |
| `homeShortcuts` | UI (retirado) | Home (web y móvil) no renderiza los botones **Ver familia**, **Editar perfil** ni **Abrir ajustes** (`dashboard.membersCta`, `dashboard.profileCta`, `dashboard.settingsCta`); esos destinos quedan en la navegación principal y en la pestaña **Perfil**. No hay estado persistido ni cambios de API. |

Los avisos de movimiento pendiente/huérfano siguen siendo locales al dispositivo y se mezclan en la
bandeja y en el contador; no se persisten en `Notification`.

## Validation rules (from spec)

- Monto `> 0` y `<= 9 999 999 999.99` por `NUMERIC(12,2)`; sin límite explícito adicional (FR-007,
  SC-002).
- Fecha `<= hoy`; el futuro se rechaza (FR-009).
- Categoría activa y del mismo `tipo` que el movimiento (FR-003, FR-032).
- Producto de la misma categoría y solo en gastos (FR-010, FR-034).
- Nota `<= 280` caracteres (límite de UI/almacenamiento, no de la spec).
- Semilla idempotente por `seed_key`, sin `other_expense`/`other_income` (FR-030); «Otros» existentes
  se eliminan lógicamente (`archived_at`) y conservan histórico.
- Producto normalizado único por categoría (FR-035).
- Un miembro solo opera sobre sus movimientos (FR-024).
- Solo admin gestiona el catálogo y el cierre (FR-031, FR-027); los botones **Nueva categoría** y
  **Ajustes** solo aparecen a administradores (FR-058/FR-059).
- Cada tarjeta de categoría del paso 1 tiene exactamente dos líneas centradas (icono y nombre); el
  nombre se trunca en la segunda línea conservando el nombre completo accesible (FR-003/SC-012).
- La pantalla de **Nueva categoría** solo muestra tipo, nombre, icono y color, sin listado (FR-059).
- **Ajustes** muestra solo categorías activas, una por fila, con icono, título y cantidad de productos
  en dos líneas de texto y botones compactos de icono **Editar**/**Eliminar** (contenedor visual 32,
  icono 18, área táctil 48, nombre accesible) (FR-031/FR-059/SC-012).
- **Editar** abre un modal con nombre, icono y color y guarda con `PATCH /categories/{id}` (ya admite
  `nombre`, `icono` y `color_rol`); conserva movimientos históricos y el borrador del wizard
  (FR-031/FR-059/SC-012).
- **Eliminar** aplica borrado lógico a la categoría y la retira del wizard y de **Ajustes**; los
  movimientos no se modifican y siguen visibles en Movimientos y en los totales con su nombre histórico;
  no existe acción **Archivar** (FR-031/FR-033/FR-059).
- Ambas pantallas permanecen dentro del área visible con desplazamiento interno y se adaptan al teclado
  (FR-059/SC-012).
- Las escrituras fuera de la ventana se rechazan aunque no vengan de la UI (FR-026).

## Indexes summary

| Table | Index |
|-------|-------|
| categories | `(family_id, tipo, archived_at)`, unique `(family_id, tipo, nombre_normalizado)`, unique partial `(family_id, seed_key)` |
| products | unique `(category_id, nombre_normalizado)`, `(family_id, category_id)`, `(family_id, nombre_normalizado)` |
| movements | `(family_id, fecha DESC)`, `(family_id, category_id, fecha)`, `(family_id, author_user_id, fecha)`, `(family_id, product_id, fecha)`, unique partial `(family_id, client_id)` |
| monthly_closes | unique `(family_id, period)` |
| notifications | unique `(family_id, user_id, type, period)`, `(user_id, read_at, created_at DESC)` |
| push_tokens | unique `(token)`, `(user_id)` |

## Migration

`alembic/versions/008_finance_catalog_movements.py`:

1. Crear enums `movementtype`, `notificationtype`, `pushplatform` (o `VARCHAR` con `CHECK`, según el
   patrón del repo; el repo usa `Enum` de SQLAlchemy).
2. Crear tablas en orden: `categories`, `products`, `movements`, `monthly_closes`, `notifications`,
   `push_tokens`.
3. Crear índices y constraints.
4. Sembrar categorías en todas las familias activas con `INSERT ... ON CONFLICT DO NOTHING` sobre
   `(family_id, seed_key)`.
5. `downgrade`: eliminar tablas en orden inverso (sin tocar datos de familias/usuarios).

La siembra de familias nuevas se añade en `family_service.create_family` dentro de la misma
transacción que crea la familia y la membresía admin.

La enmienda 2026-12-17 (wizard y sonidos) **no requiere migración**: no hay columnas, tablas ni
constraints nuevas; todo su estado es de cliente.

### Migración de retiro de «Otros» (enmienda 2026-12-18)

`alembic/versions/012_archive_other_categories.py`:

1. `UPDATE categories SET archived_at = now() WHERE seed_key IN ('other_expense', 'other_income') AND archived_at IS NULL`.
2. No borra filas ni movimientos; los movimientos históricos conservan su categoría y totales.
3. Es idempotente: si ya está marcada con `archived_at` no cambia la fecha.
4. `downgrade`: devuelve `archived_at = NULL` para esas claves (operación de datos reversible,
   documentada; no afecta a movimientos).

La migración 008 permanece inmutable y sigue sembrando esas claves en instalaciones nuevas; la
migración 012 las elimina lógicamente inmediatamente después. La semilla de familias nuevas
(`family_service.create_family`, `category_seed.py`) ya no inserta esas dos claves.