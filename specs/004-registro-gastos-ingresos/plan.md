# Implementation Plan: Registro de ingresos y gastos por categorías

**Branch**: `004-registro-gastos-ingresos` | **Date**: 2026-11-30 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/004-registro-gastos-ingresos/spec.md`

**Enmienda 2026-12-22 (filtros plegables, notificaciones en Perfil y Home limpio)** (FR-043, FR-046,
FR-060, FR-061, SC-013, SC-014, SC-015): en Movimientos (web y móvil) todos los filtros y la búsqueda se
agrupan en una sección plegable, oculta por defecto, que se alterna con un botón de icono **Filtros** en
la fila superior; los filtros aplicados siguen activos al ocultarla y el botón indica visual y
accesiblemente cuándo hay filtros activos. Las notificaciones dejan de mostrarse en Movimientos y en
cualquier otro acceso fuera de Perfil: se retiran la fila **Notificaciones** de Inicio móvil y la campana
de la barra superior web; la bandeja y sus acciones viven en la pestaña **Notificaciones** de **Perfil**
(web y móvil), que conserva arriba avatar, nombre, email y rol y ofrece debajo las pestañas **Perfil** /
**Notificaciones**, en ese orden (**Editar perfil**, **Editar avatar**, **Ajustes**, **Cerrar sesión**
en **Perfil**). El icono de **Perfil** de la navegación muestra el número de no leídas (servidor + avisos
locales pendientes), que baja al marcar como leídas y desaparece en cero; `/notifications` y el toque en
una notificación push abren Perfil en **Notificaciones**; sin destino explícito la pestaña inicial es
**Notificaciones** si hay no leídas y **Perfil** si no hay ninguna; abrir la pestaña no marca avisos como
leídos. En Home (web y móvil) se retiran los botones **Ver familia**, **Editar perfil** y **Abrir
ajustes**; esos accesos siguen en la navegación y en **Perfil**. Sin cambios de API, datos ni tokens. Ver
la sección **Enmienda 2026-12-22 — Filtros plegables y notificaciones en Perfil** y las decisiones
R41–R48 en `research.md`.

**Enmienda 2026-12-18 (categorías en el wizard; actualizada 2026-12-21 y 2026-12-22)** (FR-003,
FR-030, FR-031, FR-033, FR-058, FR-059, SC-012): la pantalla Movimientos deja de mostrar el acceso al
gestor **Categorías** (web y móvil) y conserva el filtro por categoría del historial. El paso 1 muestra
solo tarjetas de categoría —dos líneas centradas con icono arriba y nombre abajo, truncado con elipsis y
nombre completo accesible— y, al final del listado, dos botones visibles solo para administradores:
**Nueva categoría** y **Ajustes**. **Nueva categoría** abre dentro del wizard una pantalla con la
sección de tipo de movimiento y la tarjeta de nombre, icono y color, sin listado de categorías ni
acciones de gestión; **Ajustes** abre dentro del wizard la sección de tipo de movimiento y el listado
en filas: icono, bloque de texto de dos líneas (título y cantidad de productos) y botones compactos de
icono para **Editar** y **Eliminar**. **Editar** abre un modal con nombre, icono y color de la categoría;
**Eliminar** realiza el borrado lógico de la categoría conservando los movimientos visibles en
Movimientos y en los totales con su nombre histórico, y retira la categoría del listado del wizard y de
**Ajustes**; no existe una acción separada **Archivar**. Ambas pantallas viven dentro del wizard,
conservan el borrador y el tipo activo, y son desplazables y accesibles con el teclado abierto. «Otros»
se retira de la semilla y se elimina lógicamente en familias existentes mediante una migración
idempotente. Sin cambios de API ni tokens. Ver las secciones **Enmienda 2026-12-18 — Categorías en el
wizard y retiro de «Otros»**, **Enmienda 2026-12-21 — Tarjetas de dos líneas, alta y Ajustes separados,
gestión en filas**, **Enmienda 2026-12-22 — Ajustes: edición en modal y acciones compactas** y las
decisiones R30–R40 y R49–R52 en `research.md`.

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
  el servidor. La seed de categorías se aplica a familias nuevas y existentes **sin «Otros»**; en las
  existentes «Otros» se elimina lógicamente con una migración idempotente conservando el histórico.
- **Web Next.js 15**: rutas `/movements`, `/movements/new`, `/movements/[id]`,
  `/movements/categories` y `/notifications`; entrada propia en la navegación; Home reemplaza
  "Finanzas en camino" por el resumen real. Movimientos no muestra el acceso **Categorías**; la
  gestión vive en los botones **Nueva categoría** y **Ajustes** del paso 1 del wizard.
- **Móvil Expo SDK 58**: pestaña **Movimientos**, pantallas equivalentes, cola offline en
  AsyncStorage y push con `expo-notifications`. Movimientos tampoco muestra el acceso **Categorías**;
  el paso 1 ofrece **Nueva categoría** y **Ajustes** (solo admin) con las mismas pantallas dentro del
  wizard.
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
- Categorías en el wizard (enmiendas 2026-12-18, 2026-12-21 y 2026-12-22): en el paso 1 no hay tarjeta
  **Nueva categoría**; al final del listado hay dos botones solo para administradores, **Nueva
  categoría** y **Ajustes**. **Nueva categoría** muestra tipo de movimiento + nombre/icono/color sin
  listado; **Ajustes** muestra tipo de movimiento + filas de categorías (icono, título, cantidad de
  productos y acciones compactas de icono **Editar**/**Eliminar**). **Editar** abre un modal con
  nombre, icono y color; **Eliminar** es un borrado lógico que conserva los movimientos visibles en
  Movimientos y en los totales con su nombre histórico y retira la categoría de los listados; no existe
  acción **Archivar**. Las tarjetas del paso 1 tienen dos líneas centradas (icono y nombre) con truncado
  y nombre accesible. La semilla excluye «Otros» y la migración 012 elimina lógicamente las existentes
  sin borrar filas ni movimientos. La UI reutiliza los endpoints existentes de categorías (sin cambios
  de API).
- Filtros de Movimientos (enmienda 2026-12-22): la sección con categoría, producto, integrante y
  búsqueda arranca oculta y se alterna con el botón de icono **Filtros** de la fila superior; ocultarla
  no limpia los filtros ni la búsqueda aplicados y el botón expone un indicador visual y accesible de
  filtros activos. Solo cambia el estado local de la pantalla; sin cambios de API.
- Notificaciones en Perfil (enmienda 2026-12-22): la bandeja y sus acciones viven únicamente en la
  pestaña **Notificaciones** de **Perfil** (web y móvil); Perfil conserva la identidad arriba y las
  pestañas **Perfil** / **Notificaciones**, en ese orden, debajo. Se retiran la sección de notificaciones
  de Movimientos, la fila de Inicio móvil y la campana web; `/notifications` y el toque en push abren
  Perfil con la pestaña **Notificaciones** activa. El icono de **Perfil** de la navegación muestra el
  número de no leídas (servidor + pendientes locales de la cola offline), que baja al marcar como leídas
  y desaparece en cero; abrir la pestaña no marca como leídas. Sin cambios de contrato, backend, datos ni
  tokens.
- Home limpio (enmienda 2026-12-22, FR-043/SC-015): Home (web y móvil) deja de mostrar los botones
  **Ver familia**, **Editar perfil** y **Abrir ajustes**; la familia, el perfil y los ajustes siguen
  accesibles desde la navegación principal y la pestaña **Perfil**. Se conservan el resumen financiero,
  la tarjeta de familia y el checklist con su CTA de invitación.

**Scale/Scope**: 7 historias de usuario, 61 requisitos funcionales, 14 criterios de éxito. 6 tablas
nuevas (+1 de push tokens), ~14 endpoints, 5 pantallas nuevas por plataforma y 1 entrada de
navegación. Familias de hasta 5 integrantes activos y 2 administradores (Constitución v1.3.0); hasta
300 movimientos por mes como objetivo de rendimiento. La enmienda 2026-12-17 añade 3 pasos de wizard
reutilizables, un campo multilínea plegable, un módulo de sonido y 2 sonidos cortos en móvil, sin
tablas ni endpoints nuevos. La enmienda 2026-12-18 (categorías), actualizada el 2026-12-21, añade una migración de datos idempotente
(012), retira el acceso al gestor desde Movimientos y añade dos pantallas dentro del wizard (alta y
**Ajustes**) reutilizando `CategoryManager`, `CategoryGrid` y los endpoints existentes (`POST
/categories`, `PATCH /categories/{id}` y `POST /categories/{id}/archive` como borrado lógico); sin
endpoints, tablas ni dependencias nuevas. La enmienda 2026-12-22 añade estado local de UI para la
sección plegable de filtros, las pestañas de Perfil, el contador de no leídas reutilizando las
consultas de notificaciones y cola offline existentes, y la redirección de `/notifications` y push a
Perfil; sin endpoints, tablas ni dependencias nuevas.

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

La enmienda 2026-12-18 (categorías), actualizada el 2026-12-21, también mantiene el gate en verde: la
retirada de «Otros» y la acción **Eliminar** conservan el histórico mediante borrado lógico (III,
FR-033), el backend sigue siendo la autoridad de permisos para crear/editar/eliminar (III y V), las
pantallas de alta y **Ajustes** reutilizan componentes y endpoints existentes sin dependencias ni
integraciones nuevas (II y IV), y cada cambio traza a FR-003/FR-030/FR-031/FR-033/FR-058/FR-059 y
SC-012 (VI). No hay tokens nuevos: los iconos de acciones (`Plus`, `Settings`, `Pencil`, `Trash2`) ya
pertenecen a Lucide y se usan con roles/tokens existentes (UX).

La enmienda 2026-12-22 (filtros plegables, notificaciones en Perfil y Home limpio) mantiene el gate en
verde: todos los cambios son estado y navegación de cliente sin reglas de negocio nuevas ni cambios de
API (I, III, V); reutilizan los endpoints y consultas existentes de notificaciones, cola offline y
movimientos, sin dependencias ni servicios nuevos (II, IV); y cada punto traza a
FR-043/FR-046/FR-060/FR-061 y SC-013/SC-014/SC-015 (VI). El contador del icono de Perfil, las pestañas y
la retirada de botones usan componentes, iconos y roles de token existentes con nombre accesible y touch
≥ 44 (UX).

## Key Design Decisions

| Área | Decisión | Motivo |
|------|----------|--------|
| Dinero | `NUMERIC(12,2)` + `Decimal`/`condecimal`; el tipo define el signo; monto siempre ≥ 0 | Constitución III y FR-007/FR-008; evita errores de coma flotante |
| Período y gracia | `APP_TIMEZONE` (nueva setting, default `UTC`); período `YYYY-MM`; editable si es el mes corriente, o el anterior con `hoy <= día 7` y sin `MonthlyClose` | Resuelve la ventana sin añadir zona horaria a `Family`; el backend es la autoridad |
| Cierre mensual | `MonthlyClose` por `(family_id, period)`. El cierre manual solo aplica al mes anterior dentro de la gracia y lo ejecuta un admin | FR-026–FR-029; el cierre automático se deriva por fecha |
| Categorías | `archived_at` como marca de borrado lógico (no borrado físico); la UI lo presenta como **Eliminar** y no ofrece **Archivar**. Seed con `seed_key` único por familia | FR-030–FR-033; conserva historial y permite migración idempotente |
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
| Acceso a categorías | Se retira el botón/entrada **Categorías** de Movimientos (web y móvil); se conservan el filtro por categoría (Select/chips) y el filtro por producto. La ruta `/movements/categories` queda para enlaces directos y explicación `adminOnly` | FR-058/FR-017/FR-036; la gestión se concentra en el paso 1 sin perder el filtrado del historial |
| Botones al final del paso 1 | La cuadrícula solo contiene tarjetas de categoría (sin casilla **Nueva categoría** ni **Otros**). Al final, solo para admin y si no es `readOnly`, aparecen dos botones separados: **Nueva categoría** y **Ajustes** | FR-058/FR-059/SC-012; separa alta y gestión y mantiene la jerarquía de una acción primaria |
| Pantalla **Nueva categoría** en el wizard | Pantalla/diálogo dentro del wizard con la sección de tipo de movimiento y la tarjeta de nombre, icono y color; sin listado ni acciones de editar/eliminar; al crear invalida y refresca el catálogo y vuelve al paso 1 sin perder borrador ni tipo activo | FR-059/FR-031/SC-012; reutiliza el formulario de `CategoryManager` y evita mezclar alta con gestión |
| Pantalla **Ajustes** en el wizard | Pantalla/diálogo dentro del wizard con la sección de tipo de movimiento y el listado de categorías activas del tipo; cada categoría ocupa una fila: icono, bloque de dos líneas (título y cantidad de productos) y botones compactos de icono para **Editar** y **Eliminar** (icono reducido, sin texto visible, touch ≥ 44 y nombre accesible); sin **Archivar** ni **Nueva categoría** dentro del listado | FR-059/FR-031/FR-033/SC-012; reutiliza `product_count` y endpoints existentes |
| Editar categoría en modal | **Editar** abre un modal en web y móvil con nombre, icono y color de la categoría; guarda con `PATCH /categories/{id}` (ya admite los tres campos), invalida/refresca el catálogo y actualiza fila y cuadrícula sin alterar los movimientos; cancelar/cerrar no guarda y devuelve el foco; errores dentro del modal con reintento | FR-031/FR-059/SC-012; permite editar los tres atributos sin cambios de API ni perder borrador del wizard |
| Eliminar = borrado lógico | La acción **Eliminar** (icono `Trash2`/equivalente, con confirmación que nombra la categoría) llama al borrado lógico existente (`archived_at` mediante `POST /categories/{id}/archive`); la categoría desaparece de **Ajustes** y de la rejilla del wizard; los movimientos siguen visibles en Movimientos y en los totales con su nombre histórico | FR-031/FR-033/FR-059; quita **Archivar** de la UI sin cambiar API ni perder histórico visible |
| Pantallas de categoría usables en pantalla pequeña | `Dialog` web limita altura y desplaza; `Dialog` móvil usa `KeyboardAvoidingView`, altura acotada con `useWindowDimensions` y `ScrollView` con `keyboardShouldPersistTaps="handled"`/`keyboardDismissMode="on-drag"`; título y cierre permanecen visibles | FR-059/SC-012; mantiene alcanzables tipo, nombre, iconos y listado en pantallas pequeñas |
| Retiro de «Otros» | Se quitan `other_expense`/`other_income` de la semilla (`category_seed.py` y `shared/finance/category-catalog.json`); la migración `012_archive_other_categories.py` las marca con `archived_at` (eliminación lógica) sin borrar filas ni movimientos | FR-030/FR-033; conserva nombre y totales históricos y evita una categoría activa muerta |
| Tarjeta de categoría en dos líneas | En `CategoryGrid` web cada tarjeta es una columna centrada (icono en línea 1, nombre en línea 2); en móvil `alignItems/textAlign: center`; el nombre usa una sola línea con truncado y `title`/`accessibilityLabel`; no muestra más contenido | FR-003/SC-012; layout uniforme en tarjetas estrechas y nombre completo accesible |
| Filtros plegables de Movimientos | La sección con categoría, producto, integrante y búsqueda arranca oculta; el botón de icono **Filtros** en la fila superior de acciones la alterna y expone `expanded`/filtros activos; ocultarla conserva filtros y búsqueda aplicados | FR-060/SC-013; reduce ruido sin perder el filtrado ni la paridad web/móvil |
| Notificaciones únicamente en Perfil | Perfil mantiene identidad arriba y añade las pestañas **Perfil** / **Notificaciones** en ese orden; la bandeja reutiliza las notificaciones del servidor y los avisos locales pendientes/huérfanos. Se retiran la sección de notificaciones de Movimientos, la fila de Inicio móvil y la campana web | FR-046/FR-061/SC-014; un único punto de entrada y paridad web/móvil sin cambios de contrato |
| Home sin atajos duplicados | Home (web y móvil) retira **Ver familia**, **Editar perfil** y **Abrir ajustes**; los destinos quedan en la navegación y en la pestaña **Perfil** | FR-043/SC-015; reduce ruido en Inicio y evita duplicar accesos |
| Contador de Perfil y entrada a notificaciones | El icono de **Perfil** (nav web y pestaña móvil) muestra `serverUnread + pendientes locales` (incluidos huérfanos); sin valor en cero. `/notifications` y el toque en push redirigen a Perfil con la pestaña **Notificaciones**; sin destino explícito se abre **Notificaciones** si hay no leídas y **Perfil** si no; abrir la pestaña no marca como leídas | FR-046/SC-014; el contador y la bandeja comparten la misma fuente y el marcado manual se conserva |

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
│   │   ├── category_service.py          # seed, CRUD, borrado lógico, productos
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
│   ├── 008_finance_catalog_movements.py
│   └── 012_archive_other_categories.py  # retiro de «Otros» (enmienda 2026-12-18)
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
│   │   ├── CategoryManager.tsx         # formulario de alta + listado de Ajustes en filas
│   │   ├── CategoryManagerDialog.tsx   # pantallas Nueva categoría / Ajustes dentro del wizard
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
La enmienda 2026-12-18 (categorías), actualizada el 2026-12-21, añade una migración de datos (`012`),
retira el enlace **Categorías** de las pantallas de Movimientos y añade un `CategoryManagerDialog` por
plataforma con dos modos (alta y **Ajustes**) dentro del wizard, apoyado en `CategoryGrid` y
`CategoryManager`; no crea rutas, paquetes ni endpoints nuevos. Las pantallas de alta y **Ajustes**
limitan su altura con desplazamiento interno y se adaptan al teclado en web y móvil, sin introducir
dependencias nuevas. La enmienda 2026-12-22 añade la sección plegable de filtros, reubica las
notificaciones en las pestañas de Perfil (orden **Perfil** / **Notificaciones**) con contador en el icono
de Perfil, retira accesos duplicados y quita de Home los botones **Ver familia**, **Editar perfil** y
**Abrir ajustes**; sin cambios de API, datos ni tokens.

## Phase 0 / Phase 1 Outputs

- `research.md`: decisiones sobre dinero, zona horaria de período, cierre, seed, productos, offline,
  conflictos, duplicados, notificaciones, push, scheduler, cálculo de totales, catálogo visual,
  i18n y pruebas; enmiendas R18–R52 (wizard, sonidos, caché, copy, categorías, retiro de «Otros»,
  tarjetas de dos líneas, alta/Ajustes separados, gestión en filas, eliminación lógica, filtros
  plegables, notificaciones en Perfil, Home limpio y edición compacta de categorías en Ajustes).
- `data-model.md`: entidades, columnas, índices, transiciones de estado, reglas de validación, matriz
  de permisos, migración 012 de retiro de «Otros», estado de UI de filtros, pestañas y contador de
  Perfil, botones retirados de Home y estado del modal de edición de categorías.
- `contracts/openapi.yaml`: endpoints, payloads, respuestas y códigos de error.
- `contracts/offline-sync.md`: formato de la cola, idempotencia, orden de envío y resolución de
  conflictos.
- `contracts/movement-wizard.md`: contrato de UI del wizard de alta/edición (pasos, navegación,
  validación por paso, guardado con `=`, `✓`, matriz de sonidos, catálogo en el paso 1, modal de
  edición y acciones compactas en **Ajustes**, pantalla Movimientos sin acceso al gestor, Perfil con
  pestañas y notificaciones, Home sin botones retirados, y filtros plegables).
- `quickstart.md`: setup, migración y escenarios de validación end-to-end (incluye el escenario 13 de
  catálogo, permisos, tarjetas de dos líneas, pantallas de alta/Ajustes, modal de edición y acciones
  compactas, y los escenarios 4 y 9 de filtros plegables y notificaciones en Perfil).

## Implementation Strategy

### Fase A — Persistencia y dominio

1. Añadir `APP_TIMEZONE` y helper de período (`current_period`, `grace_end`, `is_editable`).
2. Crear modelos `Category`, `Product`, `Movement`, `MonthlyClose`, `Notification`, `PushToken` con
   índices y constraints.
3. Migración `008`: tablas, índices, seed de categorías para familias existentes (idempotente por
   `seed_key`).
4. Sembrar categorías en `family_service.create_family` dentro de la misma transacción.

### Fase B — Servicios y API

1. `category_service`: listar, crear/editar/eliminar lógicamente (admin), validar catálogo de iconos/colores y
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
4. Invalidación de categorías tras crear/editar/eliminar en `CategoryManager` de web y móvil.
5. Pruebas de render con caché y petición única de categorías; `lint`, `typecheck`, `test` y build.
6. Medición de rendimiento registrada en `quickstart.md` (escenario 11): web con Playwright y
   `performance.mark`; móvil con `performance.mark` sobre el export web como proxy reproducible,
   pendiente de la medición nativa con Maestro en un dispositivo/emulador.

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

### Fase J — Enmienda 2026-12-18 (categorías en el wizard y retiro de «Otros»; actualizada 2026-12-21)

1. Backend: retirar `other_expense`/`other_income` de `backend/app/services/category_seed.py` y
   `shared/finance/category-catalog.json`; añadir la migración `012_archive_other_categories.py` que
   marca `archived_at` (eliminación lógica) en las categorías existentes con esos `seed_key` sin borrar
   filas ni movimientos; actualizar pruebas de semilla, migración idempotente e histórico. No se
   añaden endpoints ni columnas.
2. Web y móvil: retirar el acceso **Categorías** de la pantalla Movimientos (cabecera web y enlaces
   móvil) y conservar el filtro por categoría y producto; la ruta `/movements/categories` sigue para
   enlaces directos y el estado `adminOnly` del miembro.
3. Paso 1 y rejilla: retirar **Otros** y cualquier tarjeta **Nueva categoría** de la cuadrícula;
   renderizar tarjetas de dos líneas centradas (icono en línea 1, nombre en línea 2) con truncado y
   nombre completo accesible; añadir al final dos botones solo-admin, **Nueva categoría** y **Ajustes**,
   ocultos en `readOnly`.
4. Pantallas del wizard: `CategoryManagerDialog` por plataforma con modos **Nueva categoría** (tipo de
   movimiento + tarjeta nombre/icono/color, sin listado) y **Ajustes** (tipo + listado en filas con
   icono, título, cantidad de productos y acciones compactas de icono **Editar**/**Eliminar**, sin **Archivar** ni alta).
   **Eliminar** reutiliza el borrado lógico (`archived_at`) con confirmación que nombra la categoría y
   conserva movimientos históricos; al crear/editar/eliminar se invalida la caché y se refresca la
   cuadrícula sin perder borrador, paso ni tipo activo. Ambas pantallas limitan altura, desplazan y se
   adaptan al teclado (web y móvil).
5. Pruebas web/móvil/e2e/a11y y guardas: permisos admin/miembro, botones al final, tarjetas de dos
   líneas, alta sin listado, **Ajustes** en filas con dos líneas de texto y acciones de icono, eliminación
   lógica sin **Archivar**, borrador intacto en edición, filtro de historial, migración 012 y ausencia de
   regresiones; `check-shared`, `check-ui`, `check-contrast`, `lint`, `typecheck`, suites y e2e.

### Fase K — Enmienda 2026-12-22 (filtros plegables y notificaciones en Perfil)

1. Movimientos web y móvil: agrupar categoría, producto, integrante y búsqueda en una sección
   plegable oculta por defecto; botón de icono **Filtros** en la fila superior de acciones con estado
   expandido y de filtros activos (visual y accesible); ocultar no limpia filtros ni búsqueda.
2. Perfil web y móvil: conservar arriba avatar, nombre, email y rol; añadir pestañas **Perfil** y
   **Notificaciones**, en ese orden, con estado seleccionado accesible; mover la bandeja y acciones
   existentes a **Notificaciones** y los botones actuales a **Perfil**.
3. Retirar accesos fuera de Perfil: sección de notificaciones de Movimientos (web y móvil), fila de
   Inicio móvil y campana de la barra superior web (`NotificationBell`/`TopAppBar`). `/notifications` y
   el toque en push redirigen/abren Perfil en **Notificaciones**; sin destino explícito se abre
   **Notificaciones** si hay no leídas y **Perfil** si no; abrir la pestaña no marca como leídas.
4. Navegación: mostrar en el icono de **Perfil** (nav web y pestaña móvil) el número de no leídas
   (servidor + pendientes locales/huérfanos), que baja al marcar como leídas y desaparece en cero.
5. Home web y móvil: retirar los botones **Ver familia**, **Editar perfil** y **Abrir ajustes**
   (`dashboard.membersCta`, `dashboard.profileCta`, `dashboard.settingsCta`) y su navegación asociada;
   conservar resumen, tarjeta de familia y checklist con su CTA de invitación.
6. Pruebas web/móvil/e2e/a11y y guardas: pestañas, orden y pestaña inicial, contador, rutas/push, sin
   accesos duplicados, ausencia de botones retirados en Home, sección de filtros y filtros activos;
   `check-shared`, `check-ui`, `check-contrast`, `lint`, `typecheck`, suites y e2e.

### Fase L — Enmienda 2026-12-22 (Ajustes: edición en modal y acciones compactas)

1. Web y móvil: en `CategoryManager` (modo `settings`) sustituir la edición inline de nombre por un modal
   con **Nombre**, **Icono** y **Color** de la categoría; reutilizar los selectores existentes, guardar
   con `PATCH /categories/{id}` y actualizar fila, cuadrícula y caché sin tocar movimientos ni el
   borrador del wizard; manejar carga, error con reintento y cancelar/cerrar con foco.
2. Web y móvil: hacer compactos los botones **Editar** y **Eliminar** de cada fila (contenedor visual
   reducido con `spacing[8]`/32 e icono `iconSize.sm`/18, dentro de un área táctil de 48 con
   `touchTarget.min`/`min-h-12 min-w-12`), con nombres accesibles **Editar**/**Eliminar**, sin texto
   visible y sin bajar de 44 de touch.
3. Copy es/en: añadir `finance.categories.edit` (**Editar**/Edit) y `finance.categories.editTitle`
   (**Editar categoría**/Edit category), regenerar artefactos compartidos y retirar el uso de
   `finance.categories.rename` en la UI.
4. Mantener **Eliminar** como borrado lógico existente con confirmación que nombra la categoría; los
   movimientos se conservan visibles en Movimientos y en los totales con su nombre histórico.
5. Pruebas web/móvil/e2e/a11y y guardas: modal de edición (campos, guardar, cancelar, error, foco),
   botones compactos con touch ≥ 44 y nombres accesibles, eliminación conserva movimientos visibles,
   borrador intacto, `check-shared`, `check-ui`, `check-contrast`, `lint`, `typecheck`, suites y e2e.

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
5. **Invalidación**: `CategoryManager`/`MovementForm` (web y móvil) llama a `invalidateCategories`
   tras crear, editar o eliminar lógicamente; incrementa la versión, borra memoria y ejecuta
   `clearCategoriesCache` para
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
- **Medición**: web medida con Playwright y `performance.mark`; móvil medida con el export web como
  proxy reproducible y las mismas marcas (resultados y comandos en `quickstart.md`, escenario 11). La
  medición del binario nativo con Maestro/`adb` queda pendiente de un dispositivo o emulador operativo.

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

## Enmienda 2026-12-18 — Categorías en el wizard y retiro de «Otros» (actualizada 2026-12-21)

**Alcance**: FR-003, FR-030, FR-031, FR-033, FR-058, FR-059 y SC-012. Retira el acceso **Categorías**
de Movimientos (web y móvil) conservando el filtro por categoría y producto; lleva la gestión al paso 1
del wizard, donde solo los administradores ven al final del listado los botones **Nueva categoría** y
**Ajustes**; retira «Otros» de la semilla y lo elimina lógicamente en familias existentes mediante una
migración idempotente, conservando movimientos, nombre y totales. La disposición vigente del paso 1,
las pantallas y el listado de **Ajustes** se detallan en la **Enmienda 2026-12-21** siguiente. No
cambia `contracts/openapi.yaml` ni `contracts/offline-sync.md`, ni entidades, tokens o dependencias.

### Technical Context (delta)

- **Dependencias**: ninguna nueva. Se reutilizan `Dialog` (web), `Modal`/`Dialog`, `ScrollView`,
  `KeyboardAvoidingView` y `useWindowDimensions` (móvil), `CategoryManager`, `CategoryGrid`, `Tabs`,
  `Button`/`IconButton` y los iconos Lucide existentes (`Plus`, `Settings`, `Pencil`, `Trash2`).
- **Contrato**: sin cambios de API. `POST /categories`, `PATCH /categories/{id}` y
  `POST /categories/{id}/archive` ya existen y siguen siendo la autoridad de permisos; la UI llama a
  este último como borrado lógico de la acción **Eliminar**, sin ofrecer **Archivar**.
  `contracts/movement-wizard.md` documenta el paso 1, las dos pantallas y Movimientos (§1–§2/§11–§12).
- **Datos**: nueva migración `alembic/versions/012_archive_other_categories.py` que marca
  `archived_at = now()` en `other_expense`/`other_income` existentes si aún está vacío (eliminación
  lógica), sin borrar filas ni movimientos. `category_seed.py` y
  `shared/finance/category-catalog.json` dejan de sembrarlas; `GET /categories` devuelve por defecto
  solo las activas e incluye `product_count` para las filas de **Ajustes**.
- **i18n**: se añaden claves para **Ajustes**, **Eliminar** y confirmación de borrado lógico, y para la
  cantidad de productos; se retiran de la UI las claves de **Archivar**. No hay copy nuevo de backend.

### Diseño

1. **Retiro de «Otros»**: se eliminan las dos entradas de la semilla y del catálogo compartido; la
   migración 012 marca `archived_at` en las categorías existentes de forma idempotente y reversible en
   datos. Los movimientos históricos conservan `category_id`, nombre y totales (FR-030/FR-033). El
   backend no cambia endpoints ni reglas de permiso.
2. **Movimientos sin acceso al gestor**: en web se retira el `Button` **Categorías** de las acciones de
   `app/(app)/movements/page.tsx`; en móvil se retira el equivalente de
   `app/(app)/(tabs)/movements.tsx`. Se conservan el `Select` de categoría (web), los chips de categoría
   (móvil), el filtro por producto y la ruta `/movements/categories` (para enlaces directos y el estado
   `adminOnly` del miembro) (FR-058/FR-017). La ruta directa del admin reutiliza el listado de
   **Ajustes** actualizado.
3. **Gestión solo en el paso 1**: no existe tarjeta ni casilla **Nueva categoría** dentro de la
   cuadrícula ni «Otros». Al final del listado hay dos botones separados, **Nueva categoría** y
   **Ajustes**, visibles solo para administradores y ocultos en `readOnly`. Un miembro no ve ninguno y,
   si abre la ruta directa del gestor, ve `adminOnly` (FR-058/FR-059/FR-031).
4. **Tarjetas del paso 1**: cada categoría ocupa una tarjeta de exactamente dos líneas centradas —
   icono en la línea 1 y nombre en la línea 2— con truncado con elipsis y nombre completo accesible;
   ver la enmienda 2026-12-21 para el detalle.
5. **Pantallas del wizard**: detalle en la enmienda 2026-12-21. El estado local de `MovementForm` no se
   desmonta al abrir/cerrar; cualquier mutación invalida y refresca el catálogo sin perder borrador ni
   tipo activo.

### Archivos

```text
backend/
├── app/services/category_seed.py                  # sin other_expense/other_income
├── alembic/versions/012_archive_other_categories.py  # elimina lógicamente «Otros» (idempotente)
└── tests/test_categories.py                       # semilla/migración/histórico

frontend-web/
├── app/(app)/movements/page.tsx                   # sin botón Categorías; conserva filtros
├── app/(app)/movements/categories/page.tsx        # enlace directo + adminOnly; lista de Ajustes
├── components/finance/CategoryGrid.tsx            # tarjetas de dos líneas centradas (icono/nombre)
├── components/finance/MovementStepCategory.tsx    # rejilla + botones Nueva categoría/Ajustes (admin)
├── components/finance/MovementForm.tsx            # pantalla activa (alta/Ajustes), refresco, borrador
├── components/finance/CategoryManager.tsx         # formulario nombre/icono/color + listado de Ajustes
├── components/finance/CategoryManagerDialog.tsx   # pantalla Nueva categoría / Ajustes en el wizard
└── __tests__/{finance-flow,movement-wizard,category-manager}.test.tsx

frontend-mobile/
├── app/(app)/(tabs)/movements.tsx                 # sin enlace Categorías; conserva filtros/chips
├── app/(app)/movements/categories.tsx             # enlace directo + adminOnly; lista de Ajustes
├── components/finance/CategoryGrid.tsx            # tarjetas de dos líneas centradas (icono/nombre)
├── components/finance/MovementStepCategory.tsx    # rejilla + botones Nueva categoría/Ajustes (admin)
├── components/finance/MovementForm.tsx            # pantalla activa (alta/Ajustes), refresco, borrador
├── components/finance/CategoryManager.tsx         # formulario nombre/icono/color + listado de Ajustes
├── components/finance/CategoryManagerDialog.tsx   # pantalla Nueva categoría / Ajustes en el wizard
├── components/ui/Dialog.tsx                       # panel limitado + ScrollView/KeyboardAvoidingView
├── __tests__/{finance-flow,movement-wizard,category-manager}.test.tsx
└── __tests__/feedback.test.tsx                    # regresión de dialog desplazable

shared/finance/category-catalog.json               # seed sin «Otros»; conserva iconos de catálogo
specs/004-registro-gastos-ingresos/
├── spec.md, plan.md, research.md, data-model.md, quickstart.md
└── contracts/movement-wizard.md
```

### Pruebas base

- **Backend**: semilla de familia nueva sin `other_expense`/`other_income`; migración 012 marca
  «Otros» existentes una sola vez (idempotente); movimientos históricos de «Otros» siguen en historial y
  totales; no se borran filas; permisos de miembro siguen devolviendo `403 admin_only`.
- **Web/Móvil/e2e**: permisos admin/miembro, Movimientos sin botón **Categorías**, filtro de categoría
  operativo, migración 012 y ausencia de «Otros»; el detalle de las pruebas de layout y pantallas está
  en la enmienda 2026-12-21.

### Constitution Check (enmienda)

Sin violaciones. La eliminación lógica de «Otros» conserva el histórico y la integridad de datos (I,
III); no se añaden dependencias, servicios, endpoints ni integraciones (II, IV); el backend sigue siendo
la autoridad de permisos y mutaciones (III, V); las pantallas reutilizan componentes, tokens y el
catálogo cerrado de iconos, sin valores visuales nuevos (UX); todo traza a
FR-003/FR-030/FR-031/FR-033/FR-058/FR-059 y SC-012 (VI).

## Enmienda 2026-12-21 — Tarjetas de dos líneas, alta y Ajustes separados, gestión en filas

**Alcance**: FR-003, FR-031, FR-033, FR-059 y SC-012 (clarificaciones de la sesión 2026-12-21). Define
la disposición del paso 1, la pantalla **Nueva categoría**, la pantalla **Ajustes**, el reemplazo de
**Archivar** por **Eliminar** (borrado lógico con histórico) y las pruebas de paridad web/móvil. Sin
cambios de API, esquema, tokens, dependencias ni rutas.

### Technical Context (delta)

- **Contrato**: sin cambios en `contracts/openapi.yaml` ni `offline-sync.md`. Se reutilizan
  `POST /categories`, `PATCH /categories/{id}` y `POST /categories/{id}/archive` como operación de
  borrado lógico detrás del botón **Eliminar**. El campo `archived_at` sigue siendo la marca de
  eliminación lógica en `Category`; no existe acción de UI **Archivar**.
- **Datos**: sin migración nueva. `product_count` ya viene en `GET /categories` y alimenta la segunda
  línea de cada fila de **Ajustes**. La migración `012_archive_other_categories.py` mantiene su nombre
  histórico y su efecto de eliminación lógica de «Otros».
- **UI**: `CategoryGrid` elimina la tarjeta de acción; `MovementStepCategory` añade dos botones al final
  del listado. `CategoryManagerDialog` admite dos modos/pantallas (`create` y `settings`) dentro de
  `Dialog`/`Modal`; se reutilizan `Tabs`, `Card`, `Button`, `IconButton`, `TextField`/`Field`,
  `ErrorMessage`, `SuccessMessage`, `ScrollView` y `KeyboardAvoidingView`.
- **i18n**: nuevas claves `finance.categories.settings`, `finance.categories.delete`,
  `finance.categories.deleteConfirm` (nombre de la categoría y conservación del histórico) y
  `finance.categories.productCount` (con plural/cero); se dejan de usar `archive`, `archived`,
  `archiveConfirm` y `seedBadge` en la UI de gestión. Copy es/en completo.

### Diseño

1. **Paso 1 — solo categorías en la cuadrícula**: `CategoryGrid` deja de aceptar una acción/tarjeta
   **Nueva categoría** y renderiza únicamente tarjetas de categoría. Cada tarjeta tiene **exactamente
   dos líneas centradas**: línea 1 = icono (en su círculo de color/estado seleccionado), línea 2 =
   nombre en una sola línea con truncado por elipsis (`truncate`/`whitespace-nowrap` en web;
   `numberOfLines={1}` + `ellipsizeMode="tail"` en móvil) y nombre completo accesible (`title` en web;
   `accessibilityLabel` en móvil). Sin contador, insignias ni texto adicional. El estado seleccionado se
   conserva (`aria-pressed` / `selected`).
2. **Paso 1 — botones al final**: `MovementStepCategory` renderiza al final, fuera de la rejilla y solo
   para administradores (`isAdmin`) cuando no es `readOnly`, dos botones separados: **Nueva categoría**
   (`finance.categories.create`, icono `Plus`) y **Ajustes** (`finance.categories.settings`, icono
   `Settings`). En vacío siguen disponibles para admin; para miembro no se renderizan. Ambos tienen
   touch ≥ 44, foco visible, etiqueta accesible y no se confunden con una categoría (quedan fuera del
   `role="group"` de la cuadrícula). El botón **Nueva categoría** no sustituye a ninguna tarjeta y
   «Otros» no aparece.
3. **Pantalla Nueva categoría dentro del wizard** (`mode="create"`): al pulsar **Nueva categoría** se
   abre un `Dialog`/`Modal` dentro del wizard (sin navegar ni desmontar `MovementForm`) titulado
   **Nueva categoría**. Contiene solo dos secciones: (a) sección de **tipo de movimiento** con pestañas
   Gastos/Ingresos, inicializada en el tipo activo del wizard; (b) tarjeta con **Nombre, Icono y Color**
   y las acciones de guardar/cancelar/cerrar. No muestra listado de categorías, ni acciones de
   editar/eliminar/archivar, ni un segundo **Nueva categoría**. Al guardar (solo nombre no vacío y
   selección de icono/color del catálogo permitido): llama a `POST /categories` con el tipo elegido en
   la pantalla, invalida la caché (`invalidateCategories`), refresca el catálogo del wizard, cierra la
   pantalla y vuelve al paso 1 conservando el borrador y el tipo activo del wizard; la categoría creada
   queda en el catálogo y puede seleccionarse (si se creó para el otro tipo, aparece al cambiar a esa
   pestaña). Cancelar/cerrar vuelve al paso 1 sin cambios.
4. **Pantalla Ajustes dentro del wizard** (`mode="settings"`): al pulsar **Ajustes** se abre otra
   pantalla dentro del wizard titulada **Ajustes**, sin perder borrador ni tipo activo. Contiene: (a)
   sección de **tipo de movimiento** (Gastos/Ingresos), inicializada en el tipo activo; (b) listado de
   categorías **activas** de ese tipo (se filtra `archived_at === null`; las eliminadas no se muestran).
   Cada categoría ocupa **una sola fila** en una tarjeta/lista: primero el icono en su círculo de color;
   a continuación un bloque de texto de **dos líneas** —línea 1 título/nombre (truncado si no cabe,
   nombre completo accesible) y línea 2 cantidad de productos (`product_count` con copy localizado)—; al
   final, botones compactos de **icono** para **Editar** (`Pencil`) y **Eliminar** (`Trash2`) —contenedor
   visual 32 e icono 18 dentro de área táctil 48— con nombre accesible, touch ≥ 44, foco visible y sin
   texto visible. No hay botón **Archivar** ni **Nueva categoría** dentro de esta pantalla, ni insignias
   que añadan líneas. La fila no se envuelve en varias filas de contenido: el bloque central se trunca y
   las acciones permanecen a la derecha (actualizado el 2026-12-22; ver la enmienda de Ajustes).
5. **Editar y Eliminar en Ajustes**:
   - **Editar** abre un modal titulado **Editar categoría** con nombre, icono y color actuales;
     Guardar llama a `PATCH /categories/{id}` con `{ nombre, icono, color_rol }`, invalida/refresca el
     catálogo y actualiza la fila y la cuadrícula; cancelar/cerrar no llama a la API y devuelve el foco
     al botón **Editar**; conserva movimientos históricos y el borrador del wizard.
   - **Eliminar** pide confirmación dentro de la misma pantalla nombrando la categoría y explicando que
     dejará de ofrecerse pero su histórico se conserva; al confirmar llama a
     `POST /categories/{id}/archive` como borrado lógico (`archived_at`), invalida/refresca el catálogo,
     retira la fila de **Ajustes** y la categoría de la rejilla del wizard; los movimientos no se
     modifican y siguen visibles en Movimientos y en los totales con su nombre histórico. No existe
     acción **Archivar** separada. Error de red/permiso se muestra en la pantalla con reintento y
     conserva el borrador del movimiento.
   - Al cerrar **Ajustes** se vuelve al paso 1 con borrador y tipo activo intactos.
6. **Pantalla pequeña y teclado**: ambas pantallas usan `Dialog` web con altura máxima y scroll vertical;
   en móvil `Dialog` con `KeyboardAvoidingView`, panel acotado con `useWindowDimensions` y cuerpo
   `ScrollView` (`keyboardShouldPersistTaps="handled"`, `keyboardDismissMode="on-drag"`), manteniendo
   título y cierre fuera del scroll. En **Nueva categoría** deben alcanzarse tipo, nombre, icono, color y
   guardar; en **Ajustes** tipo y todas las filas/acciones; el teclado no cierra la pantalla ni deja
   controles inaccesibles.
7. **Estado y caché**: `MovementForm` mantiene `categoryScreen` (`create`/`settings`/`null`),
   `categoryScreenTipo` local y `categories`; el tipo activo del wizard no se modifica al abrir/cerrar.
   Toda mutación (crear, editar, eliminar lógicamente) invalida la caché de categorías del usuario y
   refresca la cuadrícula; no se repite `GET /categories` al alternar Gastos/Ingresos.
8. **Accesibilidad y copy**: encabezados de pantalla con foco al abrir; botones de icono con
   `aria-label`/`accessibilityLabel` (**Editar**, **Eliminar**); estados de carga/error/éxito en live
   regions; textos es/en completos y sin jerga de modelo; sin valores visuales fuera de tokens.

### Matriz de estados

| Estado | Comportamiento |
| --- | --- |
| Carga inicial | La cuadrícula muestra lo cacheado; los botones **Nueva categoría** y **Ajustes** aparecen al final solo para admin |
| Vacío | Sin categorías activas se muestra el vacío; para admin los botones **Nueva categoría** y **Ajustes** siguen disponibles |
| Error de carga | Se conserva el error con reintento; las pantallas no se abren con catálogo inválido; admin puede reintentar |
| Sin permiso (miembro) | No ve **Nueva categoría** ni **Ajustes**; en la ruta directa `/movements/categories` ve la explicación `adminOnly` |
| Creación | Al guardar se invalida/refresca el catálogo, se cierra la pantalla y la nueva categoría aparece en la pestaña de su tipo; borrador y tipo activo del wizard intactos |
| Editar | El modal muestra los valores actuales; al guardar se actualiza la fila y la cuadrícula tras refrescar; cancelar/cerrar no guarda; movimientos históricos sin cambios |
| Eliminar | Confirmación nombra la categoría; tras el borrado lógico desaparece de **Ajustes** y de la cuadrícula; los movimientos siguen visibles en Movimientos y en los totales con su nombre histórico; no hay **Archivar** |
| Edición de movimiento | Abrir/cerrar cualquiera de las dos pantallas o mutar categorías no cambia el paso ni pierde valores del borrador |
| Solo lectura | En mes cerrado/offline no se muestran los botones **Nueva categoría** ni **Ajustes** |
| Nombre largo | Tarjeta del paso 1: dos líneas centradas con nombre truncado en la línea 2 y nombre completo accesible; fila de **Ajustes**: título truncado en línea 1 y cantidad de productos en línea 2 |
| Pantalla pequeña / teclado | Ambas pantallas permanecen dentro de la ventana, con título y cierre visibles; el cuerpo se desplaza para alcanzar todos los controles sin cerrarse |
| Offline / error de red | La pantalla muestra el error de la mutación con reintento; el borrador del movimiento sigue intacto |

### Pruebas

- **Web (Jest/RTL + `jest-axe`)**: admin ve los botones **Nueva categoría** y **Ajustes** al final y
  miembro no; la cuadrícula no contiene tarjeta **Nueva categoría** ni «Otros»; cada tarjeta tiene icono
  en línea 1 y nombre en línea 2 con `title` y estilos de truncado; **Nueva categoría** abre la pantalla
  con tipo + nombre/icono/color y sin listado ni acciones de gestión; al crear refresca y vuelve al paso
  1 sin perder borrador; **Ajustes** muestra filas con icono, título, cantidad de productos y acciones
  de icono **Editar**/**Eliminar** (sin **Archivar**); editar abre el modal con nombre/icono/color,
  guarda con `PATCH` y cancela sin API; eliminar confirma con el nombre, llama al borrado lógico, retira
  la fila y conserva el borrador y los movimientos visibles; `jest-axe` sin violaciones; Movimientos sin
  botón **Categorías** y filtro operativo.
- **Móvil (Jest/RNTL)**: paridad de los casos web; `numberOfLines={1}`/`ellipsizeMode="tail"` y
  `accessibilityLabel` completo en tarjetas y filas; acciones de icono con touch ≥ 44 y nombres
  accesibles; `Dialog` conserva `keyboardShouldPersistTaps="handled"` y scroll para ambas pantallas
  (`feedback.test.tsx`); permiso miembro y ruta directa `adminOnly`.
- **e2e web (Playwright)**: actualizar `finance.spec.ts`/`responsive.spec.ts`/`a11y-keyboard.spec.ts`
  para: Movimientos sin **Categorías**; paso 1 con tarjetas de dos líneas y botones al final; crear
  categoría desde **Nueva categoría** sin listado y sin perder borrador; abrir **Ajustes**, verificar
  filas de una sola fila con título + cantidad de productos, editar en modal nombre/icono/color y
  eliminar lógicamente sin **Archivar**; nombre largo truncado en línea 2 con nombre accesible;
  verificar que «Otros» no aparece.
- **Manual**: `quickstart.md` escenarios 1, 2, 4, 6 y 13.

### Constitution Check (enmienda)

Sin violaciones. La eliminación lógica reemplaza a **Archivar** sin borrar datos ni cambiar la
autoridad del backend (I, III); no se añaden dependencias, servicios, endpoints ni integraciones (II,
IV); las pantallas reutilizan componentes, tokens y el catálogo cerrado de iconos (UX); todo traza a
FR-003/FR-031/FR-033/FR-059 y SC-012 (VI).

## Enmienda 2026-12-22 — Filtros plegables y notificaciones en Perfil

**Alcance**: FR-043, FR-046, FR-060, FR-061 y SC-013/SC-014/SC-015 (clarificaciones de la sesión
2026-12-22). Define la sección plegable de filtros de Movimientos, las pestañas de Perfil (orden
**Perfil** / **Notificaciones**), el contador de no leídas en el icono de Perfil, el retiro de accesos
duplicados, la redirección de `/notifications` y push, y el retiro en Home de los botones **Ver
familia**, **Editar perfil** y **Abrir ajustes**. Sin cambios de backend, `contracts/openapi.yaml`,
esquema, dependencias, tokens ni rutas de API.

### Technical Context (delta)

- **Backend**: sin cambios. Se reutilizan `GET /api/v1/notifications` y `PATCH`/marcar leídas
  existentes (FR-046), además de los avisos locales de la cola offline (`pending`/huérfanos) para el
  contador.
- **UI web**: `Tabs` existente en `ProfilePage` con orden **Perfil** / **Notificaciones**;
  `NotificationList`/acciones existentes se montan en la pestaña **Notificaciones**; `NotificationBell`
  se retira de `TopAppBar`; `nav-items`/navegación (`Sidebar`, `NavigationRail`, `BottomNavigation`)
  añaden indicador numérico en **Perfil**; la ruta `/notifications` redirige/abre Perfil en la pestaña
  Notificaciones; `app/(app)/page.tsx` pierde los botones **Ver familia**, **Editar perfil** y **Abrir
  ajustes**.
- **UI móvil**: `Tabs` existente en `profile.tsx` con orden **Perfil** / **Notificaciones**;
  `app/(app)/notifications.tsx` redirige a Perfil con la pestaña **Notificaciones**; `BottomTabs` añade el
  indicador en la pestaña `profile`; el toque en push (incluidos avisos de movimiento) abre Perfil en
  **Notificaciones**; Inicio pierde la fila de notificaciones y los botones **Ver familia**, **Editar
  perfil** y **Abrir ajustes**; Movimientos pierde sus accesos a notificaciones.
- **i18n**: claves existentes de notificaciones y Perfil; se añaden si faltan etiquetas accesibles para
  `finance.history.filters`/`filtersActive` y pestañas de Perfil, en es/en. Sin claves de backend.
- **Tokens**: solo roles existentes (`primary`, `onPrimary`, `error`/`onError`, `surfaceContainer`,
  `outlineVariant`, etc.); badge con touch ≥ 44 y nombre accesible con el número.

### Diseño

1. **Filtros plegables (FR-060/SC-013)**: en Movimientos web y móvil, la sección que contiene categoría,
   producto, integrante (solo admin) y búsqueda arranca oculta. El botón de icono **Filtros** vive en la
   fila superior, en el grupo de acciones a la derecha (web junto a **Nuevo movimiento**, móvil junto al
   `+`), con nombre accesible, `expanded`/`aria-expanded` y touch ≥ 44. Al pulsarlo muestra/oculta todos
   los controles de filtrado y búsqueda. Ocultarla no limpia los valores aplicados: el historial sigue
   filtrado y los valores se conservan al reabrir. Si hay filtros activos con la sección cerrada, el
   botón muestra un indicador visual y accesible (`filtersActive`, p. ej. punto/contador y etiqueta
   **Filtros (activos)**).
2. **Perfil con identidad y pestañas (FR-061)**: en web y móvil, la cabecera de Perfil conserva avatar,
   nombre, email y rol. Debajo se muestran dos pestañas en orden **Perfil** y **Notificaciones**, con
   estado seleccionado accesible (`role="tab"`/`aria-selected`, foco y navegación por teclado en web;
   `accessibilityState`/`selected` en móvil). **Notificaciones** contiene la bandeja completa con
   contador de no leídas, avisos de cierre y pendientes/huérfanos, acciones actuales y **Marcar todas
   como leídas**. **Perfil** contiene los botones actuales **Editar perfil**, **Editar avatar**,
   **Ajustes** y **Cerrar sesión** con sus diálogos/acciones. El orden de las pestañas no altera la
   pestaña inicial (punto 3).
3. **Pestaña inicial (FR-046)**: sin destino explícito, Perfil abre **Notificaciones** si hay no leídas
   (servidor + avisos locales pendientes) y **Perfil** si no hay ninguna. `/notifications` y el toque en
   una notificación push abren siempre Perfil en **Notificaciones**, incluso si no hay pendientes.
   Abrir la pestaña **Notificaciones** no marca avisos como leídos; el marcado sigue siendo manual (al
   abrir un aviso o con **Marcar todas como leídas**).
4. **Accesos únicos y Home limpio (FR-046/FR-043)**: Movimientos (web y móvil) no muestra sección ni
   enlace de notificaciones; Inicio móvil no muestra la fila **Notificaciones**; la barra superior web no
   muestra campana. La ruta `/notifications` se conserva por compatibilidad redirigiendo/abriendo Perfil
   en **Notificaciones**. Además, Home (web y móvil) no muestra los botones **Ver familia**, **Editar
   perfil** ni **Abrir ajustes**; familia, perfil y ajustes siguen accesibles desde la navegación
   principal y la pestaña **Perfil**.
5. **Contador en icono de Perfil (FR-046/SC-014)**: en la navegación web (sidebar/rail/bottom) y en la
   pestaña `profile` móvil, el icono de **Perfil** muestra un badge numérico cuando
   `serverUnread + pendientesLocales + huérfanos > 0`, con nombre accesible que incluye la cantidad (no
   solo color). El valor se reutiliza de la misma fuente que la bandeja; al marcar avisos como leídos
   disminuye y al llegar a cero desaparece (sin mostrar `0`). Si falla la consulta, la navegación y
   Perfil siguen funcionando y el icono no muestra número.
6. **Push y deep links**: el manejador de notificaciones push en móvil redirige a Perfil con la pestaña
   **Notificaciones** (y no a `/movements/:id` ni a `/notifications`); los avisos huérfanos/pendientes
   conservan su acción de abrir la edición cuando corresponda desde la bandeja.
7. **Accesibilidad y copy**: pestañas con estado seleccionado, foco visible, teclado completo y live
   regions; badge numérico con etiqueta accesible (p. ej. «Perfil, 3 notificaciones sin leer» / «Perfil,
   3 unread notifications»); sin jerga de modelo; es/en completos.

### Archivos

- **Web**: `frontend-web/app/(app)/profile/page.tsx`, `app/(app)/page.tsx` (sin botones retirados),
  `components/navigation/{TopAppBar,NotificationBell,nav-items,Sidebar,NavigationRail,BottomNavigation}.tsx`,
  `app/(app)/notifications/page.tsx` (redirección), `app/(app)/movements/**` (sección plegable y sin
  notificaciones), componentes de notificaciones y pruebas `__tests__/`.
- **Móvil**: `frontend-mobile/app/(app)/(tabs)/profile.tsx`, `app/(app)/(tabs)/index.tsx` (sin fila de
  notificaciones ni botones retirados), `app/(app)/(tabs)/movements.tsx`, `app/(app)/notifications.tsx`,
  `app/(app)/_layout.tsx`, `components/navigation/BottomTabs.tsx`,
  `hooks/useNotificationUnread.ts` (o equivalente), componentes de notificaciones y pruebas
  `__tests__/`.
- **Docs**: `spec.md`, `plan.md`, `research.md`, `data-model.md`, `contracts/movement-wizard.md`
  §13–§14 y Home, `quickstart.md` escenarios 4, 7 y 9.

### Matriz de estados

| Estado | Comportamiento |
| --- | --- |
| Movimientos, filtros ocultos | Sección cerrada; filtros/búsqueda no visibles pero aplicados; botón **Filtros** con `expanded=false` |
| Movimientos, filtros activos ocultos | Botón con indicador visual y accesible de filtros activos; el historial sigue filtrado |
| Movimientos, filtros visibles | Se muestran categoría, producto, autor (admin) y búsqueda; segundo clic oculta sin limpiar |
| Perfil sin no leídas | Abre en pestaña **Perfil**; icono de Perfil sin número |
| Perfil con no leídas | Abre en pestaña **Notificaciones**; icono de Perfil con número |
| Llegada por `/notifications` o push | Perfil abierto en **Notificaciones** aunque no haya no leídas |
| Home (web y móvil) | Sin botones **Ver familia**, **Editar perfil** ni **Abrir ajustes**; resumen, familia y checklist visibles |
| Perfil: orden de pestañas | **Perfil** primero y **Notificaciones** después; la pestaña inicial sigue la regla anterior |
| Marcar leídas | El contador baja; en cero desaparece el número de la navegación |
| Error al consultar contador | La navegación y Perfil siguen operativos; sin número; reintento en la bandeja |
| Sin permiso / sesión | `useAuthGuard` mantiene el flujo existente; sin cambios |
| Offline | La cola local alimenta el contador (pendientes/huérfanos); la bandeja sigue mostrando avisos locales |

### Pruebas

- **Web (Jest/RTL + `jest-axe` + e2e)**: sección de filtros oculta por defecto, alternancia, filtros
  activos indicados y conservados al ocultar; Movimientos sin notificaciones; Inicio sin fila y top bar
  sin campana; Perfil con identidad + pestañas, pestaña inicial según no leídas, `/notifications` abre
  **Notificaciones**, abrir la pestaña no marca leídas, badge en el icono de Perfil (baja al marcar,
  desaparece en cero), `jest-axe` y navegación por teclado.
- **Móvil (Jest/RNTL)**: paridad de los casos web; `accessibilityLabel` del badge con número;
  redirección de `/notifications` y del toque push a Perfil con pestaña **Notificaciones**; ausencia de
  fila de notificaciones en Inicio y en Movimientos; cola offline en el contador.
- **e2e/guardas**: actualizar `finance.spec.ts`, `responsive.spec.ts` y `a11y-keyboard.spec.ts` si
  referencian campana/ruta antigua; `check-shared`, `check-ui`, `check-contrast`, `lint`, `typecheck`,
  suites y e2e.
- **Manual**: `quickstart.md` escenarios 4 y 9.

### Constitution Check (enmienda)

Sin violaciones. Filtros, pestañas, contador y redirecciones son estado/navegación de cliente sin
reglas de negocio nuevas ni cambios de contrato (I, III, V); no hay dependencias, servicios, endpoints
ni tablas nuevas (II, IV); se reutilizan consultas de notificaciones, cola offline y componentes/tokens
existentes con accesibilidad AA (UX); todo traza a FR-046/FR-060/FR-061 y SC-013/SC-014 (VI).

## Requirements Coverage

| Requirements | Dónde se resuelve |
|--------------|-------------------|
| FR-001–FR-014 | `data-model.md` (`Movement`), `movement_service`, `AmountKeypad`, `MovementForm`, `contracts/openapi.yaml` |
| FR-015–FR-021 | `movement_service` (totales/filtros), `/movements`, `MovementList`, `MonthTotals` |
| FR-022–FR-029 | `month_service`, `MonthlyClose`, `/months`, `MonthCloseBanner`, reglas de edición |
| FR-030–FR-036 | `category_service`, `Category`/`Product`, seed sin «Otros» y migración `012` (eliminación lógica), `CategoryManager`, `ProductField` |
| FR-037–FR-042 | `offline-queue.ts` (web/móvil), `client_id`, `contracts/offline-sync.md` |
| FR-043–FR-048 | Home web/móvil, `nav-items`, `notifications`, copy de entrada |
| FR-049–FR-052 | `Constitution Check`, i18n, `ux-checklist.md`, pruebas de accesibilidad |
| FR-053–FR-054 | wizard `MovementForm`/`MovementStep*` (web y móvil), `IconButton` `filled`, `app/(app)/(tabs)/movements.tsx`, `lib/finance/sounds.ts`, `contracts/movement-wizard.md` |
| FR-055 | `lib/finance/{context,cache}.ts`, `MovementForm`, `app/(app)/movements/new` y Movimientos (web y móvil), `CategoryManager`, `contracts/movement-wizard.md` §10 |
| FR-056–FR-057 | `MovementForm` y `MovementStep*` (web y móvil), `shared/i18n/{es,en}.json`, `contracts/movement-wizard.md` §1–§3/§9 |
| FR-003, FR-031, FR-033, FR-058–FR-059 | `CategoryGrid`, `MovementStepCategory`, `MovementForm`, `CategoryManager`, `CategoryManagerDialog` (web y móvil), modal de edición y acciones compactas en **Ajustes**, Movimientos sin acceso Categorías, `contracts/movement-wizard.md` §1–§2/§11–§12 |
| FR-060 / SC-013 | Sección plegable de filtros en Movimientos (web y móvil), botón **Filtros** con estado expandido/activo, `contracts/movement-wizard.md` §14 |
| FR-043 / FR-046 / FR-061 / SC-014 / SC-015 | Perfil con pestañas Perfil/Notificaciones, bandeja y contador en icono de Perfil, retiro de accesos duplicados, redirección de `/notifications`/push y Home sin botones retirados; `contracts/movement-wizard.md` §13 y Home |
| SC-001–SC-015 | Testing and Quality Gates + `quickstart.md` |

## Testing and Quality Gates

- **Backend**: `docker compose exec backend pytest`. Cubre:
  - seed de familias nuevas y existentes sin «Otros», migración `012` idempotente y conservación de
    movimientos/totales históricos de «Otros»;
  - montos `0`, negativos, dos decimales y fecha futura;
  - permisos de miembro/admin y aislamiento por familia;
  - ventana de gracia (día 7 editable, día 8 no), cierre manual y automático;
  - duplicados, papelera/restauración e idempotencia de `client_id`;
  - totales y desglose por rol;
  - categoría eliminada lógicamente, producto duplicado y producto en ingresos.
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
  petición única de categorías al alternar pestañas; la medición web (Playwright) y móvil (export web
  como proxy) está registrada en `quickstart.md` (escenario 11); la medición nativa con Maestro queda
  pendiente de dispositivo/emulador.
- **Catálogo en el paso 1 (FR-003, FR-031, FR-033, FR-058–FR-059, SC-012)**: en web y móvil, la
  cuadrícula no contiene tarjeta **Nueva categoría** ni «Otros»; al final aparecen **Nueva categoría** y
  **Ajustes** solo a administradores; las tarjetas tienen dos líneas centradas (icono y nombre con
  truncado/nombre accesible); **Nueva categoría** muestra solo tipo + nombre/icono/color sin listado;
  **Ajustes** muestra filas con icono, título, cantidad de productos y acciones compactas de icono
  **Editar**/**Eliminar** (sin **Archivar**); editar abre un modal con nombre/icono/color; eliminar
  conserva los movimientos visibles y retira la categoría del listado; refresca la cuadrícula y conserva
  el borrador; Movimientos no muestra el acceso **Categorías**
  pero su filtro por categoría sigue operativo; e2e, `jest-axe` y migración cubiertos.
- **Tokens/UI**: `node scripts/check-shared.mjs` y `node scripts/check-ui.mjs` sin deriva ni
  literales visuales nuevos.
- **Filtros plegables y notificaciones en Perfil (FR-046, FR-060–FR-061, SC-013–SC-014)**: en web y
  móvil, sección de filtros oculta por defecto, alternancia con **Filtros**, indicador de filtros
  activos y valores conservados al ocultar; Movimientos sin notificaciones, Inicio sin fila y web sin
  campana; Perfil con identidad + pestañas y pestaña inicial según no leídas; `/notifications` y push
  abren **Notificaciones**; abrir la pestaña no marca leídas; badge en el icono de Perfil con número de
  no leídas (servidor + pendientes locales) que baja y desaparece en cero; `jest-axe`, e2e y paridad
  web/móvil.
- **i18n**: paridad `es`/`en` y ausencia de claves sin traducir; `node scripts/generate-shared.mjs`
  actualiza los catálogos generados.
- **Contrato**: validar `contracts/openapi.yaml` contra los endpoints implementados.

## Risks and Mitigations

| Riesgo | Impacto | Mitigación |
|--------|---------|------------|
| La zona horaria del período no coincide con la del usuario y cierra el mes antes/después | Medio | `APP_TIMEZONE` explícita, documentada y usada por backend y scheduler; el cliente muestra fechas locales y el backend decide |
| Cierre manual irreversible ejecutado por error | Alto | Solo admin, confirmación que nombra el mes/familia, endpoint idempotente y registro en `MonthlyClose` |
| Cola offline duplica movimientos al reintentar | Alto | `client_id` único por familia + respuesta idempotente; pruebas de reintento y doble envío |
| Categoría eliminada lógicamente durante la cola offline | Medio | `409 category_not_available`; el alta queda huérfana y se reasigna desde la notificación |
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
| Catálogo cacheado obsoleto tras mutar categorías | Medio | `CategoryManager`/`MovementForm` invalidan la caché de categorías (memoria, almacenamiento y versión en vuelo) tras crear, editar o eliminar lógicamente; pruebas de flujo y tarea de verificación |
| Caché compartida entre usuarios o usada tras `401`/`403` | Alto | Claves y mapas en memoria por `user.id`; un fallo de autenticación no cae a la caché y sigue `useAuthGuard`; `resetFinanceContextForTests` aísla las pruebas |
| Medición de rendimiento del wizard | Bajo | Medición web y móvil (export web) registrada en `quickstart.md` (T171); la medición del binario nativo con Maestro/`adb` queda pendiente de un dispositivo o emulador |
| Pérdida accidental de un borrador al pulsar X | Medio | Decisión explícita de la spec: cancelar descarta de inmediato como el actual Cancelar; la X está separada de las acciones primarias y deshabilitada mientras se guarda; pruebas cubren cancelación desde los tres pasos |
| Duplicidad entre X y el Cancelar inferior del paso 1 | Bajo | Tarea explícita de retirar el botón **Cancelar** inferior en web y móvil; pruebas verifican que solo queda la X |
| Migración de retiro de «Otros» afecta familias existentes | Medio | Actualización solo de `archived_at` (sin borrado), idempotente, con backup previo y pruebas de que movimientos y totales históricos se conservan; la semilla nueva omite las claves |
| Retirar el acceso «Categorías» de Movimientos deja sin gestor | Medio | Los botones **Nueva categoría** y **Ajustes** del paso 1 abren sus pantallas dentro del wizard (crear; editar/eliminar lógicamente); la ruta `/movements/categories` sigue disponible para enlaces directos y el estado `adminOnly` |
| Las pantallas de categorías pierden el borrador del movimiento | Alto | Viven dentro del wizard y no desmontan `MovementForm`; pruebas de edición abren/cierran las pantallas y crean/renombran/eliminan conservando paso, tipo y valores |
| Las pantallas de categorías desbordan o quedan inaccesibles con teclado abierto | Alto | `Dialog` acota altura y desplaza el cuerpo (`ScrollView`/`KeyboardAvoidingView` en móvil); pruebas RNTL y e2e web de ambas pantallas; la pantalla de alta no incluye listado y **Ajustes** no incluye alta |
| Eliminar una categoría con movimientos pierde histórico | Alto | **Eliminar** es borrado lógico (`archived_at`) con confirmación que nombra la categoría; se conservan movimientos, nombre y totales; prueba backend y de flujo que verifica que desaparece de listados sin borrar filas |
| «Nueva categoría» sigue mostrando el listado o acciones de gestión | Medio | Prueba de componente/e2e que verifica ausencia de lista y de botones editar/eliminar/archivar en esa pantalla; **Ajustes** es la única que lista categorías |
| Miembro ve o usa la gestión de categorías | Medio | Los botones solo se renderizan para admin; el backend sigue devolviendo `403 admin_only`; la ruta directa muestra la explicación `adminOnly`; pruebas de permisos en web/móvil |
| Nombres largos se truncan y ocultan información | Bajo | Truncado con elipsis más nombre completo accesible (`title` web / `accessibilityLabel` móvil) en tarjetas y filas; prueba con nombre largo; revisión a 200 % de zoom |
| Semilla/migración y frontend desincronizados al desplegar | Medio | Desplegar primero backend + migración `012` (idempotente) y luego web/móvil; la UI oculta «Otros» por catálogo activo y no depende de que el cliente lo borre |
| El contador de Perfil se desincroniza de la bandeja o muestra un valor obsoleto | Medio | El badge y la bandeja comparten la misma fuente reactiva (`serverUnread + pendientes + huérfanos`); al marcar leídas se invalida/actualiza el estado y las pruebas verifican la bajada y desaparición en cero |
| `/notifications` o push dejan al usuario fuera de Perfil o en la pestaña equivocada | Medio | Redirección única a Perfil con parámetro/estado inicial **Notificaciones**; pruebas de componente y e2e para ruta directa, push y apertura normal; la pestaña inicial se decide con las no leídas de la fuente compartida |
| Abrir Perfil marca avisos como leídos por accidente | Medio | La pestaña **Notificaciones** no dispara `markAllRead` ni `markRead` al montar; pruebas negativas de contador y peticiones |
| Filtros ocultos parecen perdidos o se limpian al plegar | Medio | El estado de filtros vive fuera de la sección plegable; solo se oculta el render; pruebas de historial filtrado y del indicador en el botón |
| Badge sin nombre accesible o fuera de área táctil | Medio | Badge con etiqueta accesible que incluye el número, touch ≥ 44 en el destino y contraste por tokens; pruebas RNTL/web y `jest-axe` |
| Se conserva algún acceso antiguo a notificaciones | Bajo | Pruebas explícitas de ausencia en Movimientos web/móvil, Inicio móvil y `TopAppBar` web; la ruta antigua solo redirige |
| Quedan botones retirados en Home o desaparecen accesos necesarios | Medio | Pruebas web/móvil/e2e de ausencia de **Ver familia**, **Editar perfil** y **Abrir ajustes** en Home, y de que familia, perfil y ajustes siguen alcanzables desde la navegación o la pestaña **Perfil** |
| El orden de pestañas cambia la pestaña inicial por accidente | Medio | Pruebas de orden **Perfil** / **Notificaciones** junto a las de pestaña inicial (no leídas → **Notificaciones**; ninguna → **Perfil**; `?tab=notifications` → **Notificaciones**) |
| Botones de fila compactos quedan por debajo del área táctil mínima o sin nombre accesible | Alto | Contenedor visual compacto (32) dentro de un área táctil de 48, `aria-label`/`accessibilityLabel` **Editar**/**Eliminar**, pruebas de tamaño y `jest-axe`/RNTL |
| Modal de edición anidado pierde el foco, no cierra o no muestra errores | Medio | Reutilizar `Dialog` con título asociado, foco inicial/retorno y trampa de foco; error con reintento dentro del modal; pruebas web/RNTL/e2e |
| Editar categoría cambia movimientos históricos o pierde el borrador del wizard | Alto | `PATCH /categories/{id}` actualiza solo la categoría; modal y listado viven dentro del wizard sin desmontar `MovementForm`; pruebas de borrador y de histórico |
| Eliminar una categoría archiva/oculta sus movimientos por error | Alto | No se modifica `Movement` ni se añade estado de archivo a movimientos; prueba de que siguen visibles en Movimientos y en los totales con su nombre histórico |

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

En la enmienda 2026-12-18 (categorías en el wizard), actualizada el 2026-12-21, se mantiene el
veredicto: el retiro de «Otros» y la acción **Eliminar** aplican borrado lógico sin borrar y conservan
el histórico (I, III); no añade dependencias, endpoints ni servicios (II, IV); la autoridad de permisos
y mutaciones sigue en FastAPI (III, V); las pantallas reutilizan `CategoryManager`, `CategoryGrid`, el
catálogo cerrado de iconos y tokens existentes (UX); cada punto traza a
FR-003/FR-030/FR-031/FR-033/FR-058/FR-059 y SC-012 (VI).

En la enmienda 2026-12-22 (filtros plegables, notificaciones en Perfil y Home limpio) se mantiene el
veredicto: filtros plegables, pestañas de Perfil (orden **Perfil** / **Notificaciones**), contador en el
icono de Perfil, redirecciones y retirada de botones de Home son estado y navegación de cliente sin
reglas de negocio nuevas ni cambios de contrato (I, III, V); no añade dependencias, endpoints, tablas ni
servicios (II, IV); reutiliza las consultas existentes de notificaciones y cola offline y los
componentes/tokens existentes con accesibilidad AA (UX); cada punto traza a
FR-043/FR-046/FR-060/FR-061 y SC-013/SC-014/SC-015 (VI).

En la enmienda 2026-12-22 de **Ajustes** (modal de edición y acciones compactas) se mantiene el
veredicto: el modal y los botones compactos son presentación/estado de cliente sin reglas de negocio
nuevas ni cambios de API (I, III, V); no añade dependencias, endpoints, tablas ni servicios (II, IV);
reutiliza `Dialog`, selectores, `PATCH /categories/{id}` y tokens existentes con accesibilidad AA y
touch ≥ 44 (UX); cada punto traza a FR-031/FR-033/FR-059 y SC-012 (VI).

## Enmienda 2026-12-22 — Ajustes: edición en modal y acciones compactas

**Alcance**: FR-031, FR-033, FR-059 y SC-012 (clarificaciones de la sesión 2026-12-22). En el listado
de **Ajustes** (web y móvil), los botones **Editar** y **Eliminar** de cada fila se muestran más
pequeños y compactos; **Editar** abre un modal para cambiar nombre, icono y color de la categoría;
**Eliminar** mantiene el borrado lógico de la categoría y los movimientos se conservan visibles en
Movimientos y en los totales con su nombre histórico. Sin cambios de backend, API, esquema,
dependencias, tokens ni rutas.

### Technical Context (delta)

- **Backend/API**: sin cambios. `PATCH /categories/{id}` ya acepta `nombre`, `icono` y `color_rol`
  (`CategoryUpdate` + `category_service.update_category`), y `POST /categories/{id}/archive` sigue
  siendo el borrado lógico de la categoría. Los movimientos no se modifican ni se archivan.
- **UI web**: `CategoryManager` (modo `settings`) sustituye la edición inline por un `Dialog` de edición
  con `TextField`, `IconPicker`, `ColorPicker` y acciones Guardar/Cancelar. Los botones de fila usan un
  contenedor visual compacto (32) con icono de 18 y un área táctil de 48 (`min-h-12 min-w-12`).
- **UI móvil**: paridad con `Dialog` sobre el panel existente; el botón conserva el `Pressable` de
  48 con `hitSlop` y un círculo visual interior de 32 (`spacing[8]`) con icono `iconSize.sm` (18).
- **i18n**: `finance.categories.edit` (**Editar**/Edit) y `finance.categories.editTitle`
  (**Editar categoría**/Edit category); `finance.categories.rename` deja de usarse en la UI. Copy es/en
  completo y regenerado en `messages.generated.ts`.
- **Tokens**: solo `spacing`, `shape`, `touchTarget`, `iconSize`, roles de color y componentes
  existentes; sin valores crudos ni tokens nuevos.

### Diseño

1. **Fila de Ajustes**: se conserva una sola fila con icono, bloque de dos líneas (título y cantidad de
   productos) y dos botones de icono compactos a la derecha: **Editar** (`Pencil`) y **Eliminar**
   (`Trash2`). El tamaño visual se reduce (círculo/contenedor 32 e icono 18) manteniendo un área táctil
   de 48 (≥ 44) sin solapamiento, foco visible, nombre accesible y sin texto visible.
2. **Modal de edición**: pulsar **Editar** abre un modal titulado **Editar categoría** con los valores
   actuales de nombre (máximo 40 caracteres en UI), icono y color de la categoría. Incluye
   Guardar/Cancelar y cierre accesible; en web atrapa el foco y al cerrar lo devuelve al botón **Editar**.
   Guardar valida nombre no vacío e icono/color del catálogo permitido, llama a
   `PATCH /categories/{id}` con `{ nombre, icono, color_rol }`, invalida/refresca la caché y actualiza
   la fila y la cuadrícula; conserva movimientos históricos y el borrador/tipo activo del wizard. Un
   error se muestra dentro del modal con reintento y sin cerrarlo; cancelar/cerrar no llama a la API.
3. **Eliminar categoría**: sin cambios de contrato ni de movimientos. La confirmación nombra la
   categoría, llama a `POST /categories/{id}/archive` y retira la fila de **Ajustes** y la categoría de
   la cuadrícula; los movimientos siguen visibles en Movimientos y en los totales con su nombre
   histórico. No existe acción separada **Archivar**.
4. **Accesibilidad y estado**: modal con título asociado, foco inicial en el nombre, trampa de foco en
   web y retorno al disparador; `aria-modal`/`accessibilityViewIsModal` con el `Dialog` existente;
   botones con `aria-label`/`accessibilityLabel` **Editar**/**Eliminar** y touch ≥ 44; estados de
   carga/error/éxito en live regions y sin jerga de modelo.

### Archivos

- **Web**: `frontend-web/components/finance/CategoryManager.tsx`, `frontend-web/components/ui/IconButton.tsx`
  (o contenedor compacto local sin cambiar el contrato del componente), `frontend-web/__tests__/category-manager.test.tsx`,
  `frontend-web/e2e/specs/finance.spec.ts` y `a11y-keyboard.spec.ts` si aplica.
- **Móvil**: `frontend-mobile/components/finance/CategoryManager.tsx`,
  `frontend-mobile/components/ui/IconButton.tsx` (o contenedor visual local),
  `frontend-mobile/__tests__/category-manager.test.tsx`.
- **Copy y docs**: `shared/i18n/{es,en}.json` + artefactos regenerados, `spec.md`, `plan.md`,
  `research.md`, `data-model.md`, `contracts/movement-wizard.md` §9/§11, `quickstart.md` escenario 13 y
  `ux-checklist.md`.

### Matriz de estados

| Estado | Comportamiento |
| --- | --- |
| Listado de Ajustes | Filas activas del tipo; botones compactos **Editar** y **Eliminar** con icono de 18 y touch ≥ 44 |
| Modal de edición abierto | Campos con nombre, icono y color actuales; foco en nombre; título **Editar categoría**; Guardar/Cancelar |
| Guardando edición | Acciones deshabilitadas con progreso local; no se cierra el modal hasta completar |
| Edición exitosa | Fila y cuadrícula actualizadas, caché invalidada, modal cerrado, foco de vuelta en **Editar** y mensaje de éxito accesible |
| Error al guardar | Mensaje dentro del modal con acción **Reintentar**; el modal permanece abierto y conserva los valores |
| Cancelar/cerrar edición | No llama a la API, no cambia la categoría ni el borrador del wizard; devuelve el foco al botón **Editar** |
| Eliminar | Confirmación que nombra la categoría; al confirmar desaparece de **Ajustes** y de la cuadrícula; movimientos visibles y totales intactos |
| Pantalla pequeña / teclado | Modal y listado dentro de la altura visible con scroll y adaptación al teclado; controles y cierre alcanzables |
| Miembro / solo lectura | Sin botones de gestión; la ruta directa conserva `adminOnly` |

### Pruebas

- **Web (Jest/RTL + `jest-axe`)**: **Editar** abre el modal con nombre/icono/color; guardar llama a
  `PATCH /categories/{id}` con los tres campos, actualiza fila/cuadrícula e invalida caché; cancelar no
  llama a la API y devuelve el foco; error dentro del modal con reintento; botones compactos con
  nombre accesible y touch ≥ 44; **Eliminar** retira la categoría sin tocar movimientos; `jest-axe` sin
  violaciones.
- **Móvil (Jest/RNTL)**: paridad del modal de edición y botones compactos; `accessibilityLabel`
  **Editar**/**Eliminar**, área táctil ≥ 44, error dentro del modal, cancelar sin API y borrador intacto.
- **e2e web (Playwright)**: abrir **Ajustes**, comprobar botones compactos de fila, editar nombre, icono
  y color en modal y ver el cambio en la fila/cuadrícula; cancelar no guarda; eliminar conserva los
  movimientos visibles y el histórico; sin desbordes a 320 px.
- **Manual**: `quickstart.md` escenario 13 y `ux-checklist.md`.

### Constitution Check (enmienda)

Sin violaciones. El modal y los botones compactos son estado y presentación de cliente; el backend
sigue siendo autoridad de validación y permisos (I, III, V); no añade dependencias, endpoints, tablas ni
servicios (II, IV); reutiliza `Dialog`, selectores, `PATCH /categories/{id}` y tokens existentes con
accesibilidad AA y touch ≥ 44 (UX); todo traza a FR-031/FR-033/FR-059 y SC-012 (VI).

## Complexity Tracking

*No violations - tracking not needed.*