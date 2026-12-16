# Contract: Cola offline y sincronización

**Feature**: 004-registro-gastos-ingresos
**Date**: 2026-11-30

Documento de contrato entre web, móvil y backend para el registro sin conexión. Cubre FR-037–FR-042,
FR-014, FR-040, FR-041 y SC-005/SC-006.

## Alcance

- Sin conexión **solo se permiten altas nuevas**. Editar y eliminar exigen red y se bloquean con
  explicación (FR-038).
- La cola es **local al dispositivo**; no se sincroniza entre dispositivos.
- Web: `localStorage` (clave `kitho.finance.queue.v1`).
- Móvil: `@react-native-async-storage/async-storage` (misma clave).
- Detección de red: evento `online`/`offline` en web; `expo-network` (`Network.addNetworkStateListener`)
  en móvil. Además, cualquier intento de envío fallido reintenta con backoff.

## Estructura de un elemento en cola

```json
{
  "client_id": "7f9c2f26-9a4e-4a9f-8f2e-2f4d1c6b9a10",
  "payload": {
    "tipo": "expense",
    "monto": "1234.50",
    "category_id": "uuid",
    "category_nombre": "Alimentación",
    "product_id": "uuid|null",
    "product_nombre": "Leche entera|null",
    "fecha": "2026-11-30",
    "nota": "compra semanal",
    "allow_duplicate": false
  },
  "created_at": "2026-11-30T12:00:00Z",
  "status": "pending",
  "attempts": 0,
  "last_error": null
}
```

Campos:

| Campo | Descripción |
|-------|-------------|
| `client_id` | UUID v4 generado en el dispositivo antes de enviar. Es la clave de idempotencia. |
| `payload.category_id` / `payload.product_id` | IDs elegidos offline (el catálogo se cachea localmente). |
| `payload.category_nombre` / `payload.product_nombre` | Copia para mostrar en la UI si el catálogo cambió. |
| `status` | `pending` (por enviar), `orphan` (conflicto de categoría/cierre, requiere acción), `syncing`. |
| `attempts` | Reintentos realizados (para backoff y diagnóstico). |
| `last_error` | Último `code` recibido del backend. |

Los montos se guardan como string para no perder precisión; la UI los formatea con `Intl`.

## Orden y disciplina de envío

1. Al detectar red, enviar la cola de una en una (FIFO por `created_at`).
2. Cada elemento usa `POST /movements` con su `client_id` y `allow_duplicate` según haya confirmado
   el usuario.
3. Respuestas:
   - `201` (creado) o `200` (ya existía por `client_id`) → eliminar de la cola; refrescar historial y
     totales.
   - `409 category_not_available` → marcar `orphan`, crear **notificación local** y detener el envío de
     ese elemento hasta que el usuario reasigne categoría (FR-040).
   - `409 period_closed` → marcar `orphan` con `last_error = period_closed`; la UI pide ajustar fecha o
     categoría antes de reintentar (FR-041).
   - `409 duplicate_movement` → marcar `orphan` con `orphan_reason = duplicate`; la UI ofrece
     «Guardar igual» (reactiva con `allow_duplicate = true`) o descartar. Nunca se elimina sin
     persistir.
   - `422` → error de datos; marcar `orphan` con `orphan_reason = needs_review` para corrección manual
     (no reintentar en bucle).
   - `401`/`403` → detener la sincronización; el guardián de sesión resuelve el login.
   - `5xx`/red → incrementar `attempts`, conservar en `pending` y reintentar con backoff exponencial
     (5 s, 10 s, 20 s, …, tope 5 min).
4. Al terminar (o vaciarse) la cola, notificar a la UI para que el badge y la lista se actualicen.

### Idempotencia

- El backend tiene `UNIQUE (family_id, client_id)` parcial.
- Si recibe un `client_id` ya registrado, **no crea** otro movimiento y devuelve el existente con
  `200`. Esto cubre reintentos tras un timeout en el que el POST sí llegó al servidor.
- `client_id` es único por dispositivo y familia; el servidor lo valida como UUID.

## Movimientos pendientes / huérfanos en la UI (FR-042)

- Los elementos en cola se muestran en el historial con la marca **pendiente de sincronizar**.
- La **bandeja de notificaciones** mezcla:
  - avisos de servidor (`month_close`), y
  - avisos locales derivados de la cola: `orphan` y `pending` con error recuperable.
- El badge cuenta no leídas de ambas fuentes.
- Tocar una notificación de movimiento huérfano abre `/movements/new?orphan={client_id}` con los
  datos del alta; el usuario elige una categoría activa y guarda el movimiento corregido.
- Al guardar el movimiento corregido se elimina la entrada huérfana de la cola y se crea el movimiento
  definitivo; nunca se persiste un movimiento sin categoría válida (SC-006).

## Categorías y productos offline

- El catálogo activo se cachea al último listado exitoso (`GET /categories` y
  `GET /categories/{id}/products`).
- El alta offline requiere al menos una categoría en caché para poder elegirla; si no hay catálogo
  cacheado, la pantalla lo explica y el registro espera a recuperar conexión.
- Un producto creado offline se envía dentro del mismo `POST /movements` únicamente si el usuario eligió
  uno ya existente; la creación de productos nuevos exige red (no está en la cola de altas).

## Límites y limpieza

- La cola no impone un tope fijo en esta versión; se conserva por usuario hasta que cada entrada se
  sincroniza o se descarta explícitamente.
- Al cerrar sesión se **conserva** la cola (asociada al `user_id`); si inicia sesión otro usuario en el
  mismo dispositivo, la cola del anterior no se envía con sus credenciales.
- Un elemento `orphan` no se descarta automáticamente: se conserva hasta que el usuario lo resuelva o lo
  elimine explícitamente desde la notificación.

## Casos de prueba

| Escenario | Resultado esperado |
|-----------|--------------------|
| Alta offline y reconexión | Se envía sola y aparece en el historial (SC-005). |
| Reintento tras timeout (el POST sí llegó) | No se duplica; 200 con el existente. |
| Categoría archivada mientras estaba offline | `orphan` + notificación que lleva a editar (FR-040). |
| Período cerrado antes de sincronizar | `orphan`; pide ajustar fecha/categoría (FR-041). |
| Duplicado detectado online | Aviso no bloqueante; "guardar igual" usa `allow_duplicate` (FR-014). |
| Editar/eliminar sin red | Bloqueado con explicación (FR-038). |
| Cola con varios elementos | Se envían en orden; los conflictos no bloquean a los válidos posteriores. |
| Cambio de usuario en el dispositivo | La cola del anterior no se envía con el nuevo (aislamiento). |
