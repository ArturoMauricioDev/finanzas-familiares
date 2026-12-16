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
de Movimientos cubre alta, historial, cierre y sincronización offline, y el barrido de accesibilidad
y responsive cubre `/movements`, `/movements/new`, `/movements/categories` y `/notifications`.

## Escenarios de validación manual

### 1. Semilla de categorías (US4, FR-030)

- **Familia existente**: tras `alembic upgrade head`, `GET /api/v1/categories` devuelve las 11
  categorías de gasto y las 6 de ingreso.
- **Familia nueva**: crear una familia con una cuenta nueva; el catálogo aparece poblado de inmediato.
- **Seeder idempotente**: repetir la migración no duplica categorías (`seed_key` único).

### 2. Alta rápida con calculadora (US1, SC-001)

1. Abrir **Movimientos** → **+**.
2. Verificar las pestañas **Gastos** e **Ingresos** con catálogos separados.
3. En **Gastos**, tocar una categoría: se habilita el teclado con dígitos, `+`, `-` y botón `=`/`✓`.
4. Encadenar `2500 + 1300 + 800` y confirmar (`✓`): el monto guardado es `4600.00` (46.00 en moneda).
5. Confirmar que el botón muestra `=` mientras hay operación y `✓` cuando no.
6. Probar monto `0` o resultado negativo: no permite guardar y explica.
7. Abrir el botón **Hoy**: el calendario bloquea días futuros y permite cualquier pasado.
8. Verificar que el campo **producto** solo aparece en Gastos (en Ingresos no existe).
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
- Eliminar: papelera con **deshacer** durante unos segundos.
- Miembro edita movimiento ajeno: acción no disponible y se explica.
- Con la fecha simulada en los primeros 7 días del mes, editar/agregar movimientos del mes anterior:
  permitido.
- Con la fecha simulada en el día 8, lo anterior se rechaza (backend incluido) y el mes queda en solo
  lectura.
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

## Criterios de salida

- `pytest` y las suites de web/móvil en verde.
- `check-shared` y `check-ui` sin deriva.
- Los 10 criterios de éxito de `spec.md` verificables: SC-001…SC-010.
- Matriz de 8 estados cubierta en cada pantalla nueva (ver `ux-checklist.md`).
- Accesibilidad AA sin violaciones en las pantallas nuevas.
