# Contrato — Tarjeta "Puesta en marcha" (Home)

**Base**: `/api/v1`
**Autenticación**: token de la persona autenticada (cabecera `Authorization: Bearer`).
**Enmienda**: 2026-12-16 (FR-066...FR-069, SC-026).

---

## 1. Leer el estado

`GET /families/me` (existente) — la membresía de quien consulta incluye:

| Campo | Tipo | Regla |
| --- | --- | --- |
| `puesta_en_marcha_vista` | booleano | `false` por defecto; `true` cuando la persona ya vio la tarjeta con los tres pasos completos |

Los demás campos de la respuesta no cambian. La interfaz calcula los tres pasos (perfil, familia,
invitar) con datos que ya recibe: el nombre visible del perfil y el número de integrantes activos
(`member_count`).

---

## 2. Marcar como vista

`POST /families/me/puesta-en-marcha/seen`

**Quién**: cualquier membresía activa; marca **solo** la propia membresía.

**Cuerpo**: ninguno.

**Respuesta `204`**: sin cuerpo. Idempotente: si ya era `true`, responde igual.

**Errores**: `401` sin sesión o token inválido · `403` sin membresía activa · `404` familia inactiva o
inexistente.

**Cuándo se llama**: al renderizar la tarjeta por primera vez con los tres pasos completos, no al
terminar el contador de 30 s (FR-067). Si la petición falla o no hay red, la tarjeta se comporta como
no vista y la marca se reintenta en la siguiente visita (edge case de `spec.md`).

---

## 3. Cuándo se muestra la tarjeta (interfaz)

```text
algún paso incompleto (perfil | familia | invitar)  →  mostrar siempre, sin contador
los tres completos y !puesta_en_marcha_vista        →  mostrar una vez, 30 s, animación de salida, POST seen
los tres completos y puesta_en_marcha_vista         →  no mostrar
```

Pasos: **perfil** (nombre visible no vacío), **familia** (siempre completo en Home), **invitar**
(`member_count > 1`). El contador de 30 s es de interfaz y se cancela al desmontar la vista; con
movimiento reducido la salida es inmediata, sin animación.

Copy del tercer paso: **Agregar integrantes a tu familia** / **Add members to your family** mientras
está pendiente y **Integrantes agregados** / **Members added** cuando está completo, sin conteo
(FR-071).

Si Home sigue abierto con la tarjeta ya autoocultada y `member_count` vuelve a 1, el estado local de
ocultado se reinicia al revalidar la familia (volver a Home, recuperar foco/visibilidad o recibir
`family.changed`) y la tarjeta vuelve a mostrarse sin recargar (FR-068).

---

## 4. Rearme (backend)

Al quedar la familia con **1 integrante activo** por una baja, salida o eliminación de cuenta, el
servicio reinicia `puesta_en_marcha_vista` de los integrantes activos restantes (FR-068). Un cambio de
familia no requiere lógica extra: la membresía nueva parte de `false` (FR-069). El rearme se refleja
en Home abierto al revalidar sin recargar: se reinicia el ocultado local y la tarjeta reaparece
(FR-068).

---

## 5. UI de referencia (FR-070)

En `InviteCode` (web y móvil), el título **Código de invitación**, la insignia de estado y la X de
cancelar comparten una fila centrada verticalmente; si no caben, el título se trunca con elipsis antes
de mover la insignia o la X fuera de la línea (SC-027). No cambia el contrato de invitaciones
(`api-invitations.md`); es solo disposición visual y no requiere copy nuevo.
