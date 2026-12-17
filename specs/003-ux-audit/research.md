# Research — B2: rol declarado en la invitación

**Fecha**: 2026-11-19
**Fuente**: `spec.md` (FR-009 a FR-015), `decision-day-one.md` D2/D4, código actual de invitaciones.

No quedan `NEEDS CLARIFICATION`. Cada decisión se resolvió con evidencia del repositorio.

## R1 · Dónde se guarda el rol de la persona invitada

**Decisión**: en la propia invitación (dos columnas nullable: rol familiar y parentesco).

**Rationale**: el código ya es la unidad de verdad del proceso (un solo uso, 7 días, familia
asociada). Guardar ahí el rol evita un estado intermedio que habría que limpiar si el código caduca
o se emite varias veces. Además mantiene una sola consulta al unirse.

**Alternativas consideradas**:

- *Tabla de "miembros pendientes"*: añade una entidad, un ciclo de vida paralelo y limpieza de
  huérfanos. Rechazada por coste.
- *Rol en el cuerpo de la petición de unión*: es el estado actual; permite que quien se une se
  autoasigne administrador. Rechazada por seguridad (FR-009/FR-012).

## R2 · Qué pasa con el rol en el contrato de unión

**Decisión**: se elimina del cuerpo de la petición de unión. El backend lo toma de la invitación y
no acepta otro.

**Rationale**: una sola fuente de verdad; Pydantic ignora campos extra por defecto, así que una
versión antigua de la app que aún envíe rol no rompe, simplemente no se usa.

**Alternativas consideradas**:

- *Mantenerlo opcional como "preferencia"*: crea dos fuentes y una regla de precedencia que nadie
  recuerda. Rechazada.
- *Devolver error si llega rol*: rompe clientes en vuelo sin beneficio. Rechazada.

## R3 · Valor por defecto del selector al invitar

**Decisión**: `hijo` (menor privilegio). El selector siempre tiene un valor; el texto explica que
padre y madre administran.

**Rationale**: un default administrador convierte un descuido en una escalada de permisos. Con
`hijo`, el error por omisión es reversible por un administrador existente (futuro), mientras que un
admin accidental ya no puede quitarse en esta etapa (roles inmutables).

**Alternativas consideradas**:

- *Sin selección inicial (obligar a elegir)*: válido, pero añade un estado inválido y un error más
  por resolver. Se puede endurecer después sin cambiar el modelo.
- *Default `padre`*: maximiza el riesgo de la acción por omisión. Rechazada.

## R4 · Códigos emitidos antes del cambio

**Decisión**: se unen como miembros con rol familiar nulo; la lista los muestra como "Miembro".

**Rationale**: FR-014 lo exige y evita inferir un rol que nadie declaró. Un código heredado nunca
puede conceder administración.

**Alternativas consideradas**:

- *Marcar los códigos heredados como inválidos*: rompe invitaciones en circulación sin necesidad.
- *Pedir el rol al unirse solo cuando el código no lo trae*: reintroduce el campo que FR-009 prohíbe.

## R5 · Dónde vive la regla "padre/madre = administrador"

**Decisión**: en el servicio que completa la unión, derivada del rol de la invitación.

**Rationale**: el backend ya es autoridad de permisos (Principio V) y hoy existe la misma derivación
en `invitation_service.join_invitation`. Se conserva un único punto, ahora alimentado por la
invitación.

**Alternativas consideradas**:

- *Calcular el permiso en el frontend*: permitiría bypass y duplicaría la regla. Rechazada.
- *Guardar el permiso en la invitación*: dos campos que pueden contradecirse. Rechazada.

## R6 · Parentesco / vínculo familiar

**Decisión (actualizada 2026-11-20)**: el **vínculo familiar** solo se muestra y se exige cuando el
rol elegido es **Otro**; con cualquier otro rol se oculta y se envía como `null`. Sigue sin usarse
como etiqueta principal en la lista de miembros.

**Rationale**: quien invita ya declara la relación mediante el rol (tío, abuelo, etc.); pedir además
un texto libre en todos los casos duplica el dato y añade fricción. Solo **Otro** necesita
precisión adicional. El backend valida la regla para que no dependa del cliente.

**Alternativas consideradas**:

- *Mantenerlo siempre opcional*: no cumple la decisión de producto de ocultarlo y deja datos
  inconsistentes.
- *Hacerlo obligatorio siempre*: contradice la calidez del flujo y obliga a escribir lo que el rol
  ya dice.

## R7 · Impacto en B1 ya implementado

**Decisión**: no se reabre B1. La pantalla de unirse ya tiene un solo campo y las pruebas de flujo
ya esperan solo `codigo`; B2 solo añade el origen del rol.

**Rationale**: evita retrabajo y conserva la línea base de evidencia (typecheck, lint y tests en
verde en ambos frontends).
## R8 · Catálogo ampliado de roles familiares

**Decisión (2026-11-20)**: el rol familiar pasa de `padre|madre|hijo|hija` a
`padre|madre|hijo|hija|tio|abuelo|otro`. Padre y madre conservan el permiso de administrador; hijo,
hija, tío, abuelo y otro entran como miembros.

**Rationale**: la familia real incluye tíos y abuelos, y el producto debe nombrarlos sin obligar a
inventar un texto libre. El permiso se mantiene en el backend y sigue la regla constitucional
(Padre/Madre = administrador), sin abrir administración a roles que no la tenían.

**Alternativas consideradas**:

- *Solo añadir «Otro» y escribir el vínculo*: obliga a texto libre para relaciones comunes (tío,
  abuelo) y pierde la posibilidad de mostrarlas de forma consistente.
- *Dar administración a tío/abuelo*: contradice la Constitución y la decisión D2.
- *Guardar en `parentesco` sin ampliar el enum*: mezcla dos conceptos y rompe el contrato de rol que
  viaja con el código.

**Implementación**: ampliar `FamilyRoleEnum` en el modelo, añadir una migración Alembic con
`ALTER TYPE familyroleenum ADD VALUE` (bloque `autocommit` de Alembic) y actualizar el tipo
`FamilyRole` de ambos frontends. PostgreSQL no permite eliminar valores de enum con facilidad: el
`downgrade` documenta la limitación y deja los valores añadidos.

## R9 · Validación condicional del vínculo familiar

**Decisión**: `parentesco` es obligatorio si y solo si `rol_familiar == otro`; en el resto de roles
debe llegar nulo o ausente. La regla se valida en Pydantic (`model_validator`) y en el servicio antes
de persistir; el frontend la refleja ocultando el campo.

**Rationale**: el backend es la autoridad (Principio V) y no debe aceptar datos incoherentes. Un
cliente manipulado no puede guardar un vínculo con rol Hijo ni dejar Otro sin vínculo. Web y móvil
se liberan en lockstep en esta etapa (pre-release), así que la validación estricta no rompe clientes
en producción; si en el futuro hubiera versiones antiguas, se evaluaría ignorar en vez de rechazar.

**Alternativas consideradas**:

- *Validar solo en el frontend*: se puede saltar y deja datos sucios.
- *Aceptar vínculo con cualquier rol*: vuelve a duplicar la relación y contradice la spec.
- *Hacer el vínculo un campo aparte siempre visible*: reintroduce la fricción que la decisión busca
  quitar.

## R10 · Copy cálido y consistente

**Decisión**: la acción de crear se rotula **Crear familia** (nunca "crear grupo") y la invitación
en Home se rotula **Agregar integrantes a tu familia** (nunca "Invita a tu familia").

**Rationale**: "familia" es el término canónico del producto y suena más cercano que "grupo"; el
segundo copy describe la acción desde el beneficio (agregar integrantes) en lugar de una orden
("invita"). Ambos cumplen el playbook §4 (verbos en la CTA, consecuencias antes de la acción).

**Alternativas consideradas**:

- *Mantener "crear grupo"*: contradice el término canónico y el tono de marca.
- *"Invitar a tu familia"*: más frío y menos claro sobre el resultado.
- *"Añadir miembros"*: "miembros" suena a modelo de datos; "integrantes" es más humano.

## R11 · Aplicación del gate `kitho-ux`

**Decisión**: el plan incorpora explícitamente la matriz de 8 estados, una sola acción primaria,
copy es/en, accesibilidad AA, tokens y responsive para cada pantalla tocada; el detalle vive en
[ux-checklist.md](./ux-checklist.md) y se valida con `jest-axe`, `check-ui`, `check-contrast` y
`check-shared`.

**Rationale**: la skill es obligatoria para cualquier cambio de UI (AGENTS.md) y la Definición de
Hecho (`docs/ux-playbook.md` §10) no se cumple solo con typecheck/lint. El campo condicional añade
un estado nuevo (campo visible con error local) que debe quedar cubierto.

## R12 · Puerta de entrada y orden login → familia

**Decisión (2026-11-20)**: sin sesión, la app muestra el login como primera pantalla y nunca las
pantallas del ciclo de familia (elegir, crear, unirse). La secuencia de entrada queda fijada como
login → perfil mínimo (solo si falta) → ciclo de familia → Home. Un enlace de invitación abierto sin
sesión conserva el código a través del login y, tras autenticarse, entra directo a unirse.

**Rationale**: la regla ya vivía en `useAuthGuard` (web y móvil) y en el contrato D0, pero no estaba
expresada como requisito verificable; sin ella, un enlace directo o un historial puede abrir una
pantalla del ciclo sin sesión y dejar a la persona en un estado incoherente. Conservar el código
entre el login y la unión evita que la garantía de FR-030 se rompa por el paso por login.

**Alternativas consideradas**:

- *Permitir mostrar el ciclo sin sesión y pedir login al confirmar*: expone datos de familia y
  multiplica los estados de error; se descartó.
- *Bloquear solo en web*: rompe la paridad web/móvil que exige el contrato D0; se descartó.
- *Pedir el perfil después del ciclo*: interrumpe la unión ya iniciada y alarga el primer día; se
  mantiene el perfil antes del ciclo, como referencia B1.
- *Confiar en que el enlace trae el código en memoria*: el login navega fuera del flujo y pierde ese
  estado; por eso el código se persiste como "invitación pendiente" (`getPendingInviteCode`).

**Implementación**: `useAuthGuard` mantiene el guard actual (`sin sesión → /auth/login`; rutas
`/family/select`, `/family/create`, `/invite` exigen sesión); el login resuelve el destino con
`nextPath`/`redirectFromSession`; el código pendiente se lee de `lib/session` en ambas plataformas.
La verificación se hace con pruebas de guard (`useAuthGuard.test`) y de flujo, no con backend.

## R13 · Wizard de creación vs formulario único

**Decisión (2026-11-25)**: tres pasos (Nombre → Moneda → Rol + resumen) en ruta única.

**Rationale**: el formulario único no guía las dos consecuencias críticas (moneda irreversible y
padre/madre = administrador). El wizard las secuencia y mantiene una acción primaria por paso
(FR-036...FR-040), sin tocar el backend.

**Alternativas consideradas**:

- *Formulario único mejorado*: menor fricción, pero menos guía; se pospone.
- *Dos pasos (nombre+moneda / rol+resumen)*: menos toques, pero mezcla dos consecuencias en un paso.
- *Sub-rutas por paso*: URL/back reales, pero exige compartir borrador y más archivos; se descarta a
  favor de la ruta única.

## R14 · Borrador con zustand persist

**Decisión (2026-11-25)**: `zustand` + `persist` para el borrador del wizard, en ruta única. Web
`localStorage`; móvil adapter sobre `lib/storage.ts`.

**Rationale**: sobrevivir a recargas y servir de piloto de la decisión de estado de cliente para la
spec 004. Evita introducir dos mecanismos de persistencia y mantiene el borrador fuera del estado de
servidor.

**Alternativas consideradas**:

- *Estado local en memoria*: se pierde al recargar; contradice FR-043.
- *`sessionStorage` a mano*: reimplementa lo que `persist` ya da.
- *Reservar `zustand` solo para la spec 004*: retrasa el piloto; se prefiere validarlo aquí.

**Implementación**: store `{step, nombre, moneda, rolFamiliar, setField, next, back, reset}` bajo
`kitho_family_draft`; `reset` al crear o descartar; en web `skipHydration`/`rehydrate` para evitar
mismatch SSR. No contiene secretos ni datos de servidor.

## R15 · Revocación de invitaciones pendientes

**Decisión (2026-12-01)**: la acción de cancelar del listado (la X en web, el botón **Eliminar
código** en móvil) **revoca** la invitación en el servidor. Se añade
`invitations.revocada_en` (fecha-hora, nullable) y `DELETE /families/me/invitations/{id}` (204).
`pendiente` pasa a ser `usado = false ∧ revocada_en = null ∧ expira_en` futura; el listado y la unión
excluyen las revocadas. Revocar una ya usada o caducada responde `409` sin efecto.

**Rationale**: una X que solo oculta el código en la interfaz dejaría un código válido circulando. La
columna nullable es la migración mínima que invalida sin borrar trazabilidad y es idempotente.

**Alternativas consideradas**:

- *Ocultar solo en el cliente*: el código sigue sirviendo; contradice FR-052.
- *Borrado duro*: pierde el historial de quién emitió y cuándo; dificulta auditar.
- *Enum de estado completo (`emitida|usada|caducada|revocada`)*: obliga a migrar `usado` y reescribir
  consultas; se prefiere una columna adicional.

**Implementación**: migración `010_invitation_revoked_at`; servicio `revoke_invitation` con permiso de
administrador y comprobación de estado; el contrato añade §6 y el error `invitationCodeRevoked`.

## R16 · Orden de la lista de integrantes por rol

**Decisión (2026-12-01)**: orden fijo en el cliente con un mapa de rango sobre `rol_familiar`:
`padre` 1, `madre` 2, `hijo`/`hija` 3, `abuelo`/`abuela` 4, `tio`/`tia` 5, `sobrino`/`sobrina` 6,
`otro` 7, `null` 8. Empate con `Intl.Collator` del locale activo sobre `nombre_visualizacion`. Misma
función en web y móvil.

**Rationale**: la lista está acotada a 5 integrantes activos (plan gratuito); ordenar en cliente evita
un cambio de contrato y un orden distinto entre plataformas. El collator respeta acentos y mayúsculas
del idioma activo.

**Alternativas consideradas**:

- *Ordenar en el backend*: añade parámetros de orden al contrato y pruebas de servidor para algo que
  la vista ya conoce; no aporta valor con 5 filas.
- *Orden alfabético global*: ignora la jerarquía familiar pedida.
- *Orden por fecha de alta*: no refleja la relación familiar.

**Implementación**: helper `sortMembersByRole(members, locale)` duplicado en `lib/` de web y móvil;
se aplica antes de renderizar; incluye a los integrantes sin rol al final.

## R17 · Fila única (web y móvil) y centrado del modal web

**Decisión (2026-12-01)**: en móvil se elimina `flexWrap` y `minWidth` de la fila; identidad con
`flex: 1, minWidth: 0` y acciones que no se encogen; nombre con elipsis (`numberOfLines={1}`) y el rol
se recorta antes. En web se elimina `flex-col`/`sm:flex-row` del `<li>` (fila única a todo ancho),
la identidad pasa a `min-w-0 flex-1` con nombre y rol `truncate`, y lápiz, flecha y X se agrupan en un
contenedor `shrink-0 flex-nowrap`. En web, el `<dialog>` recibe `m-auto` para recuperar el centrado del
user-agent que el preflight de Tailwind anula, con `max-h` y scroll interno.

**Decisión (2026-12-01, invitación en móvil)**: en la tarjeta de invitación pendiente de móvil se
retira la X de la cabecera y la cancelación pasa a un tercer botón **Eliminar código**; los tres
botones (Copiar, Compartir, Eliminar código) se apilan a ancho completo (`alignItems: "stretch"`), con
el contenido centrado, para que las etiquetas largas en español no se recorten a 320 px.
*(Sustituida el 2026-12-16: móvil vuelve a la X en la cabecera; Copiar y Compartir permanecen
apilados.)*

**Rationale**: son las dos causas reales del defecto. `dialog.showModal()` centra con `margin: auto`;
Tailwind Preflight fija `margin: 0`, por eso el modal aparece descentrado. En React Native,
`flexWrap: "wrap"` junto a `minWidth: 180` empuja las acciones a una segunda fila.

**Alternativas consideradas**:

- *Posicionamiento manual `position: fixed` + transform en web*: reimplementa el centrado nativo.
- *Ocultar el rol en móvil*: pierde información; se prefiere truncar.
- *Scroll horizontal de la fila*: rompe la lectura y el touch.

**Implementación**: `frontend-web/components/ui/Dialog.tsx` con `m-auto`; `frontend-mobile/app/(app)/
(tabs)/family/members.tsx` sin `flexWrap`, con truncado y acciones fijas.

## R18 · Refresco automático de Familia sin recargar (FR-062, UX-10) · decisión sustituida

> **Actualización 2026-12-16**: la revalidación de respaldo pasa a 30 s y deja de ser el mecanismo
> principal; se sustituye por la solución híbrida WebSocket + REST de R19. El refresco silencioso,
> foco/visibilidad/`AppState` y la limpieza de códigos aceptados se mantienen.

**Decisión (2026-12-15)**: revalidar en cliente `GET /families/me` y, para administradores,
`GET /families/me/invitations` cada 5 s mientras la pantalla está visible/activa, además de al
recuperar foco/visibilidad (web) o al volver a primer plano (móvil). El refresco es silencioso: no
activa el estado de carga inicial ni muestra errores transitorios; retira del listado y del diálogo
de invitación cualquier código que ya no esté pendiente.

**Rationale**: el backend ya expone listados de pendientes y no hay WebSocket/push para cambios de
membresía; la revalidación periódica acotada a la pantalla visible resuelve el caso de aceptación
desde otra cuenta sin añadir infraestructura ni contrato nuevo. Escuchar foco/visibilidad da
respuesta inmediata al volver a la app.

**Alternativas consideradas**:

- *Recarga manual o botón*: el usuario reportó que solo desaparecía al actualizar la pantalla; no
  cumple UX-10.
- *WebSocket/SSE*: añade infraestructura, autenticación y complejidad fuera de spec para un caso
  puntual.
- *Polling global de toda la app*: consume red en pantallas donde los cambios no son relevantes;
  se limita a Familia y a la pestaña/app activa.

**Implementación**: efectos de polling en `frontend-web/app/(app)/family/members/page.tsx` y
`frontend-mobile/app/(app)/(tabs)/family/members.tsx`, con `visibilitychange`/`focus` y `AppState`;
pruebas de tick en `frontend-{web,mobile}/__tests__/flows.test.tsx`.

## R19 · Actualización híbrida WebSocket + REST de Familia (FR-062...FR-065, SC-022/SC-023)

**Decisión (2026-12-16)**: añadir un WebSocket autenticado en `/api/v1/ws/family` que **solo señala
invalidaciones** (`family.changed`, `invitations.changed`). Los clientes revalidan siempre por REST
(`GET /families/me` y, para administradores, `GET /families/me/invitations`), que sigue siendo la
única fuente de verdad. Con el socket abierto se elimina el polling de 5 s; si el socket no está
abierto se reintenta con backoff (1, 2, 4, 8, 16 y máx. 30 s con jitter) y se mantiene un respaldo
REST cada 30 s. Al recuperar foco/visibilidad/`AppState` se refresca una vez y se reconecta; al
ocultar o pasar a segundo plano se cierra el socket.

**Rationale**: el polling de 5 s consume red y batería aunque nadie cambie nada y sigue teniendo
hasta 5 s de latencia. Un WebSocket de invalidación da latencia de ~1 s y consume solo cuando hay
mutaciones, sin convertir el socket en un segundo contrato de datos: no transporta integrantes,
códigos, roles ni permisos, por lo que no duplica reglas de negocio ni amplía la superficie de
seguridad. REST y el manejo de `401`/`403` existentes ya reconcilian sesión y membresía; el evento
solo dispara esa revalidación.

**Seguridad**: el access token viaja en el primer mensaje `{"type":"auth","token":"..."}` (≤5 s,
máximo 4096 caracteres), nunca en la query string ni en logs; se reutiliza `verify_token` y se
comprueba usuario activo, membresía activa y familia activa. Si hay cabecera `Origin`, debe estar en
`CORS_ORIGINS` (los clientes nativos no la envían). Cierres: `4400` mensaje inválido, `4401` token
inválido/caducado/usuario inactivo (también al caducar una conexión abierta), `4403` sin membresía o
membresía retirada, `4408` timeout de auth y `1008` origen no permitido. Heartbeat: `ping` cada
25 s y sin `pong` en 10 s se cierra y reconecta.

**Emisión**: después de `commit()`, best-effort, a través de `publish_family_changed` /
`publish_invitations_changed`. Un fallo de envío nunca rompe ni revierte la mutación; las mutaciones
fallidas no emiten y la caducidad de invitaciones no emite (la cubren foco y respaldo). Las rutas
son síncronas y corren en threadpool: el gestor captura el event loop al conectar y publica con
`run_coroutine_threadsafe`; serializa envíos por conexión con `asyncio.Lock`. Expulsión, salida,
eliminación de familia y de cuenta envían primero el evento y luego cierran las conexiones afectadas
con `4403`, dando al cliente la invalidación antes de la reconciliación REST.

**Alternativas consideradas**:

- *Mantener polling de 5 s (R18)*: simple, pero con latencia y consumo innecesarios; se conserva
  solo como respaldo de 30 s si no hay socket. Rechazada como mecanismo principal.
- *SSE*: también unidireccional y suficiente, pero el stack ya soporta WebSocket (`uvicorn[standard]`)
  y permite ping/pong y cierres con código; se elige WebSocket para paridad web/móvil.
- *WebSocket con datos de integrantes/códigos*: elimina la revalidación, pero duplica reglas y
  estado en cliente, complica permisos y filtraciones entre familias. Rechazada.
- *Transportar eventos con lógica de negocio en cliente*: contradice el Principio V (backend como
  autoridad). Rechazada.
- *Redis pub/sub desde el inicio*: necesaria con varios workers/instancias, pero el despliegue
  actual es un solo proceso Uvicorn y el scheduler no sirve WebSocket; se aísla la publicación en
  `events.py` para migrar sin cambiar el contrato.

**Límite de escalado**: el gestor vive en memoria y es válido para un único proceso Uvicorn (sin
`--workers >1` ni varias instancias). Si se escala, sustituir `manager.publish_events` por Redis
pub/sub manteniendo los mismos mensajes y códigos de cierre. No hay cambios de modelo de datos,
migraciones, dependencias ni copy.

**Implementación**: `backend/app/realtime/{manager,auth,events}.py`,
`backend/app/api/v1/realtime.py`, publicación en `invitation_service`, `family_service` y
`user_service`; `frontend-{web,mobile}/{lib/realtime.ts,hooks/useFamilyRealtime.ts}` e integración
en la pantalla Familia con agrupación de ~200 ms, sin peticiones concurrentes duplicadas y con
contador de generación para ignorar sockets antiguos. Pruebas en `backend/tests/test_realtime.py` y
`frontend-{web,mobile}/__tests__/realtime.test.tsx` + flujos actualizados.

## R20 · Bajas de administradores y X móvil (2026-12-16)

**Decisión**: `remove_member` solo acepta objetivos con permiso `member`; cualquier objetivo
`admin` responde `400` (`Admins cannot remove other admins`). La interfaz web y móvil no renderiza
**Expulsar** en filas de administradores. Para salir, el administrador usa **Abandonar familia**,
que conserva la reasignación automática del integrante activo más antiguo si no queda ningún
administrador. La cancelación de invitaciones vuelve a ser una X en la cabecera también en móvil,
con la misma confirmación y estados que en web.

**Rationale**: el permiso de administración no debe convertirse en una vía para expulsar a un par;
la salida voluntaria conserva la intención y evita carreras entre administradores. La X reduce la
carga visual de la tarjeta y mantiene paridad web/móvil.

**Alternativas consideradas**:

- *Permitir a un administrador expulsar a otro si queda al menos uno*: era el comportamiento previo,
  pero contradice la regla de producto y permite que una mayoría circunstancial saque a un par.
- *Mostrar Expulsar deshabilitado con explicación*: conserva la acción visible pero sugiere una
  capacidad que no existe; se prefiere ocultarla y dejar la salida en **Abandonar familia**.
- *Mantener el botón inferior en móvil*: funciona, pero rompe la paridad y la jerarquía de la
  cabecera; la X ya está validada en web.

**Límite**: la revocación de administración sigue siendo una acción separada para administradores
promovidos no padre/madre; una vez revocados son miembros normales y pueden ser dados de baja. Los
roles padre/madre nunca se revocan y solo salen por **Abandonar familia**.

## R21 · Persistencia de la marca de la tarjeta "Puesta en marcha" (2026-12-16)

**Decisión**: la marca `puesta_en_marcha_vista` vive en la **membresía** (persona + familia), con
`false` por defecto; se expone en `GET /families/me` y se fija con
`POST /families/me/puesta-en-marcha/seen`. Se rearma (vuelve a `false`) para los integrantes activos
restantes cuando una baja, salida o eliminación deja la familia con 1 integrante activo.

**Rationale**: la regla es "una vez por persona y familia" y debe sobrevivir a cambios de dispositivo y
reinstalaciones (FR-067/FR-069), lo que descarta el almacenamiento local. La membresía ya es la unidad
persona↔familia y se crea de nuevo al cambiar de familia, así que el reinicio por familia sale gratis.
El único paso que puede volver a quedar incompleto es "invitar" (perfil y familia están resueltos antes
de Home), de ahí que el rearme se dispare al caer a 1 integrante activo.

**Alternativas consideradas**:

- *`localStorage`/AsyncStorage por dispositivo*: no cumple "una sola vez" entre dispositivos ni tras
  reinstalar; además UX-01 se definió "sin backend nuevo".
- *Marca por usuario y no por familia*: impediría volver a ver la tarjeta en una familia nueva
  (contradice FR-069).
- *Recontar el rearme solo en cliente en cada Home*: obliga a escrituras repetidas y depende del
  dispositivo; el servidor ya conoce el número de integrantes activos.

**Límite**: sin conexión no se puede persistir la marca; la tarjeta se comporta como no vista y se
reintenta al recuperar red (edge case de `spec.md`).

## R22 · Alineación del encabezado del bloque de código (2026-12-16)

**Decisión**: en `InviteCode` (web y móvil), el título **Código de invitación**, la insignia de estado
y la X comparten una fila con alineación vertical centrada. En móvil, `Badge`
(`alignSelf: "flex-start"`) se neutraliza **solo** en esa cabecera; no se cambia el `Badge` global. Si
no caben, el título se trunca con elipsis antes de mover la insignia o la X.

**Rationale**: el `Badge` global usa `alignSelf: "flex-start"` porque en la mayoría de sus usos va solo
y pegado arriba; dentro de una fila con la X (touch ≥44) el efecto es que la insignia "flota" más
arriba. Corregirlo de forma local respeta los demás usos y mantiene paridad con web, que ya centra la
fila con `items-center`.

**Alternativas consideradas**:

- *Cambiar `Badge` global a `alignSelf: "center"`*: arreglaría esta cabecera pero altera otros usos
  (título + insignia apilados), con riesgo de regresión sin ganancia.
- *Permitir que la insignia/X salten de línea*: reproduce el desajuste que se quiere eliminar ("unos
  más arriba y otros más abajo").

## R23 · Reaparición de la tarjeta en Home abierto y copy del tercer paso (2026-12-17)

**Decisión**: Home (web y móvil) revalida la familia al volver a Home/enfocar, al recuperar
foco/visibilidad/`AppState` activo y al recibir `family.changed` por el WebSocket ya existente. Si
`member_count` vuelve a 1 (o el estado revalidado deja un paso incompleto), se reinicia el estado
local de ocultado de la tarjeta (`checklistDismissed`, temporizador/animación y ref de marcado) y la
tarjeta vuelve a mostrarse sin recargar; al recompletar los tres pasos se muestra una vez más durante
30 s y se vuelve a marcar. El tercer paso usa **Agregar integrantes a tu familia** / **Add members to
your family** mientras está pendiente e **Integrantes agregados** / **Members added** cuando está
completo, sin conteo.

**Rationale**: el backend ya rearma `puesta_en_marcha_vista` cuando la familia queda con 1 integrante
activo, pero el componente de Home podía conservar el ocultado local tras el autoocultado de 30 s y
no volver a mostrar la tarjeta aunque el servidor ya la considerara pendiente (especialmente en
móvil, donde la pestaña Home permanece montada). Reiniciar solo estado local evita recargas y cambios
de contrato. El copy de completado se alinea con los otros dos pasos en pasado ("Perfil completo",
"Familia creada", "Integrantes agregados") y la insignia **Pendiente**/**Completado** comunica el
estado sin mostrar un conteo que cambia con cada miembro.

**Alternativas consideradas**:

- *Requerir recargar o volver a montar Home*: contradice "si falta un paso se vuelve a mostrar" en una
  app móvil con pestaña persistente.
- *Usar "Integrantes agregados" también como etiqueta pendiente*: mostraría como cumplido un paso que
  falta y confundiría a la persona.
- *Mantener "Ya son {count} en la familia"*: el cambio de copy solicitado pide una etiqueta tipo
  "integrantes agregados" y el conteo puede quedar desactualizado si se retiran integrantes.

**Límite**: el rearme sigue dependiendo de que la API REST responda; si Home está offline, conserva
el último estado conocido y reintenta en la siguiente revalidación o al recuperar conexión.
