# Contrato — Invitaciones (B2)

**Base**: `/api/v1`
**Autenticación**: token de la persona autenticada (cabecera `Authorization: Bearer`).
**Cambio de esta feature**: el rol de la persona invitada se declara al **crear** el código y deja de
aceptarse al **unirse**.

---

## 1. Crear invitación

`POST /families/me/invitations`

**Quién**: solo una membresía activa con permiso de administrador (D4). Cualquier otra → `403`.

**Cuerpo**

```json
{
  "rol_familiar": "otro",
  "parentesco": "Cuñada"
}
```

| Campo | Tipo | Obligatorio | Regla |
| --- | --- | --- | --- |
| `rol_familiar` | `padre` \| `madre` \| `hijo` \| `hija` \| `tio` \| `tia` \| `abuelo` \| `abuela` \| `sobrino` \| `sobrina` \| `otro` | **Sí** | Fuera del conjunto → `422` |
| `parentesco` | texto 1–80 | Solo si `rol_familiar = otro` | Obligatorio y no vacío con `otro`; prohibido con cualquier otro rol → `422` |
| `expira_en_horas` | — | — | **Retirado**: la caducidad es fija de 7 días (FR-010); si un cliente antiguo lo envía, se ignora |

**Regla de validación** (Pydantic `model_validator` + servicio):

```text
rol_familiar = otro  →  parentesco obligatorio (1–80, sin espacios sobrantes)
rol_familiar ≠ otro  →  parentesco ausente o nulo
```

**Respuesta `201`**

```json
{
  "invitation_id": "0f1e...",
  "codigo": "ABCD2345",
  "rol_familiar": "otro",
  "parentesco": "Cuñada",
  "expira_en": "2026-11-27T12:00:00Z",
  "usado": false
}
```

`rol_familiar` y `parentesco` viajan en la respuesta para que la interfaz muestre para quién es el
código sin una segunda consulta; `parentesco` es `null` salvo en **Otro**.

**Errores**: `403` no administrador · `400` límite de 5 integrantes activos (`errors.details.memberLimit`)
o límite de 2 administradores para invitaciones padre/madre o familias heredadas por encima de 2
administradores (`errors.details.adminLimit`) · `404` familia inexistente o inactiva · `422` rol
inválido o vínculo incoherente · `500` no se pudo generar el código.

**Límites y grandfathering**: con 5 integrantes activos no se crean invitaciones. Con 2
administradores activos no se crean invitaciones con rol `padre`/`madre`; el resto de roles sí se
puede invitar mientras haya cupo de integrantes. Si una familia heredada tiene más de 2
administradores activos se bloquean todas las invitaciones; si tiene más de 5 integrantes activos se
bloquean todas las invitaciones. No se expulsa ni degrada a ningún integrante existente.

---

## 2. Unirse con código

`POST /invitations/join`

**Quién**: persona autenticada **sin** membresía activa. Con familia → `400`. El cliente solo llega
aquí con sesión: la puerta de entrada (FR-034/FR-035) conserva el código pendiente a través del login
y evita que esta pantalla se muestre sin sesión.

**Cuerpo (después del cambio)**

```json
{ "codigo": "ABCD2345" }
```

o, si llega un enlace heredado:

```json
{ "token": "..." }
```

| Campo | Tipo | Obligatorio | Regla |
| --- | --- | --- | --- |
| `codigo` | texto 1–32 | Uno de los dos | Se normaliza (mayúsculas, sin espacios/guiones) |
| `token` | texto | Uno de los dos | Alternativa al código |
| ~~`rol_familiar`~~ | — | — | **Eliminado**: se ignora si un cliente antiguo lo envía |
| ~~`parentesco`~~ | — | — | **Eliminado**: el parentesco viene de la invitación |

**Respuesta `200`**

```json
{
  "family_id": "7c...",
  "role": "admin",
  "rol_familiar": "madre",
  "estado": "activo",
  "tokens": { "access_token": "...", "refresh_token": "...", "token_type": "bearer" }
}
```

`role` se deriva del rol de la invitación: `padre`/`madre` → `admin`;
`hijo`/`hija`/`tio`/`abuelo`/`otro` → `member`. `rol_familiar` en la respuesta es el aplicado
(`null` en códigos heredados); `parentesco` viaja en la membresía solo cuando el rol es **Otro**.

**Errores**

| Caso | Código | Mensaje de interfaz |
| --- | --- | --- |
| Código no válido | `400` | `errors.details.invalidInvitationCode` |
| Código ya usado | `400` | `errors.details.invitationCodeUsed` |
| Código caducado | `400` | `errors.details.invitationCodeExpired` |
| Código revocado | `400` | `errors.details.invitationCodeRevoked` |
| Familia inactiva/inexistente | `400` | `errors.details.invitationFamilyNotFound` |
| Límite de 5 integrantes | `400` | `errors.details.memberLimit` |
| Límite de 2 administradores (código padre/madre o familia heredada >2 admins) | `400` | `errors.details.adminLimit` |
| Ya pertenece a una familia | `400` | `errors.details.userAlreadyInFamily` |
| Conflicto de concurrencia | `409` | `errors.details.invitationConflict` |

**Concurrencia**: la invitación se bloquea para actualización antes de crear la membresía; dos
uniones simultáneas con el mismo código no pueden crear dos membresías válidas (índice único de
membresía activa por persona + bloqueo de la invitación).

---

## 3. Consultar una invitación

`GET /families/me/invitations/{invitation_id}`

**Quién**: solo una membresía activa con permiso de administrador (D4). Cualquier otra → `403`.
**Para qué**: que la pantalla de invitación sepa si el código guardado ya fue aceptado y deje de
mostrarlo (FR-045), sin exponer un listado de invitaciones.

**Respuesta `200`**: el mismo cuerpo que la creación (`InvitationResponse`), con `usado` en `true`
cuando la invitación ya se consumió.

**Errores**: `403` no administrador · `404` invitación inexistente o de otra familia · `422` id con
formato inválido.

---

## 4. Mostrar el código en la interfaz

La pantalla de invitación usa la respuesta de creación (código, rol, caducidad) y la lista de
miembros muestra el rol aplicado. Para que un código ya aceptado deje de mostrarse (FR-045), la
pantalla vuelve a consultar su estado con el endpoint de §3 al entrar; un código usado se oculta y se
ofrece generar otro. Los códigos pendientes se listan en §5; los usados, caducados o revocados no
aparecen.

**Copy requerido** (`shared/i18n/{es,en}.json`):

| Clave | Español | Inglés |
| --- | --- | --- |
| `family.inviteRoleLabel` | Rol de la persona que invitas | Role of the person you invite |
| `family.inviteRoleHint` | Padre y madre administran desde el inicio; el resto entra como miembro y puede ser promovido. | Father and mother administer from the start; everyone else joins as a member and can be promoted. |
| `family.invitationFor` | Invitación para: {role} | Invitation for: {role} |
| `family.invitationExpires` | Caduca el {date} · {days} días restantes | Expires on {date} · {days} days remaining |
| `family.invitationExpiresOne` | Caduca el {date} · 1 día restante | Expires on {date} · 1 day remaining |
| `family.cancelInvitation` | Cancelar invitación | Cancel invitation |
| `family.cancelInvitationConfirm` | ¿Cancelar la invitación para {role}? El código dejará de funcionar. | Cancel the invitation for {role}? The code will stop working. |
| `family.cancelInvitationSuccess` | Invitación cancelada. | Invitation cancelled. |
| `family.inviteKinshipLabel` | Vínculo familiar | Family relationship |
| `family.inviteKinshipHint` | Cuéntanos cómo se relaciona con la familia. | Tell us how they are related to the family. |
| `family.inviteKinshipRequired` | Indica el vínculo familiar para continuar. | Enter the family relationship to continue. |
| `family.createFamily` | Crear familia | Create family |
| `dashboard.checkInvite` | Agregar integrantes a tu familia | Add members to your family |

El selector no muestra jerga de modelo: usa `family.familyRolePadre|Madre|Hijo|Hija|Tio|Abuelo|Otro`.
El campo de vínculo solo existe visualmente cuando el rol es **Otro**; con otro rol no se renderiza ni
se envía.

---

## 5. Listar invitaciones pendientes

`GET /families/me/invitations`

**Quién**: solo una membresía activa con permiso de administrador (D4). Cualquier otra → `403`.

**Respuesta `200`**: lista de `InvitationResponse`, del más reciente al más antiguo, con **solo** las
invitaciones pendientes (`usado = false`, `revocada_en = null` y `expira_en` futura).

**Errores**: `403` no administrador · `404` familia inexistente o inactiva.

---

## 6. Cancelar (revocar) una invitación

`DELETE /families/me/invitations/{invitation_id}`

**Quién**: solo una membresía activa con permiso de administrador (D4). Cualquier otra → `403`.

**Qué hace**: marca la invitación como revocada (`revocada_en`), de modo que el código **deja de
poder usarse** de inmediato y deja de aparecer en el listado. La operación es idempotente sobre una
invitación ya revocada y no altera membresías existentes.

**Respuesta `204`**: sin cuerpo.

**Errores**

| Caso | Código | Mensaje de interfaz |
| --- | --- | --- |
| No administrador | `403` | `errors.details.adminOnly` |
| Invitación inexistente o de otra familia | `404` | `errors.details.invitationNotFound` |
| Invitación ya usada o caducada | `409` | `errors.details.invitationNotCancellable` |
| Id con formato inválido | `422` | `errors.details.invitationInvalidId` |

**Copy requerido** (además de las claves de §4): `family.cancelInvitation`,
`family.cancelInvitationConfirm` (nombra el rol de la invitación) y `family.cancelInvitationSuccess`.
La acción se presenta como icono X con nombre accesible y confirmación destructiva que nombra el rol
afectado (FR-021, FR-052).

---

## 7. Administración de integrantes (enmienda 2026-12-15)

**Reglas comunes**: solo una membresía activa con permiso `admin` gestiona integrantes; el rol
familiar no cambia. Máximo 2 administradores activos y 5 integrantes activos por familia (plan
gratuito); las familias heredadas por encima se conservan y bloquean nuevas uniones, invitaciones y
promociones.

### Promover a administrador

`POST /families/me/members/{user_id}/promote`

- **Quién**: cualquier administrador activo. El objetivo debe ser miembro activo de la misma familia;
  si ya es administrador responde `200 {"success": true}` (idempotente).
- **Regla**: si ya hay 2 administradores activos → `400` (`errors.details.adminLimit`).
- **Respuesta `200`**: `{"success": true}`. `role` cambia a `admin`; `rol_familiar` no cambia.

### Revocar administración

`POST /families/me/members/{user_id}/revoke-admin`

- **Quién**: solo un administrador activo con rol familiar `padre` o `madre`; otro administrador
  promovido → `403` (`errors.details.parentAdminOnlyRevoke`).
- **Objetivo**: solo administradores promovidos cuyo rol no sea `padre` ni `madre`; objetivo
  `padre`/`madre` → `400` (`errors.details.parentAlwaysAdmin`); autodegradación → `400`
  (`errors.details.adminCannotRevokeSelf`). Si el objetivo ya es miembro responde `200
  {"success": true}` (idempotente).
- **Respuesta `200`**: `{"success": true}`. `role` vuelve a `member`; `rol_familiar` no cambia.

### Dar de baja a un integrante

`DELETE /families/me/members/{user_id}`

- **Quién**: cualquier administrador activo. El objetivo debe ser miembro activo de la misma familia.
- **Regla**: solo se pueden dar de baja integrantes con permiso `member`. Si el objetivo es
  administrador → `400` (`Admins cannot remove other admins`); la interfaz no ofrece **Expulsar** en
  esas filas. Para salir, el administrador usa `POST /families/me/leave`.
- **Autoexpulsión**: `400` (`Admins cannot remove themselves`); no se permite desde este endpoint.
- **Respuesta `200`**: `{"success": true}`; la membresía pasa a `inactivo` y se emite
  `family.changed` antes de cerrar las conexiones del expulsado con `4403`.

### Reasignación automática

Si salir o eliminar la cuenta deja la familia con 0 administradores activos, se promueve al
integrante activo más antiguo (`fecha_union`, desempate por `id`). Si queda al menos un
administrador, no se cambia ningún permiso. La baja de un miembro normal no puede dejar la familia
sin administradores.

### Copy requerido

| Clave | Español | Inglés |
| --- | --- | --- |
| `family.revokeAdmin` | Revocar administración | Revoke administrator access |
| `family.revokeAdminSuccess` | Administración revocada. | Administrator access revoked. |
| `family.adminLimit` | El grupo admite hasta 2 administradores. | The group allows up to 2 administrators. |
| `family.adminLimitReached` | Ya hay 2 administradores. Revoca una administración para promover a otro integrante. | There are already 2 administrators. Revoke administrator access to promote another member. |
| `family.revokeAdminConfirmTitle` | Revocar administración | Revoke administrator access |
| `family.revokeAdminConfirmBody` | ¿Revocar la administración de {name}? Seguirá formando parte de la familia. | Revoke administrator access for {name}? They will remain part of the family. |
| `family.revokeAdminConfirm` | Revocar administración | Revoke administrator access |
| `family.inviteAdminFullHint` | Ya hay 2 administradores. Para invitar a un padre o una madre, primero revoca una administración. | There are already 2 administrators. To invite a father or mother, first revoke administrator access. |
| `errors.details.adminCannotRemoveAdmin` | Los administradores no pueden darse de baja entre sí. Para salir, deben usar «Abandonar familia». | Administrators cannot remove each other. To leave, they must use “Leave family”. |

---

## 8. Invalidación en tiempo real (enmienda 2026-12-16)

Las respuestas y reglas de este contrato **no cambian**. Tras confirmar una mutación, el backend
publica invalidaciones best-effort por WebSocket (`contracts/api-realtime.md`):

- Crear o revocar una invitación → `invitations.changed`.
- Aceptar una invitación → `family.changed` y `invitations.changed`.

La pantalla Familia reacciona revalidando por REST `GET /families/me` y, para administradores,
`GET /families/me/invitations`; el WebSocket no transporta códigos, integrantes, roles ni permisos.
Un fallo de publicación no afecta a la respuesta de estos endpoints.
