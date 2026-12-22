# Quickstart: Registro de ingresos y gastos por categorías

**Feature**: 004-registro-gastos-ingresos
**Date**: 2026-11-30

Guía para levantar y validar la funcionalidad end-to-end. No contiene implementación: los detalles de
esquema están en [`data-model.md`](./data-model.md), los endpoints en
[`contracts/openapi.yaml`](./contracts/openapi.yaml) y la cola en
[`contracts/offline-sync.md`](./contracts/offline-sync.md).

## Prerequisites

- Docker y Docker Compose.
- `pnpm` 12.x.
- Sesión iniciada con Google en web y móvil (la feature requiere familia y membresía activa).
- Una familia de prueba con al menos un **admin** y un **miembro** (dos cuentas Google distintas).
- Para push en móvil: build nativo con `expo-dev-client` y un dispositivo/emulador.

## Setup

1. Levantar servicios.
   ```bash
   docker compose up -d
   ```
2. Aplicar migraciones (crea las tablas y siembra las categorías de las familias existentes).
   ```bash
   docker compose exec backend alembic upgrade head
   ```
3. Regenerar artefactos compartidos (i18n, claves de error, tokens).
   ```bash
   node scripts/generate-shared.mjs
   ```
4. Web:
   ```bash
   cd frontend-web && pnpm install && pnpm run dev
   ```
5. Móvil:
   ```bash
   cd frontend-mobile && pnpm install && pnpm start
   ```

## Comprobaciones automáticas

```bash
# Backend
docker compose exec backend pytest

# Web
cd frontend-web && pnpm run lint && pnpm run typecheck && pnpm test

# Móvil
cd frontend-mobile && pnpm run lint && pnpm run typecheck && pnpm test

# Tokens, UI compartida e i18n
node scripts/check-shared.mjs
node scripts/check-ui.mjs

# E2E web de Movimientos, accesibilidad y responsive
cd frontend-web && pnpm run test:e2e --grep "Movimientos \(e2e\)"
cd frontend-web && pnpm run test:e2e --grep "Accesibilidad|Movimientos responsive"

# Rendimiento del wizard web (T171; escribe e2e/.artifacts/perf-wizard.json)
cd frontend-web && pnpm run test:e2e --grep "Rendimiento del wizard"
```

Resultado esperado: todas las suites en verde, sin deriva de tokens ni claves i18n faltantes; el e2e
de Movimientos recorre el wizard de tres pasos (alta, historial, cierre y sincronización offline), las
pruebas de web y móvil cubren los pasos, la descripción plegable, el guardado con `✓`, el copy
**Atrás** del wizard y la cancelación con **X** en cualquier paso, y las pruebas móviles de sonido
cubren primer plano, modo silencio y fallo tolerado. Las pruebas de flujo cubren el render inmediato con
categorías cacheadas y la petición única del catálogo al alternar Gastos/Ingresos. El barrido de
accesibilidad y responsive cubre `/movements`, `/movements/new`, `/movements/categories` y
`/notifications`.

## Escenarios de validación manual

### 1. Semilla de categorías (US4, FR-030)

- **Familia existente**: tras `alembic upgrade head`, `GET /api/v1/categories` devuelve las 10
  categorías de gasto y las 5 de ingreso activas; las categorías «Otros» existentes quedan eliminadas
  lógicamente (`archived_at`, no se borran filas) y sus movimientos históricos conservan nombre y
  totales.
- **Familia nueva**: crear una familia con una cuenta nueva; el catálogo aparece poblado de inmediato
  sin «Otros».
- **Seeder idempotente**: repetir la migración no duplica categorías (`seed_key` único) ni reactiva
  «Otros».

### 2. Alta rápida con wizard (US1, SC-001, FR-053)

1. Abrir **Movimientos** → **+** (en móvil, botón circular relleno con etiqueta accesible
   **Registrar movimiento**).
2. Paso 1: verificar las pestañas **Gastos** e **Ingresos** arriba de la cuadrícula, que cada tarjeta
   muestra **exactamente dos líneas centradas** (icono arriba y nombre abajo, truncado con elipsis si
   no cabe y nombre completo accesible) y que tocar una categoría avanza automáticamente al paso 2. Al
   final del listado aparecen, solo para administradores, dos botones separados: **Nueva categoría** y
   **Ajustes**; «Otros» no aparece.
3. Paso 2: comprobar el orden **Fecha → Producto → Descripción**. La fecha permite cualquier pasado y
   bloquea el futuro; el producto solo existe en Gastos; la descripción arranca **plegada** y la flecha
   la despliega y la pliega.
4. Pulsar **Continuar**: se habilita el paso 3 con el teclado (dígitos, `+`, `-`, `=`, `✓`).
5. Encadenar `2500 + 1300 + 800`: el botón muestra `=`; pulsarlo resuelve; al quedar sin operación
   muestra `✓`; pulsarlo guarda `4600.00`.
6. Confirmar que **no hay un botón de guardar separado** del teclado.
7. Probar monto `0` o resultado negativo: `✓` no guarda y explica el motivo.
8. Pulsar **Atrás** y volver a avanzar: los valores siguen intactos.
9. Guardar con todos los campos válidos: confirmación local, aparece en el historial y en los totales.

Resultado esperado: alta en ≤ 15 s y ≤ 4 toques; el movimiento aparece agrupado en su día.

### 3. Aviso de duplicado (US1.9, FR-014)

- Registrar dos veces el mismo día, monto y categoría: el segundo intento muestra un aviso **no
  bloqueante**; continuar guarda igual.
- Reintentar con `allow_duplicate=false` vía API devuelve `409 duplicate_movement`.

### 4. Historial y totales (US2, SC-007)

- Abrir **Movimientos** (web o móvil): la sección de filtros está **oculta** por defecto y la fila
  superior muestra a la derecha el botón de icono **Filtros**.
- Pulsar **Filtros**: se muestra la sección con categoría, producto, integrante (solo admin) y búsqueda.
  Pulsarlo de nuevo la oculta; los filtros aplicados siguen filtrando el historial y el botón pasa a
  **Filtros (activos)** con un indicador visual.
- Verificar que **no existe** el botón/entrada **Categorías** en la pantalla (web ni móvil).
- Verificar agrupado por día con subtotal en cada encabezado.
- Con la sección de filtros abierta, filtrar por categoría y por producto; buscar por texto en
  nota/producto. El filtro por categoría se conserva aunque el acceso al gestor ya no esté en Movimientos.
- **Miembro**: solo ve sus movimientos con su subtotal; los totales consolidados aparecen aparte.
- **Admin**: ve toda la familia y puede filtrar por autor.
- Mes sin movimientos: estado vacío con título, explicación y acción de registro.

### 5. Ventana de gracia y cierre (US3, SC-003, SC-008)

- Editar/eliminar un movimiento del mes corriente: se actualiza historial y totales.
- Abrir la edición: el mismo wizard de 3 pasos arranca en el paso 1 con la categoría actual; la
  descripción aparece **plegada** aunque tenga texto y se guarda sin desplegarla; guardar con `✓`.
- Eliminar: papelera con **deshacer** durante unos segundos.
- Miembro edita movimiento ajeno: acción no disponible y se explica.
- Con la fecha simulada en los primeros 7 días del mes, editar/agregar movimientos del mes anterior:
  permitido.
- Con la fecha simulada en el día 8, lo anterior se rechaza (backend incluido) y el mes queda en solo
  lectura. Al abrir un movimiento de ese mes, el wizard permite revisar los tres pasos con
  **Continuar/Atrás**, sin controles editables ni `✓`.
- **Admin** pulsa **Cierre de mes**: el mes se bloquea para todos y desaparecen banner y push.
- Segundo intento de cierre: idempotente, sin error visible.

### 6. Catálogo (US4)

- Admin abre el wizard de alta y pulsa **Nueva categoría** al final del paso 1: se abre dentro del
  wizard la pantalla de alta con tipo de movimiento y nombre/icono/color, sin listado de categorías ni
  acciones de gestión. Al crear una categoría del tipo activo queda disponible para toda la familia,
  vuelve al paso 1 conservando el borrador y el tipo activo, y aparece en la cuadrícula para
  seleccionarla.
- Admin pulsa **Ajustes** al final del paso 1: se abre dentro del wizard la pantalla con tipo de
  movimiento y el listado de categorías activas de ese tipo. Cada fila muestra icono, título, cantidad
  de productos y botones compactos de icono **Editar** y **Eliminar**; no hay **Archivar** ni **Nueva
  categoría** dentro del listado.
- Admin edita una categoría desde su fila: se abre un modal con nombre, icono y color; al guardar
  cambian la fila y la cuadrícula sin alterar movimientos históricos; cancelar no guarda.
- Admin elimina lógicamente una categoría con movimientos: la confirmación nombra la categoría, deja
  de ofrecerse en el alta y desaparece de **Ajustes** y del wizard; los movimientos siguen visibles en
  Movimientos, conservan su nombre y siguen contando en los totales.
- Miembro: no ve **Nueva categoría** ni **Ajustes**; si llega a `/movements/categories` por enlace
  directo, se le explica que solo el administrador gestiona el catálogo.
- Miembro escribe un producto nuevo: se sugieren existentes y no se crea duplicado por
  mayúsculas/acentos.
- Filtrar historial por el producto creado.

### 7. Home (US5, FR-043/FR-048)

- Con movimientos del mes, Home muestra balance, desglose por categoría y último movimiento.
- Admin: desglose familiar. Miembro: desglose propio + totales familiares aparte.
- La tarjeta "Finanzas en camino" ya no existe y el copy de bienvenida/login no anuncia finanzas
  futuras.
- Web: existe la entrada **Movimientos** en la navegación. Móvil: existe como pestaña.
- En web y móvil, Home no muestra los botones **Ver familia**, **Editar perfil** ni **Abrir ajustes**;
  familia, perfil y ajustes siguen alcanzables desde la navegación principal y la pestaña **Perfil**.

### 8. Offline (US6, SC-005/SC-006)

- Con la red desactivada, registrar un gasto: queda pendiente y visible como tal.
- Intentar editar/eliminar sin red: bloqueado con explicación.
- Recuperar la red: se sincroniza solo y aparece en el historial.
- Eliminar lógicamente la categoría de un pendiente desde otra cuenta antes de reconectar: al
  sincronizar aparece la notificación de huérfano que abre la edición con categoría vacía; al
  reasignar, completa.
- Pendiente con fecha de un mes ya cerrado: no sincroniza hasta ajustar fecha o categoría.

### 9. Notificaciones en Perfil (US7, FR-046, FR-061, SC-014)

- Durante los primeros 7 días, el **admin** ve el banner de cierre y recibe push (si otorgó permiso).
- Un **miembro** no recibe avisos de cierre.
- En web y móvil, abrir **Perfil** muestra arriba avatar, nombre, email y rol y debajo las pestañas
  **Perfil** y **Notificaciones** (en ese orden). La bandeja con avisos de cierre y pendientes/huérfanos,
  su contador de no leídas, acciones por aviso y **Marcar todas como leídas** vive en **Notificaciones**;
  **Editar perfil**, **Editar avatar**, **Ajustes** y **Cerrar sesión** viven en **Perfil**.
- Sin destino explícito, Perfil abre **Notificaciones** si hay no leídas (servidor o pendientes locales)
  y **Perfil** si no hay ninguna. Abrir la pestaña **Notificaciones** no marca avisos como leídos; el
  contador baja al abrir un aviso o pulsar **Marcar todas como leídas**.
- El icono de **Perfil** de la navegación (web y móvil) muestra el número de no leídas (servidor +
  pendientes locales + huérfanos), con nombre accesible; baja al marcar como leídas y desaparece en cero.
- No existe sección de notificaciones en **Movimientos** (web y móvil), ni fila **Notificaciones** en
  Inicio móvil, ni campana en la barra superior web.
- Navegar a `/notifications` o tocar una notificación push abre Perfil en la pestaña **Notificaciones**.
- Tocar un huérfano desde la bandeja abre su edición con categoría vacía; al reasignar, completa.
- Tras el Cierre de mes, desaparecen banner y push para toda la familia.

### 10. Botón `+` y sonidos en móvil (FR-053, FR-054)

- En Movimientos, el `+` es un botón circular relleno con el color primario, icono sobre el primario,
  toque ≥ 44 y nombre accesible **Registrar movimiento**; conserva su posición en el encabezado.
- Al pulsarlo suena un efecto breve de agregar y se abre el wizard en el paso 1.
- Con el dispositivo en **modo silencio/vibración**, el `+` no suena pero el wizard se abre igual; con
  la app en segundo plano, no suena.
- Al guardar con `✓` suena un efecto de confirmación **distinto** (también al encolar un alta sin
  conexión); no suena ante error de validación, error de red no encolado ni al mostrar el aviso de
  duplicado. Al confirmar **Guardar igual**, suena cuando el guardado se completa.
- Simular un fallo de audio (o denegar/romper el módulo): la navegación y el guardado continúan sin
  error visible.

### 11. Arranque rápido del wizard (FR-055, SC-011)

- Abrir **Movimientos** una vez (calienta familia y catálogo) y luego abrir el alta: el paso 1 aparece
  con las categorías de inmediato, sin indicador bloqueante, mientras se revalidan los datos.
- En la pestaña de red (web) o logs de peticiones (móvil), comprobar que historial y alta comparten
  las peticiones en vuelo: no se repiten `GET /family` ni `GET /categories` por navegar entre ambos.
- En el paso 1, alternar **Gastos** / **Ingresos** varias veces: no se repite `GET /categories`; el
  catálogo completo se pidió una vez sin `tipo`.
- Como administrador, crear, editar o eliminar lógicamente una categoría desde las pantallas del
  paso 1 y volver a abrir el alta: el catálogo revalida y refleja el cambio (la categoría eliminada
  deja de ofrecerse; la nueva aparece).
- Con caché disponible y sin red: el paso 1 sigue mostrando el catálogo cacheado y el alta offline
  funciona según el escenario 8. Sin caché y con error de red: se mantiene el estado de error con
  reintento. Con sesión caducada (`401`/`403`): no se muestra la caché y aplica `useAuthGuard`.
- Revisar que la caché de un usuario no aparece al iniciar sesión con otra cuenta en el mismo
  dispositivo.
- Medición (T171, 2026-12-18): Playwright en web y export web de la app móvil
  (`frontend-mobile/scripts/measure-wizard-web.mjs`) como proxy del binario en un entorno sin
  `adb`/emulador/Maestro. Mediana de 3 ejecuciones en local (backend E2E en Docker, Chromium 159
  headless, 390×844 en móvil):

  | Plataforma | Fría / línea base (sin caché, entrada directa) | Caliente / resultado (historial → alta) | GET /families/me | GET /categories | GET /categories al alternar pestañas |
  | --- | ---: | ---: | ---: | ---: | ---: |
  | Web (Next producción) | 134 ms (208, 125, 134) | 76 ms (83, 76, 65) | 1 | 1 | 0 |
  | Móvil (export web, proxy) | 851 ms (882, 851, 837) | 359 ms (359, 370, 356) | 1 | 1 | 0 |

  - Web: `cd frontend-web && pnpm run test:e2e --grep "Rendimiento del wizard"` (escribe
    `frontend-web/e2e/.artifacts/perf-wizard.json`).
  - Móvil: exportar con `EXPO_PUBLIC_API_URL=http://localhost:8001 pnpm exec expo export --platform web --output-dir /tmp/kitho-mobile-web`,
    levantar/sembrar el stack E2E (`docker-compose.e2e.yml`, puerto 8001) y ejecutar
    `node scripts/measure-wizard-web.mjs` desde `frontend-mobile`.
  - Marcas: `kitho:wizard:open`, `kitho:wizard:step1-ready` y `kitho:perf:start` en web y móvil.
  - La medición nativa con Maestro/`adb` queda pendiente de un dispositivo o emulador: este entorno no
    tiene `adb`, Java, emulador ni `/dev/kvm`. El export web ejecuta el mismo `MovementForm`, contexto
    de finanzas y capa de red, por lo que sirve como proxy reproducible.
  - La medición destapó y se corrigió un doble `GET /categories` al montar el wizard (la petición
    prefetcheada se comparte con `MovementForm`) y una revalidación extra del historial móvil al
    navegar (`useAuthGuard` reutiliza la sesión si no cambió y el historial depende de `userId`).

Resultado esperado: apertura con caché sin bloqueo, ≤ 2 peticiones paralelas compartidas por apertura,
una sola petición de catálogo por sesión de wizard y catálogo actualizado tras mutaciones.

### 12. Copy Atrás y cancelar con X (FR-056, FR-057)

- Abrir el alta y avanzar al paso 2: el botón secundario de retroceso dice **Atrás** (en inglés
  **Back**), no «Volver»; lo mismo en el paso 3. El resto de la app conserva «Volver».
- Comprobar que la **X** está en la parte superior derecha del wizard en los pasos 1, 2 y 3, tiene
  nombre accesible **Cancelar**, foco visible y área táctil ≥ 44.
- Pulsar la X en el paso 1, en el paso 2 y en el paso 3 (con datos ya capturados): en todos los casos
  vuelve al historial de inmediato, sin diálogo de confirmación y sin guardar el borrador.
- Verificar que ya no existe el botón **Cancelar** inferior del paso 1, en web ni en móvil.
- En edición, pulsar la **X** y comprobar que vuelve al historial sin modificar el movimiento; con el
  guardado en curso la X aparece deshabilitada.

Resultado esperado: una única acción de cancelar (X) disponible en todo el wizard, descarte inmediato
del borrador y copy **Atrás** solo en el wizard.

### 13. Catálogo en el paso 1, pantallas Nueva categoría y Ajustes (FR-003, FR-031, FR-033, FR-058, FR-059, SC-012)

- **Admin en el paso 1 (tarjetas y botones)**: en Gastos e Ingresos la cuadrícula contiene solo
  tarjetas de categoría; «Otros» no aparece y no hay tarjeta **Nueva categoría**. Cada tarjeta muestra
  **exactamente dos líneas centradas**: icono en la línea 1 y nombre en la línea 2; con un nombre largo
  (por ejemplo «Alimentación y bebidas fuera de casa») se trunca con elipsis y el nombre completo sigue
  accesible (hover/`title` en web, lector de pantalla en móvil). Al final del listado, fuera de la
  rejilla, hay dos botones separados: **Nueva categoría** (`Plus`) y **Ajustes** (`Settings`), ambos
  alcanzables con teclado y touch ≥ 44.
- **Pantalla Nueva categoría**: pulsar **Nueva categoría** abre dentro del wizard una pantalla titulada
  **Nueva categoría** con la sección de tipo de movimiento (inicializada en el tipo activo) y la
  tarjeta de nombre, icono y color con guardar/cancelar. No muestra listado de categorías ni acciones de
  editar/eliminar/archivar. Crear actualiza la cuadrícula, vuelve al paso 1 con el borrador y el
  tipo activo intactos y permite seleccionar la nueva categoría; cancelar/cerrar vuelve al paso 1 sin
  cambios.
- **Pantalla Ajustes**: pulsar **Ajustes** abre dentro del wizard una pantalla titulada **Ajustes** con
  la sección de tipo de movimiento (inicializada en el tipo activo) y el listado de categorías activas
  de ese tipo. Cada categoría ocupa una sola fila: icono, bloque de texto de dos líneas (título y
  cantidad de productos) y botones compactos de icono **Editar** (`Pencil`) y **Eliminar** (`Trash2`),
  más pequeños (icono 18 en contenedor visual 32), sin texto visible, con nombre accesible y área táctil
  ≥ 44. No hay **Archivar** ni **Nueva categoría** dentro del listado.
- **Editar**: pulsar **Editar** abre un modal titulado **Editar categoría** con nombre, icono y color
  actuales; guardar actualiza la fila y la cuadrícula sin alterar movimientos históricos. Cancelar o
  cerrar no guarda y devuelve el foco al botón **Editar**; un error se muestra dentro del modal con
  reintento y no cierra el modal.
- **Eliminar = borrado lógico**: pulsar **Eliminar** pide confirmación nombrando la categoría y
  explicando que el historial se conserva; al confirmar la categoría desaparece de **Ajustes** y de la
  cuadrícula, pero los movimientos siguen visibles en Movimientos y mantienen su nombre y los totales
  del mes no cambian.
- **Pantallas usables en pantalla pequeña / con teclado**: en móvil con teclado abierto o pantalla
  reducida ambas pantallas permanecen abiertas y dentro de la pantalla; título y cierre siguen visibles
  y el cuerpo se desplaza hasta tipo, campos, iconos, filas y acciones, que responden sin cerrar la
  pantalla. En web ambas pantallas también desplazan su contenido y permanecen dentro del viewport.
- **Borrador intacto**: en edición, abrir **Nueva categoría** o **Ajustes**, crear/editar/eliminar o
  cerrarlas y volver no pierde los valores capturados, el paso ni el tipo activo del wizard.
- **Miembro**: no ve **Nueva categoría** ni **Ajustes**; si abre `/movements/categories` directamente,
  ve la explicación de que solo el administrador gestiona el catálogo.
- **Movimientos**: no muestra el botón/entrada **Categorías**; el filtro por categoría sigue operativo.

Resultado esperado: el catálogo se gestiona desde el paso 1 sin perder el borrador; **Nueva
categoría** solo muestra el alta y **Ajustes** solo el listado en filas con icono, título, cantidad de
productos y acciones compactas de icono **Editar**/**Eliminar**; **Editar** abre un modal con nombre,
icono y color; **Eliminar** conserva visibles los movimientos y no existe **Archivar**; «Otros» deja de
ofrecerse y los nombres largos no rompen las tarjetas ni las filas.

## Criterios de salida

- `pytest` y las suites de web/móvil en verde.
- `check-shared` y `check-ui` sin deriva.
- Los 12 criterios de éxito de `spec.md` verificables: SC-001…SC-012.
- Copy **Atrás** del wizard y cancelación con **X** en los tres pasos comprobados en web y móvil
  (FR-056, FR-057).
- Catálogo en el paso 1 con botones **Nueva categoría** y **Ajustes** solo para admin, sin acceso
  **Categorías** en Movimientos, tarjetas de dos líneas y **Ajustes** en filas con eliminación lógica
  (FR-003, FR-031, FR-033, FR-058, FR-059, SC-012).
- Matriz de 8 estados cubierta en cada pantalla nueva (ver `ux-checklist.md`).
- Accesibilidad AA sin violaciones en las pantallas nuevas.
