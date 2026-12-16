# Contrato — Actualización en tiempo real de Familia (WebSocket de invalidación)

**Base**: `/api/v1` · **Endpoint**: `WS /api/v1/ws/family` · **Versión de protocolo**: `1`
**Enmienda**: 2026-12-16 (FR-062...FR-065, SC-022/SC-023)

El canal es **solo una señal de invalidación**. No transporta integrantes, códigos de invitación,
roles ni permisos. La fuente de verdad sigue siendo REST: `GET /api/v1/families/me` y, para
administradores, `GET /api/v1/families/me/invitations`.

## 1. URL y transporte

- Web: se deriva de `NEXT_PUBLIC_API_URL` sustituyendo `http` por `ws` y `https` por `wss`, y se
  añade `/api/v1/ws/family`.
- Móvil: se deriva de `EXPO_PUBLIC_API_URL` con la misma regla.
- El token **nunca** viaja en la URL ni en la query string; no se registra en logs.
- `uvicorn[standard]` ya incluye soporte WebSocket; no hay dependencias nuevas.

## 2. Autenticación (primer mensaje)

La conexión se acepta y el cliente debe enviar como **primer mensaje**, en ≤5 s:

```json
{"type":"auth","token":"<access_token>"}
```

Reglas:

- `token` debe ser un JWT de tipo `access`, no caducado, con usuario activo.
- El usuario debe tener una membresía activa en una familia activa.
- Si la conexión incluye cabecera `Origin`, debe coincidir con uno de los orígenes de
  `CORS_ORIGINS`; los clientes nativos no la envían.
- El mensaje se limita a 4096 caracteres.
- Cualquier otro mensaje del cliente distinto de `ping` se ignora; el cliente no ejecuta negocio en
  este canal.

**Cierres de autenticación**

| Código | Motivo (`reason`) | Cuándo |
| --- | --- | --- |
| `1008` | `origin_not_allowed` | `Origin` presente y no permitido (antes del `accept`) |
| `4400` | `malformed_auth` / `invalid_message` | Primer mensaje no es `auth` válido o mensaje no JSON |
| `4401` | `invalid_token` | Token inválido, caducado, tipo distinto de `access`, usuario inactivo o inexistente |
| `4401` | `token_expired` | El token de acceso de una conexión abierta caduca |
| `4403` | `not_member` | Usuario sin membresía activa o familia inactiva |
| `4408` | `auth_timeout` | No llegó `auth` en ≤5 s |
| `1011` | `auth_error` | Error interno inesperado al autenticar |

## 3. Mensajes servidor → cliente

**Conexión lista** (primer mensaje tras autenticar):

```json
{"type":"ready","protocol":1,"family_id":"7c9e6679-7425-40de-944b-e07fc1f90ae7"}
```

**Heartbeat** (respuesta a `{"type":"ping"}`):

```json
{"type":"pong"}
```

**Invalidaciones** (solo `type` y `family_id`):

```json
{"type":"family.changed","family_id":"7c9e6679-7425-40de-944b-e07fc1f90ae7"}
{"type":"invitations.changed","family_id":"7c9e6679-7425-40de-944b-e07fc1f90ae7"}
```

- `family.changed`: integrantes, roles, perfil o estado de la familia cambiaron; revalidar
  `GET /families/me` (y para administradores también invitaciones si aceptar invitación).
- `invitations.changed`: cambió la lista de invitaciones pendientes; revalidar
  `GET /families/me/invitations` solo si la persona administra.
- Los eventos se envían únicamente a conexiones de la misma familia (`family_id`).

## 4. Ciclo de vida y emisión

- Los eventos se publican **después** del `commit()` de la mutación, en modo best-effort. Si el
  envío falla, la mutación no se revierte ni falla; el foco y el respaldo REST cubren el evento
  perdido.
- Las mutaciones fallidas o revertidas no emiten eventos.
- La caducidad de una invitación no emite evento; la cubren el refresco al recuperar foco y el
  respaldo REST.

| Mutación confirmada | Eventos | Cierre de conexiones |
| --- | --- | --- |
| Crear invitación | `invitations.changed` | — |
| Revocar invitación | `invitations.changed` | — |
| Aceptar invitación | `family.changed`, `invitations.changed` | — |
| Promover a administrador | `family.changed` | — |
| Revocar administración | `family.changed` | — |
| Expulsar integrante normal | `family.changed` | conexiones del expulsado en esa familia: `4403` (`membership_changed`) tras recibir el evento |
| Salir de la familia | `family.changed` | conexiones de quien sale en esa familia: `4403` tras recibir el evento |
| Eliminar familia | `family.changed` | todas las conexiones de la familia: `4403` tras recibir el evento |
| Actualizar perfil | `family.changed` | — |
| Eliminar cuenta | `family.changed` | conexiones de la cuenta: `4403` (o todas si elimina la familia) tras recibir el evento |

## 5. Comportamiento del cliente

- **Conexión**: abre al montar la pantalla Familia si hay sesión y está visible/activa; envía `auth`
  como primer mensaje; al recibir `ready` refresca por REST (y reinicia backoff).
- **Invalidaciones**: `family.changed` revalida familia y (si administra) invitaciones;
  `invitations.changed` revalida invitaciones si administra. Agrupa ráfagas ~200 ms, evita
  peticiones concurrentes duplicadas y conserva el refresco silencioso (sin loading inicial ni
  errores transitorios).
- **Backoff**: 1, 2, 4, 8, 16 y máximo 30 s con jitter; se reinicia al recibir `ready`. Un contador
  de generación ignora eventos y cierres de sockets obsoletos.
- **Heartbeat**: envía `ping` cada 25 s; sin `pong` en 10 s cierra, descarta el socket y reconecta.
- **Respaldo**: si el socket no está abierto y la pantalla está visible/activa, revalida por REST
  cada 30 s. **No existe polling de 5 s.**
- **Foco / ciclo de vida**: al ocultar la pestaña (web) o pasar la app a segundo plano (móvil) se
  cierra el socket y se detienen refrescos; al volver se refresca una vez (junto con
  `focus`/`visibilitychange` en web) y se reconecta.
- **`4401`**: intenta `refreshSession` una vez y reconecta si hay sesión; si falla, no entra en
  bucle y conserva el respaldo REST/flujo de sesión actual.
- **`4403`**: ejecuta la reconciliación de sesión existente (refresco REST 403 → redirección a
  selección de familia/login) sin reconectar en bucle.

## 6. Escalado

El gestor de conexiones vive en memoria del proceso y es válido para el único proceso Uvicorn
actual (`docker-compose.yml` no usa `--workers >1`); el scheduler es otro proceso y no aloja
WebSocket. Para varios workers o instancias se sustituirá `backend/app/realtime/events.py` por
Redis pub/sub manteniendo intactos los mensajes, códigos de cierre y contrato REST.

## 7. Pruebas de referencia

- Backend: `backend/tests/test_realtime.py` (auth, códigos de cierre, `Origin`, timeout, `ready`,
  `ping`/`pong`, expiración, aislamiento por familia, emisión por mutación, emisión tras
  expulsión/salida/eliminación y limpieza de conexiones).
- Web y móvil: `__tests__/realtime.test.tsx` (URL ws/wss, parseo, auth por mensaje, eventos,
  heartbeat, backoff, `4401`/`4403`, ocultar/segundo plano) y `__tests__/flows.test.tsx` (respaldo
  de 30 s y ausencia de intervalos de 5 s).
