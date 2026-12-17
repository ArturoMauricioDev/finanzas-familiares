# Data Model — Ciclo de vida de la familia (B2)

**Fecha**: 2026-11-20
**Alcance**: solo lo que cambia o se fija con B2. Persona, Familia y Membresía existen; se documentan
para trazabilidad de las reglas.

## Persona (existente: `users`)

| Campo | Regla |
| --- | --- |
| Identidad | Cuenta de Google única |
| Nombre visible | 1–80 caracteres; obligatorio para salir del perfil mínimo |
| Foto | Opcional; nunca bloquea el avance |
| Familia | Como máximo una membresía activa (índice único parcial ya existente) |

## Familia (existente: `families`)

| Campo | Regla |
| --- | --- |
| Nombre | 1–120 caracteres, sin espacios sobrantes |
| Moneda | Código de 3 letras válido; inmutable después de crear |
| Estado | `activo`; solo familias activas admiten uniones |
| Integrantes | Máximo 5 membresías activas (plan gratuito) |
| Administradores | Máximo 2 membresías activas con permiso `admin`; familias heredadas por encima del límite se conservan y quedan bloqueadas para nuevas uniones/invitaciones/promociones |

## Membresía (existente: `memberships`)

| Campo | Regla |
| --- | --- |
| Rol familiar | `padre` \| `madre` \| `hijo` \| `hija` \| `tio` \| `tia` \| `abuelo` \| `abuela` \| `sobrino` \| `sobrina` \| `otro`; nulo solo en códigos heredados |
| Permiso (`role`) | `admin` \| `member`. `padre`/`madre` → `admin` automático y permanente mientras estén activos; el resto entra como `member` y puede promoverse a `admin` mientras haya una plaza libre (máx. 2 admins). Solo un admin con rol `padre`/`madre` puede revocar a un admin promovido no padre/madre. |
| Vínculo familiar (`parentesco`) | Obligatorio solo si el rol es `otro`; en el resto debe ser nulo |
| Estado | `activo` \| `inactivo` |
| `puesta_en_marcha_vista` | Booleano, no nulo, `false` por defecto. Marca, por persona y familia, que la tarjeta **Puesta en marcha** ya se mostró con los tres pasos completos (FR-067/FR-069) |
| Inmutabilidad | El rol familiar (`rol_familiar`) es fijo tras unirse; solo cambia el permiso `role` al promover o revocar administración. |

**Invariantes**:
- Cada familia conserva al menos una membresía activa con permiso de administrador; si una salida, eliminación de cuenta o expulsión deja 0 administradores, se promueve al integrante activo más antiguo; si queda ≥1, no se modifica nada.
- Una familia no supera 2 administradores activos ni 5 integrantes activos tras uniones o promociones. Las familias existentes por encima se conservan sin bajas ni degradaciones automáticas, pero bloquean nuevas uniones, invitaciones y promociones hasta volver a los límites.
- `padre`/`madre` siempre tienen `role = admin` mientras estén activos; no pueden ser revocados ni autodegradarse.

## Invitación (existente: `invitations`) — **cambia**

| Campo | Tipo | Regla |
| --- | --- | --- |
| `id` | UUID | Clave primaria |
| `family_id` | UUID | Familia activa; la invitación no cruza familias |
| `codigo` | Texto(16) | Único; 8 caracteres sin ambigüedad (sin O/0, I/1); se normaliza a mayúsculas |
| `token` | Texto | Opcional, heredado del enlace; única alternativa al código |
| `generado_por` | UUID | Debe ser administrador activo en el momento de crear |
| `fecha_creacion` | Fecha-hora | Automática |
| `expira_en` | Fecha-hora | Creación + 7 días |
| `usado` | Booleano | Un solo uso; pasa a verdadero al completar la unión |
| `fecha_uso` | Fecha-hora | Nula hasta el uso |
| **`revocada_en`** | **Fecha-hora, nullable** | **Marca la revocación manual por un administrador (FR-052). No nula ⇒ el código no puede usarse y no se lista** |
| **`rol_familiar`** | **Enum, nullable** | **`padre` \| `madre` \| `hijo` \| `hija` \| `tio` \| `tia` \| `abuelo` \| `abuela` \| `sobrino` \| `sobrina` \| `otro`. Nulo solo en códigos anteriores a B2** |
| **`parentesco`** | **Texto(80), nullable** | **Vínculo familiar. Obligatorio si y solo si `rol_familiar = otro`; en el resto debe ser nulo** |

**Índices**: los existentes (`family_id, usado` y `codigo, usado`) se mantienen; no hace falta uno
nuevo porque el acceso sigue siendo por `codigo` o `token`.

**Migraciones**:

- `005_invitation_family_role`: añade las columnas nullable `rol_familiar` y `parentesco` (ya
  aplicada).
- **Nueva** revisión Alembic (`006_family_role_extra_values`): `ALTER TYPE familyroleenum ADD VALUE
  IF NOT EXISTS 'tio'`, `'abuelo'`, `'otro'`. En PostgreSQL el alta de valores de enum no es
  reversible de forma limpia; `downgrade()` documenta la limitación y no elimina valores en uso.
- **Nueva** revisión Alembic (`010_invitation_revoked_at`): añade `revocada_en` (fecha-hora,
  nullable). `downgrade()` elimina la columna; no requiere relleno de datos. Numeración posterior a
  las migraciones ya aplicadas (`007_user_status`, `008_finance_catalog_movements`,
  `009_family_role_more_values`).
- **Nueva** revisión Alembic (`011_membership_setup_seen`): añade `memberships.puesta_en_marcha_vista`
  (booleano, `server_default = false`, no nulo). `downgrade()` elimina la columna; no requiere relleno
  de datos (las membresías existentes pasan a `false`, por lo que la tarjeta puede mostrarse una vez
  más a quienes ya la vieron). Depende de `010_invitation_revoked_at`.

No se rellena ningún dato: los códigos existentes quedan con `rol_familiar = null` (ver R4 en
`research.md`).

## Transiciones de estado

```text
Invitación
  emitida        (usado = false, revocada_en = null, expira_en futura)
    ├─ usada     (usado = true, fecha_uso, membresía creada con el rol de la invitación)
    ├─ caducada  (expira_en pasada, usado = false)  → no se puede usar
    └─ revocada  (revocada_en no nula, usado = false) → no se puede usar y no se lista

Pendiente = usado = false ∧ revocada_en = null ∧ expira_en futura

Unión
  persona sin familia + código válido
    → membresía activa con rol = invitación.rol_familiar
      ├─ padre|madre                                       → permiso administrador (ocupa plaza de las 2)
      ├─ hijo|hija|tio|tia|abuelo|abuela|sobrino|sobrina|otro → permiso miembro (promovible)
      └─ null                                              → permiso miembro, rol familiar nulo (código heredado)

Promoción / revocación
  miembro (no padre/madre) + admin + cupo libre (<2 admins) → role = admin
  admin promovido (no padre/madre) + admin padre/madre    → role = member
  padre/madre                                             → siempre admin; no revocable
```

### Invariante del vínculo

```text
rol_familiar = otro  ⇔  parentesco no vacío (≤ 80)
rol_familiar ≠ otro  ⇔  parentesco nulo
```

### Marca de la tarjeta "Puesta en marcha" (enmienda 2026-12-16)

```text
puesta_en_marcha_vista = false   (por defecto en la membresía, y tras rearme)
  └─ true  ← POST /families/me/puesta-en-marcha/seen al mostrar la tarjeta con los tres pasos completos

Rearme: familia con ≤ 1 integrante activo  →  false para los integrantes activos restantes
```

La marca es de la membresía (persona + familia): al cambiar de familia la membresía es nueva y la
marca vuelve a `false` (FR-069). El paso "invitar" se considera incompleto mientras haya 1 integrante
activo; perfil y familia quedan resueltos antes de Home.

### Estado local de Home (enmienda 2026-12-17, sin datos nuevos)

Home mantiene en memoria el ocultado local de la tarjeta (`checklistDismissed` y el
temporizador/animación de salida). No se persiste en servidor ni en dispositivo. Cuando la familia
revalidada vuelve a 1 integrante activo (`member_count == 1`, paso invitar incompleto) o
`puesta_en_marcha_vista` pasa a `false`, Home reinicia ese estado local para que la tarjeta se vuelva
a mostrar sin recargar (FR-068). El copy del tercer paso no afecta al modelo: etiqueta pendiente
**Agregar integrantes a tu familia** / **Add members to your family**, completada **Integrantes
agregados** / **Members added** (FR-071).

## Reglas de validación (derivadas de la spec)

| Regla | Origen | Respuesta esperada |
| --- | --- | --- |
| Rol obligatorio al crear la invitación | FR-011 | 422 si falta o no es uno de los once |
| Vínculo obligatorio si el rol es `otro` | FR-031 | 422 si falta o está vacío |
| Vínculo prohibido si el rol no es `otro` | FR-031 | 422 si llega con valor; el cliente debe omitirlo |
| Solo administradores crean invitaciones | FR-015 / D4 | 403 |
| Código inexistente | FR-010 | 400 con motivo "no válido" |
| Código usado | FR-010 | 400 con motivo "ya utilizado" |
| Código caducado | FR-010 | 400 con motivo "caducado" |
| Límite de 5 integrantes | FR-010 / FR-056 | 400 con motivo "límite alcanzado" |
| Límite de 2 administradores (promoción o invitación/unión padre/madre) | FR-010 / FR-057 | 400 con motivo "límite de administradores alcanzado" |
| Familia heredada por encima de 2 admins o 5 integrantes | FR-056 / FR-060 | Bloquea invitaciones/uniones (y promociones si admins > 2) sin alterar membresías |
| Revocar administración: solo admin padre/madre sobre admin promovido no padre/madre | FR-059 | 403 si el actor no es padre/madre; 400 si objetivo padre/madre o autodegradación |
| Promover: cualquier admin con cupo libre | FR-057 | 200 idempotente si ya es admin; 400 si ya hay 2 admins |
| Persona ya en una familia | R2 | 400 |
| Revocar invitación: solo administrador | FR-015 / FR-052 | 403 |
| Revocar invitación ya usada o caducada | FR-052 | 409 sin efecto; el motivo se explica |
| Invitación revocada en el listado o al unirse | FR-052 / R4 | No aparece en el listado; unirse responde 400 "no válida" |
| Unión simultánea con el mismo código | Edge case | La primera gana; la segunda recibe 400/409 sin dejar estado parcial |
| Rol elegido por quien se une | FR-009/FR-012 | No se acepta: se ignora el campo y manda la invitación |
| Marcar la tarjeta "Puesta en marcha" como vista | FR-067 | `204` idempotente; solo la propia membresía; sin efecto si ya era `true` |
| Valor por defecto de `puesta_en_marcha_vista` | FR-067/FR-069 | `false` en toda membresía nueva (familia nueva incluida) |
| Rearme de la marca | FR-068 | Al quedar la familia con 1 integrante activo, el servicio reinicia la marca de los integrantes activos restantes |

## Entrada (sin cambios de datos)

La puerta de entrada (FR-034/FR-035) es de navegación: no añade entidades ni columnas. El código de
invitación pendiente vive en el cliente (`getPendingInviteCode`) y se consume al unirse; el backend
sigue exigiendo token y su contrato no cambia. La secuencia login → perfil mínimo (solo si falta) →
ciclo de familia → Home no altera el modelo.

## Borrador de creación (cliente, sin persistencia de servidor)

El wizard no añade entidades ni columnas. El borrador vive solo en el cliente:
`{step, nombre, moneda, rolFamiliar}`, persistido bajo `kitho_family_draft` y limpiado al crear
(FR-041) o descartar. No contiene secretos ni datos de servidor. En el éxito se reutiliza
`FamilyCreateResponse` (`family_id`, `tokens`, `membership`).

## Tiempo real (enmienda 2026-12-16, sin cambios de datos)

El canal `/api/v1/ws/family` no crea tablas, columnas ni migraciones: es solo transporte de
invalidaciones. El estado vive en memoria del proceso Uvicorn (`manager` por `family_id` y
`user_id`) y se reconstruye al reconectar los clientes; ningún dato de integrantes, invitaciones,
roles o permisos se guarda ni se envía por el socket. Los eventos se calculan tras `commit()` a
partir de las mutaciones ya persistidas y su pérdida no afecta a la consistencia porque REST sigue
siendo la fuente de verdad. El límite de escalado y la futura migración a Redis pub/sub están en
`research.md` R19 y `contracts/api-realtime.md`.
