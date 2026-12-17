# Quickstart — validar B2 end-to-end

**Objetivo**: comprobar que el rol viaja con el código de invitación y que quien se une no elige rol.
Contrato: [contracts/api-invitations.md](./contracts/api-invitations.md). Modelo:
[data-model.md](./data-model.md).

## Requisitos

- Docker y Docker Compose.
- Dos cuentas de Google distintas (una crea la familia; la otra se une).
- `pnpm` instalado.

## Preparación

```bash
docker compose up -d
docker compose exec backend alembic upgrade head
docker compose exec backend alembic downgrade -1 && docker compose exec backend alembic upgrade head  # migración reversible
```

```bash
cd frontend-web && pnpm install && pnpm run dev
cd frontend-mobile && pnpm install && pnpm start
```

## Escenario 0 — Puerta de entrada (login primero)

1. Sin sesión, abrir la app: debe mostrarse el **login** con la promesa de organización y la nota de
   confianza, nunca una pantalla de crear/elegir/unirse.
2. Sin sesión, abrir directamente en el navegador una URL del ciclo (`/family/select`,
   `/family/create`, `/invite`) y repetir con una entrada de historial.
3. Con una cuenta nueva, iniciar sesión y comprobar el orden: perfil mínimo (solo si falta) → ciclo
   de familia → Home.
4. Abrir un enlace de invitación sin sesión, iniciar sesión y comprobar el destino.

**Esperado**: en el paso 1 y 2 se llega siempre al login y nunca se muestra una pantalla del ciclo;
en el paso 3 la persona no entra a Home antes de tener familia; en el paso 4 el código se conserva y
la persona llega directo a "Unirme con un código" sin pasar por la elección (FR-034, FR-035, SC-012).

## Escenario 1 — Invitar con rol hijo (camino de menor privilegio)

1. Con la cuenta A, crear una familia (rol padre o madre) y abrir Miembros.
2. Comprobar que el selector "Rol de la persona que invitas" inicia en **Hijo**.
3. Generar un código con rol **Hijo** (valor por defecto del selector).
4. Comprobar que la pantalla muestra "Invitación para: Hijo" y la caducidad a 7 días.
5. Con la cuenta B, abrir "Unirme con un código".

**Esperado**: el formulario de unión tiene **un solo campo**; al unirse, B entra a Home y la lista de
integrantes lo muestra como miembro. B no ve la acción de invitar.

## Escenario 2 — Invitar con rol madre

1. Con la cuenta A, generar un código con rol **Madre**.
2. Con la cuenta C, unirse.

**Esperado**: C entra como **administrador**; puede generar códigos; la lista la muestra como Madre.
El rol aplicado es el de la invitación aunque C envíe otro en el cuerpo (cliente antiguo).

## Escenario 2b — Roles tío y abuelo

1. Con la cuenta A, generar un código con rol **Tío** y otro con rol **Abuelo**.
2. Comprobar que el campo "Vínculo familiar" **no aparece** en ninguno de los dos casos.
3. Unirse con cada código desde cuentas distintas.

**Esperado**: ambas personas entran como **miembro**, sin permisos de administración; la lista las
muestra como Tío y Abuelo. El backend rechaza con `422` un `parentesco` enviado junto a estos roles.

## Escenario 2c — Rol Otro con vínculo obligatorio

1. Con la cuenta A, elegir **Otro** en el selector de rol.
2. Comprobar que el campo **Vínculo familiar** aparece, es obligatorio y tiene foco accesible.
3. Intentar generar la invitación sin escribirlo.
4. Escribir, por ejemplo, "Cuñada" y generar.
5. Cambiar el rol a **Hijo** y comprobar que el campo desaparece.

**Esperado**: sin vínculo, el error es local y traducido (`family.inviteKinshipRequired`) y no se
genera el código; con vínculo, la invitación se crea y la pantalla muestra "Invitación para: Otro".
Al cambiar a Hijo, el campo se oculta y no se envía `parentesco`.

## Escenario 3 — Código heredado sin rol

1. Insertar una invitación sin rol (o usar una emitida antes de la migración).
2. Con la cuenta D, unirse con ese código.

**Esperado**: D entra como **miembro** con rol familiar nulo; la lista muestra "Miembro", nunca
"Sin nombre".

## Escenario 4 — Errores y límites

| Acción | Esperado |
| --- | --- |
| Repetir un código ya usado | Mensaje "ya utilizado" asociado al campo del código |
| Usar un código caducado | Mensaje "caducado" y opción de volver |
| Unirse con una cuenta que ya tiene familia | Mensaje "ya perteneces a un grupo familiar" |
| Familia con 5 integrantes activos | Se impide la unión y se explica el límite |
| Invitación padre/madre con 2 administradores activos | Se impide crear o usar la invitación y se explica el límite |
| Promover con 2 administradores activos | El control queda deshabilitado y el backend rechaza con `400` |
| Enviar rol en el cuerpo de unión (cliente antiguo) | Se ignora; el rol aplicado es el de la invitación |

## Escenario 5 — Elegir familia con jerarquía contextual

1. Con la cuenta B (sin familia) y un código pendiente en el enlace, iniciar sesión.
2. Comprobar que el login lleva directo a "Unirme con un código", sin pasar por la elección.
3. Abrir `/family/select` directamente con el código todavía pendiente.
4. Repetir sin código pendiente.

**Esperado**: con código, "Unirme con mi código" es la única acción primaria y el código ya está
cargado; sin código, "Crear mi familia" es la primaria y "Me invitaron" queda como secundaria. En
ningún caso hay dos acciones primarias ni un redirect vacío.

## Escenario 6 — Idiomas, accesibilidad y responsive

1. Cambiar a inglés y repetir el escenario 1.
2. Recorrer la pantalla de invitar solo con teclado (web) y con lector de pantalla (móvil).
3. Probar la pantalla de Miembros a 375, 768, 1024 y 1440 px, y en iOS y Android.

**Esperado**: no aparece ninguna clave cruda; el foco es visible; el resultado de generar el código
se anuncia (región viva); los objetivos táctiles miden al menos 44; el selector de rol expone el
estado seleccionado a tecnologías de asistencia; no hay recorte ni solapamiento a 200% de zoom ni en
ningún ancho; la caducidad se muestra con el formato del idioma activo.

## Escenario 7 — Copy cálido

1. En la pantalla de elegir familia y en la de crear, comprobar el botón **Crear familia**. No debe
   aparecer "Crear grupo".
2. En Home, comprobar que la invitación se rotula **Agregar integrantes a tu familia**. No debe
   aparecer "Invita a tu familia".
3. Cambiar a inglés y verificar **Create family** y **Add members to your family**.

**Esperado**: los copys aparecen en ambos idiomas, sin claves crudas, y no queda ningún "crear
grupo" ni "invita a tu familia" visible.

## Escenario 8 — Cancelar una invitación pendiente

1. Con la cuenta A (administradora), generar dos códigos.
2. En web y en móvil, pulsar la X en la parte superior derecha de la tarjeta.
3. Confirmar la cancelación en el diálogo, que nombra el rol.
4. Intentar unirse con el código revocado desde una cuenta sin familia.
5. Recargar la pantalla Familia.

**Esperado**: el código desaparece del listado, el mensaje de confirmación nombra su rol y se anuncia
junto a la tarjeta; quien intenta unirse recibe "no válida"; el otro código sigue vigente. Repetir la
cancelación sobre el mismo código antiguo no produce error visible (`204` idempotente). En móvil
Copiar y Compartir siguen apilados a ancho completo y la X está en la cabecera, con touch ≥44 y nombre
accesible.

## Escenario 9 — Orden, fila única y centrado del modal

1. Crear una familia con integrantes de varios roles (padre, madre, hijo, hija, abuelo, tío, sobrino
   y un código heredado sin rol).
2. Abrir **Integrantes** en web y en móvil.
3. Repetir con un nombre de visualización largo (más de 30 caracteres).
4. En web, recorrer **Integrantes** a 320, 375, 768, 1024 y 1440 px con un integrante que muestre
   lápiz, flecha y X.
5. En móvil, comprobar que la X y la flecha de cada fila quedan agrupadas y pegadas a la derecha, sin
   desbordar a una segunda fila.
6. En web, pulsar **Invitar** a 1440, 1024 y 768 px.

**Esperado**: la lista sigue el orden padre, madre, hijo/hija, abuelo/abuela, tío/tía,
sobrino/sobrina, otro y al final sin rol, con desempate alfabético; en web y móvil cada integrante ocupa
una sola fila con el nombre y el rol truncados y el lápiz/flecha/X visibles a la derecha, sin desbordar a
una segunda fila ni provocar scroll horizontal; en web el modal aparece centrado horizontal y
verticalmente y cabe con scroll interno si el viewport es bajo.

## Escenario 10 — Límites, promoción y revocación de administración

1. Crear una familia con una cuenta padre o madre (administrador 1) e invitar/expulsar hasta dejar
   integrantes miembro (hijo, hija, tío, abuelo u otro).
2. Promover a un miembro con la flecha ascendente: su permiso pasa a administrador y su rol familiar
   no cambia. Verificar que con 2 administradores la promoción de un tercer miembro queda
   deshabilitada y el backend responde `400`.
3. Intentar revocar a un integrante promovido desde una cuenta administradora promovida: la flecha
   descendente no aparece y el backend responde `403`. Intentar revocar a padre o madre o a uno
   mismo: el backend responde `400`. Padre y madre siempre conservan administración.
4. Desde una cuenta padre/madre, revocar al administrador promovido con la flecha descendente y
   confirmar el diálogo que nombra a la persona: vuelve a miembro, sigue en la familia y su rol
   familiar no cambia.
5. Añadir integrantes hasta 5 activos: invitar queda deshabilitado y una unión con código vigente es
   rechazada por límite de integrantes.
6. En una familia heredada con más de 5 integrantes o más de 2 administradores: verificar que no se
   expulsa ni degrada a nadie automáticamente y que se bloquean nuevas invitaciones, uniones y
   promociones.
7. Si sale/expulsa/elimina el último administrador, verificar que el integrante activo más antiguo es
   promovido automáticamente; si queda al menos un administrador, no cambia ningún permiso.
8. Abrir el perfil y verificar que el placeholder del nombre visible es exactamente `ana` en español
   e inglés.
9. Con una invitación pendiente, aceptarla desde otra cuenta y verificar que en la pantalla de quien
   invitó el código desaparece y la persona nueva aparece en ≤2 s sin recargar la pantalla.

## Escenario 11 — Actualización híbrida WebSocket + REST

**Contrato**: [contracts/api-realtime.md](./contracts/api-realtime.md). Requiere `NEXT_PUBLIC_API_URL`
(web) / `EXPO_PUBLIC_API_URL` (móvil) apuntando a la API; la URL del socket se deriva a `ws://` o
`wss://`.

1. Abrir la pantalla Familia en web (y en móvil) con la cuenta A administradora y una invitación
   pendiente; comprobar en las herramientas de red que hay una conexión `/api/v1/ws/family`, que el
   primer mensaje enviado es `{"type":"auth","token":"..."}` y que tras él llega `ready`. La URL no
   debe contener el token.
2. Confirmar que no existe ninguna petición periódica cada 5 s: con el socket abierto no hay polling.
3. Con la cuenta B, aceptar la invitación. En la pantalla de A el código desaparece y B aparece en
   Integrantes en ≤2 s sin recargar. Las peticiones REST disparadas son `GET /families/me` y (si A
   administra) `GET /families/me/invitations`.
4. Probar mutaciones de Familia (crear/revocar invitación, promover/revocar administración,
   actualizar perfil): comprobar que llegan `invitations.changed` o `family.changed` con `family_id`
   y que la vista se actualiza revalidando por REST. Ningún mensaje del socket debe contener
   integrantes, códigos, roles ni permisos.
5. Con la cuenta B, salir o ser expulsada mientras tiene la pantalla abierta: debe recibir primero
   `family.changed` y después el cierre `4403`; su siguiente revalidación REST la lleva al flujo de
   sesión/familia existente sin bucle de reconexión.
6. Simular caída del socket (cortar la red o detener el backend): sin errores visibles, reintentos de
   reconexión con backoff 1, 2, 4, 8, 16 y máximo 30 s con jitter, y respaldo REST cada 30 s mientras
   el socket no esté abierto; al restaurar el servicio, reconecta, recibe `ready`, refresca y
   reinicia el backoff.
7. Ocultar la pestaña (web) o pasar la app a segundo plano (móvil): el socket se cierra y se detienen
   los refrescos. Al volver: un refresco REST y reconexión.
8. Esperar 25 s con el socket abierto: debe enviarse `ping` y recibirse `pong`. Si no llega `pong`
   en 10 s, el cliente cierra y reconecta.
9. Forzar token caducado o inválido: el servidor cierra con `4401`; el cliente intenta refrescar la
   sesión una vez y reconecta, sin bucle si falla. Sin token, sin membresía activa o con `Origin` no
   permitido se aplican los códigos `4400`/`4401`/`4403`/`4408`/`1008` del contrato.
10. Dejar caducar una invitación sin mutación: no llega evento; al recuperar foco/visibilidad o en el
    siguiente respaldo REST desaparece del listado.

**Esperado**: cambios reflejados en ≤2 s con socket y en ≤30 s sin socket; cero polling de 5 s; cero
tokens en URL o logs; ningún dato de negocio viajando por WebSocket; sin errores visibles ni
parpadeo de carga inicial durante las revalidaciones.

## Escenario 12 — Baja de integrantes y salida de administradores

1. Con la cuenta A (administradora padre/madre) y un miembro normal, comprobar que la fila del
   miembro ofrece **Expulsar** y que la baja funciona.
2. Promover al miembro a administrador. Comprobar que su fila ya no ofrece **Expulsar**.
3. Con dos administradores, verificar que ninguna fila de administrador ofrece **Expulsar** y que el
   backend rechaza `DELETE /families/me/members/{id}` sobre un administrador con `400`.
4. Con la cuenta administradora, usar **Abandonar familia**; confirmar que la familia conserva al
   menos un administrador (se promueve al miembro activo más antiguo si hace falta).
5. Comprobar que el copy de error de una baja forzada de administrador explica que debe usar
   **Abandonar familia**, en español e inglés.

**Esperado**: 0 administradores expulsados por otro administrador; los miembros normales siguen
pudiendo ser dados de baja; la salida voluntaria del administrador funciona y reasigna el rol cuando
corresponde.

## Escenario 13 — Tarjeta "Puesta en marcha": mostrar, auto-ocultar y rearme

1. Con una familia de **1 integrante activo**, abrir Home: la tarjeta **Puesta en marcha** se ve con el
   paso "invitar" pendiente (**Agregar integrantes a tu familia**), sin conteo y **sin** contador
   (permanece).
2. Invitar y unir a una segunda persona (los tres pasos completos): la tarjeta se ve **una sola vez**
   con el tercer paso completado como **Integrantes agregados** y, pasados 30 s, desaparece con una
   animación de salida.
3. Volver a Home: la tarjeta **no** aparece (la marca quedó persistida por persona y familia).
4. Dar de baja a la segunda persona (queda 1 integrante activo): la tarjeta **reaparece** con el paso
   pendiente **Agregar integrantes a tu familia**; al volver a invitar y unir, se muestra una vez más
   con **Integrantes agregados** y vuelve a ocultarse.
5. Con **otra cuenta** de la misma familia, comprobar que su propia marca es independiente.
6. Con conexión desactivada, completar los tres pasos: la tarjeta se comporta como no vista (no se
   persiste la marca) y se vuelve a mostrar al recuperar la red.
7. Con Home abierto (especialmente pestaña Home de móvil) y la tarjeta ya autoocultada, dar de baja al
   último integrante adicional desde Familia y volver a Home: la tarjeta reaparece sin recargar.

**Esperado**: la tarjeta se ve mientras falte un paso; con los tres completos se muestra una sola vez y
se auto-oculta a los 30 s; no reaparece salvo que un paso vuelva a quedar incompleto, y en ese caso
vuelve a mostrarse sin recargar al revalidar Home (SC-026). El tercer paso alterna entre **Agregar
integrantes a tu familia** (pendiente) e **Integrantes agregados** (completo), sin conteo (FR-071).

## Escenario 14 — Alineación del bloque de código de Invitaciones

1. Como administrador, crear una invitación y abrir la tarjeta **Invitaciones** en web y móvil.
2. Comprobar que el título **Código de invitación**, la insignia de estado (p. ej. **Activa**) y la X
   de cancelar quedan centrados verticalmente en la misma línea, sin elementos más arriba o más abajo.
3. Repetir en anchos 320/375/768/1024/1440 (web) y con texto grande (móvil): si el título no cabe, se
   trunca con elipsis y la insignia y la X permanecen en la línea.
4. Reprobar el resto de usos del `Badge` (Home, integrantes, Ajustes) para confirmar que no cambiaron.

**Esperado**: título, insignia y X alineados en una sola línea, sin regresiones en otros usos del
`Badge` (SC-027).

## Verificación automatizada

```bash
# Backend
docker compose exec backend pytest -q

# Web
cd frontend-web && pnpm run typecheck && pnpm run lint && pnpm test

# Web E2E (stack aislado, seed y stub de Google)
cd frontend-web && pnpm test:e2e --grep "T032|T049|T033|Escenario 13|Escenario 14"

# Móvil
cd frontend-mobile && pnpm run typecheck && pnpm run lint && pnpm test

# Sistema visual, contraste e i18n
node scripts/check-ui.mjs
node scripts/check-contrast.mjs
node scripts/check-shared.mjs
```

**Criterio de aceptación**: todo en verde, incluidos los tests nuevos de rol (padre/madre → admin;
hijo/hija/tío/abuelo/otro → member; código heredado → member), la validación `422` de vínculo
incoherente, la prueba de flujo que verifica que unirse envía solo `codigo`, la jerarquía contextual
de la elección, las pruebas de guard que confirman que sin sesión el ciclo redirige al login y que el
código pendiente sobrevive al login (FR-034/FR-035, SC-012), y la accesibilidad de las pantallas
nuevas.
La normalización del código acepta mayúsculas/minúsculas, espacios internos y guiones; las
confirmaciones destructivas nombran la familia o la persona; la caducidad usa singular cuando
queda un día; `check-contrast` valida 4.5:1 en texto y 3:1 en componentes.
Se suman los tests de la enmienda 2026-12-01: revocar una invitación (`204`, idempotente, `409` si ya
fue usada o caducada), que el listado y la unión excluyan las revocadas, el orden por rol con
desempate alfabético en web y móvil, y el renderizado de la fila móvil en una sola fila con nombre
largo (FR-052...FR-055).
Se suman los tests de la enmienda 2026-12-15: límite de 5 integrantes y 2 administradores, promoción
idempotente y bloqueo con 2 administradores, revocación solo por padre/madre sobre promovidos no
padre/madre, inmutabilidad de `rol_familiar`, reasignación al más antiguo solo con 0 administradores,
grandfathering de familias por encima de límites, bloqueo de invitaciones/uniones/promociones y
placeholder `ana` en español e inglés (FR-056...FR-061). Se añade la prueba de refresco automático de
integrantes e invitaciones sin recargar (FR-062) en web y móvil.
Se suman los tests de la enmienda 2026-12-16: backend con TestClient WebSocket (auth por primer
mensaje, token inválido/caducado/refresh token, `Origin`, timeout, heartbeat, expiración de conexión,
aislamiento por familia, eventos por mutación y cierres tras expulsión/salida/eliminación), y en web
y móvil con `WebSocket` simulado (URL ws/wss, parseo, auth, eventos, heartbeat, backoff, `4401`/`4403`,
ocultar pestaña/`AppState` y respaldo de 30 s sin intervalos de 5 s) (FR-062...FR-065, SC-022/SC-023).
Se añaden la prueba móvil que simula `invitations.changed` y retira la tarjeta sin esperar 30 s, las
pruebas de que **Expulsar** no se renderiza para administradores y el backend responde `400`, y la
prueba de la X en la cabecera de `InviteCode` (FR-050, FR-052, FR-055, SC-024/SC-025).
Se suman los tests de la enmienda 2026-12-16 (segunda): backend con el valor por defecto `false`, el
endpoint `seen` idempotente y el rearme al quedar 1 integrante activo; web y móvil con el auto-ocultado
a los 30 s (temporizador simulado) y la no reaparición; y `jest-axe` con la alineación del encabezado de
`InviteCode` (FR-066...FR-070, SC-026/SC-027).

## Limpieza

```bash
docker compose down
```