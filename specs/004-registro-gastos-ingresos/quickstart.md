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

- **Familia existente**: tras `alembic upgrade head`, `GET /api/v1/categories` devuelve las 11
  categorías de gasto y las 6 de ingreso.
- **Familia nueva**: crear una familia con una cuenta nueva; el catálogo aparece poblado de inmediato.
- **Seeder idempotente**: repetir la migración no duplica categorías (`seed_key` único).

### 2. Alta rápida con wizard (US1, SC-001, FR-053)

1. Abrir **Movimientos** → **+** (en móvil, botón circular relleno con etiqueta accesible
   **Registrar movimiento**).
2. Paso 1: verificar las pestañas **Gastos** e **Ingresos** arriba de la cuadrícula y que tocar una
   categoría avanza automáticamente al paso 2.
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

- Abrir **Movimientos**: ver totales del mes de ingresos, gastos y balance.
- Verificar agrupado por día con subtotal en cada encabezado.
- Filtrar por categoría y por producto; buscar por texto en nota/producto.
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

- Admin crea una categoría de gasto con nombre e icono del catálogo: disponible para toda la familia.
- Admin la renombra: cambia el nombre visible sin alterar movimientos históricos.
- Admin la archiva con movimientos: deja de ofrecerse en el alta; los movimientos siguen contando.
- Miembro intenta gestionar el catálogo: acción inexistente con explicación.
- Miembro escribe un producto nuevo: se sugieren existentes y no se crea duplicado por
  mayúsculas/acentos.
- Filtrar historial por el producto creado.

### 7. Home (US5, FR-043/FR-048)

- Con movimientos del mes, Home muestra balance, desglose por categoría y último movimiento.
- Admin: desglose familiar. Miembro: desglose propio + totales familiares aparte.
- La tarjeta "Finanzas en camino" ya no existe y el copy de bienvenida/login no anuncia finanzas
  futuras.
- Web: existe la entrada **Movimientos** en la navegación. Móvil: existe como pestaña.

### 8. Offline (US6, SC-005/SC-006)

- Con la red desactivada, registrar un gasto: queda pendiente y visible como tal.
- Intentar editar/eliminar sin red: bloqueado con explicación.
- Recuperar la red: se sincroniza solo y aparece en el historial.
- Archivar la categoría de un pendiente desde otra cuenta antes de reconectar: al sincronizar aparece
  la notificación de huérfano que abre la edición con categoría vacía; al reasignar, completa.
- Pendiente con fecha de un mes ya cerrado: no sincroniza hasta ajustar fecha o categoría.

### 9. Notificaciones (US7)

- Durante los primeros 7 días, el **admin** ve el banner de cierre y recibe push (si otorgó permiso).
- Un **miembro** no recibe avisos de cierre.
- La bandeja muestra avisos de cierre y pendientes con contador de no leídas; tocar un huérfano abre su
  edición.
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
- Como administrador, crear/renombrar/archivar una categoría y volver a abrir el alta: el catálogo
  revalida y refleja el cambio (la categoría archivada deja de ofrecerse; la nueva aparece).
- Con caché disponible y sin red: el paso 1 sigue mostrando el catálogo cacheado y el alta offline
  funciona según el escenario 8. Sin caché y con error de red: se mantiene el estado de error con
  reintento. Con sesión caducada (`401`/`403`): no se muestra la caché y aplica `useAuthGuard`.
- Revisar que la caché de un usuario no aparece al iniciar sesión con otra cuenta en el mismo
  dispositivo.
- Medición (pendiente T171): ejecutar con Playwright y con Maestro/`adb` en dispositivo o emulador,
  registrar tiempos de apertura y número de peticiones antes/después en este apartado. En este entorno
  no hay `adb`/Maestro ni Chromium operativo (`libnspr4`), por lo que no hay cifras registradas.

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

## Criterios de salida

- `pytest` y las suites de web/móvil en verde.
- `check-shared` y `check-ui` sin deriva.
- Los 11 criterios de éxito de `spec.md` verificables: SC-001…SC-011.
- Copy **Atrás** del wizard y cancelación con **X** en los tres pasos comprobados en web y móvil
  (FR-056, FR-057).
- Matriz de 8 estados cubierta en cada pantalla nueva (ver `ux-checklist.md`).
- Accesibilidad AA sin violaciones en las pantallas nuevas.
