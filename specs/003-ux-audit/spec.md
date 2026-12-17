# Feature Specification: Ciclo de vida de la familia (Día 1)

**Feature Branch**: `003-ux-audit`

**Created**: 2026-11-19

**Status**: B1 y B2 implementados · Enmiendas 2026-12-15, 2026-12-16 y 2026-12-17 aplicadas

**Input**: User description: "B2: el rol viaja en el código de invitación; spec nueva de 003 con el
ciclo de familia (B1 + B2). Las finanzas se desarrollan después (spec 004); esta etapa cubre solo
el ciclo de vida de la familia."

## Clarifications

### Session 2026-11-19

- Q: ¿Cuál debe ser la acción primaria en la pantalla de elegir familia después del login? → A: Contextual: con código de invitación pendiente, "unirme" es primaria; sin código, "crear" es primaria.

### Session 2026-11-20

- Q: ¿Qué opciones debe ofrecer el selector de rol al invitar a una persona y qué permiso otorga cada una? → A: Padre y Madre administran; Hijo, Hija, Tío, Abuelo y Otro entran como miembros. Al elegir **Otro** se muestra y exige el vínculo familiar; con cualquier otra opción el campo no se muestra ni se envía.
- **Copy acordado**: la acción para crear la familia se rotula **Crear familia** (no "crear grupo") y la invitación en Home se rotula **Agregar integrantes a tu familia** (no "Invita a tu familia").
- Q: ¿Debe la spec fijar explícitamente que el login es siempre la primera pantalla y que el ciclo de familia (elegir, crear, unirse) es inaccesible sin sesión? → A: Sí; sin sesión la persona ve el login y nunca las pantallas del ciclo, en web y móvil.
- Q: Cuando alguien abre un enlace de invitación sin tener sesión, ¿cuál debe ser el orden correcto de entrada? → A: Login primero conservando el código; tras autenticarse va directo a **Unirme**, sin pasar por la elección de familia.
- Q: En el primer acceso, ¿dónde debe colocarse el perfil mínimo dentro de la secuencia de entrada? → A: Antes del ciclo de familia, solo si falta (login → perfil → ciclo de familia → Home).

### Session 2026-11-25

- Q: ¿Cómo se guía la creación de familia? → A: wizard de **3 pasos** (Nombre → Moneda → Rol + resumen), una sola acción primaria por paso; sigue siendo una **ruta única** con estado en cliente.
- Q: ¿Se conserva el borrador entre recargas? → A: sí, con **zustand + `persist`** (piloto de la decisión de estado para spec 004); se limpia al crear o al descartar.
- Q: ¿Cambia el contrato backend? → A: no; `POST /families` se llama una sola vez al confirmar el último paso.

### Session 2026-11-26

- Q: ¿Cómo debe dejar de mostrarse a quien invitó un código que ya fue aceptado? → A: con un endpoint de consulta: la pantalla de Miembros vuelve a consultar el estado de la invitación guardada y, si ya fue usada, deja de mostrarla y ofrece generar otra.
- Q: ¿Cómo se llama la sección de la familia en la interfaz? → A: **Familia** (antes "Miembros"): se cambia la etiqueta de navegación y el acceso desde Home a "Ver familia"; el encabezado interno sigue siendo "Integrantes".
- Q: ¿Dónde deben estar las acciones de perfil y cierre de sesión? → A: en el menú del avatar de la barra superior (web) con **Perfil** y **Cerrar sesión**; en móvil, **Cerrar sesión** en la pantalla de Perfil (no hay avatar superior).
- Q: ¿El cierre de sesión desde el menú del avatar pide confirmación? → A: sí, reutiliza el diálogo de confirmación que ya usa Ajustes.
- Q: ¿Qué ocupa el lugar de "Cerrar sesión" en Ajustes? → A: se quita de Ajustes; "Cerrar sesión" queda en el menú del avatar (web) y en Perfil (móvil), y Ajustes pasa a ofrecer **Eliminar cuenta**.
- Q: ¿Qué hace exactamente "Eliminar cuenta"? → A: **soft delete**: desactiva la cuenta sin borrar su fila (bloquea login, sesión y refresh) y conserva los datos mínimos para no romper las referencias; si es el único integrante activo, la familia se marca como eliminada; si hay más integrantes, la membresía queda inactiva y se reasigna el rol de administrador.
- Q: ¿Cómo se presentan las acciones sobre integrantes en la lista? → A: **Promover** y **Expulsar** pasan a ser controles solo-icono con nombre accesible (flecha ascendente y cruz); la fila de la propia persona muestra un lápiz que abre **Editar perfil**.
- Q: ¿Qué secciones quedan en Ajustes? → A: se retira de Ajustes la tarjeta de **Perfil** (editar datos y avatar); esas acciones viven solo en Perfil y en el lápiz de Integrantes. Ajustes mantiene Apariencia, Idioma, Cuenta (Eliminar cuenta), Acerca de y Legal.

### Session 2026-12-01

- Q: ¿Qué copy debe encabezar Crear familia y dónde se explica la moneda? → A: el subtítulo de entrada comunica la familia y sus beneficios, sin moneda; la consecuencia de la moneda se explica en el paso 2, antes del selector (`family.wizardStepCurrencyHint`), y la tarjeta de entrada deja de mencionarla.
- Q: ¿El wizard debe reiniciar siempre en el paso 1? → A: no; una entrada nueva abre en el paso 1 y una recarga retoma el paso guardado, preservando FR-043/SC-015.
- Q: ¿Qué copy debe tener la pantalla de elección de familia? → A: se elimina la promesa de finanzas "en una próxima entrega"; el subtítulo invita a crear o unirse y cada tarjeta declara su consecuencia (ser administrador o unirse con el código recibido).
- Q: ¿Qué pasa con el copy de Ajustes y Aviso legal que aún anunciaba finanzas futuras? → A: se alinea con la spec 004 ya implementada: "Acerca de Kitho" y el aviso legal describen la organización de la familia y sus finanzas en presente, sin prometer entregas futuras ni presupuestos aún no disponibles.
- Q: ¿Dónde vive la invitación en la pantalla Familia? → A: la sección deja el cuerpo y pasa a un botón **Invitar** arriba a la derecha del card **Integrantes**, visible solo para administradores; el botón abre la invitación en un **diálogo modal**. Con 5 integrantes activos el botón queda deshabilitado.
- Q: ¿Cómo se eligen los roles al invitar? → A: en dos niveles. El primer selector ofrece padre, madre, hijo, hija y otro. Al elegir **Otro**, aparece un segundo selector con abuelo, abuela, tío, tía, sobrino, sobrina y otro; este último no pide texto y se guarda como `otro`. El wizard de creación no cambia: sigue ofreciendo solo padre y madre.
- Q: ¿Qué ocurre con los códigos pendientes que ya se generaron? → A: se muestran en una tarjeta **Invitaciones** debajo de **Integrantes**, visible solo para administradores y solo cuando hay códigos pendientes (no usados y no caducados), cada uno con copiar y compartir. Se alimenta de un endpoint nuevo `GET /api/v1/families/me/invitations`.
- Q: ¿Qué ve quien no administra? → A: no ve el botón **Invitar**, ni la tarjeta de invitaciones, ni códigos; se elimina el mensaje que explicaba por qué no podía invitar.
- Q: ¿El vínculo familiar sigue siendo texto libre y viaja en el contrato? → A: no. El vínculo se elige del segundo selector y viaja como `rol_familiar`; `parentesco` sale de `CreateInvitationRequest` e `InvitationResponse`. Las columnas y los datos históricos se conservan, y al unirse se sigue copiando el `parentesco` heredado si existe.
- Q: ¿Qué spec recibe estas clarificaciones? → A: se aplican a **003-ux-audit** (pantalla Familia: Integrantes e Invitaciones); la spec 004 no cambia.
- Q: ¿Qué ocurre al pulsar la X de una invitación pendiente? → A: se **revoca** en el servidor: el código deja de poder usarse, desaparece del listado y la confirmación nombra el rol de la invitación. Requiere un endpoint de cancelación nuevo.
- Q: ¿En qué plataformas aplican la cancelación y el orden por rol? → A: web y móvil, en paridad.
- Q: ¿Cómo se desempatan dos integrantes con el mismo rol? → A: orden fijo por rol (padre, madre, hijo/hija, abuelo/abuela, tío/tía, sobrino/sobrina, otro y al final sin rol) y, dentro del mismo rol, alfabético por nombre visible.
- Q: ¿Cómo cabe un nombre largo en una sola fila móvil? → A: nombre y rol en dos líneas a la izquierda (nombre truncado con elipsis; el rol se trunca antes), acciones a la derecha; nunca una segunda fila de acciones.
- Q: ¿La fila única de integrante aplica también a web? → A: sí. En web, en todos los anchos (320–1440), identidad a la izquierda y acciones (lápiz, flecha y X) a la derecha, sin desbordar a una segunda fila, con el mismo truncado que móvil.
- Q: ¿Cómo se presenta la cancelación en la invitación pendiente de móvil? → A: solo en móvil se quita la X de la cabecera; la cancelación pasa a un botón **Eliminar código** al final de la tarjeta (misma revocación, confirmación que nombra el rol). Los tres botones de la invitación (Copiar, Compartir, Eliminar código) van apilados a ancho completo y centrados. *(Sustituida el 2026-12-16: móvil vuelve a mostrar la X en la cabecera y conserva Copiar y Compartir en el bloque de acciones.)*
- Q: ¿Qué cambia en la fila de integrante de móvil? → A: la X y la flecha se agrupan más pegadas a la derecha, sin desbordar a una segunda fila.

### Session 2026-12-15

- Q: ¿Cuántos integrantes activos admite una familia en el plan gratuito? → A: máximo **5** integrantes activos; los planes de pago y la facturación quedan fuera de alcance.
- Q: ¿Cuántas personas pueden administrar una familia? → A: máximo **2** administradores activos. Cualquier administrador puede promover a otro integrante mientras haya un cupo libre.
- Q: ¿El rol familiar cambia al promover o revocar administración? → A: no. El rol familiar (`rol_familiar`) queda fijo tras unirse; solo cambia el permiso de administración.
- Q: ¿Qué ocurre con padre y madre? → A: al crear o unirse con rol `padre` o `madre` obtienen administración automáticamente y la conservan mientras estén en la familia; ocupan una de las 2 plazas de administrador.
- Q: ¿Quién puede revocar administración y a quién? → A: solo un administrador con rol `padre` o `madre`, y solo a administradores promovidos que no tienen rol `padre` ni `madre`. La promoción usa flecha ascendente y la revocación flecha descendente, con confirmación que nombra a la persona.
- Q: ¿Qué pasa si sale o se elimina el último administrador? → A: se promueve automáticamente al integrante activo más antiguo; si todavía queda al menos un administrador, no se cambia nada.
- Q: ¿Qué ocurre con familias existentes por encima de los límites? → A: se conservan sin bajas ni degradaciones automáticas (grandfathering), pero se bloquean nuevas uniones, invitaciones y promociones mientras sigan por encima de los límites.
- Q: ¿Qué placeholder debe mostrar el nombre visible en el perfil? → A: exactamente `ana`, en español e inglés.
- Q: ¿Cómo se refleja que un código ya fue aceptado en la pantalla de quien invitó sin recargar? → A: la pantalla Familia revalida integrantes e invitaciones pendientes mientras está visible/activa (al recuperar foco y periódicamente cada 5 s); el código aceptado desaparece y la persona nueva aparece sin actualizar manualmente la pantalla. *(Sustituida el 2026-12-16: el intervalo de 5 s se reemplaza por señal WebSocket + respaldo REST cada 30 s; ver la sesión siguiente y FR-062.)*

### Session 2026-12-16

- Q: ¿Cómo debe actualizarse la pantalla Familia sin recargar y sin mantener el polling de 5 s? → A: con un canal WebSocket autenticado que **solo señala invalidaciones** (`family.changed`, `invitations.changed`); los datos y las reglas siguen viniendo por REST (`GET /families/me` y, para administradores, `GET /families/me/invitations`). Con el socket abierto no hay polling; al perderlo se reintenta con backoff y se conserva un refresco de respaldo cada 30 s.
- Q: ¿Qué puede viajar por el WebSocket? → A: solo el mensaje de autenticación del cliente, `ping`/`pong` y mensajes de invalidación con `family_id`; nunca integrantes, códigos de invitación, roles ni permisos.
- Q: ¿Cuándo se emiten los eventos y qué pasa si fallan? → A: después del `commit()` de la mutación y en modo best-effort; un fallo de envío no revierte ni falla la operación. Las mutaciones fallidas o revertidas no emiten eventos. La caducidad de invitaciones no emite evento: la cubren el foco/retorno y el respaldo REST.
- Q: ¿Qué ocurre al expulsar, salir, eliminar la familia o eliminar la cuenta? → A: se envía primero el evento a las conexiones afectadas y después se cierran con `4403`; la siguiente revalidación REST sigue el flujo de reconciliación de sesión existente.
- Q: ¿Cómo se escala el canal? → A: el gestor de conexiones vive en memoria y es válido para el único proceso Uvicorn actual (`docker-compose.yml` no usa varios workers). Si en el futuro hay varios workers o instancias, se sustituirá la publicación por Redis pub/sub sin cambiar el contrato con los clientes.
- Q: ¿Quién puede dar de baja a un integrante? → A: solo un administrador activo puede expulsar a integrantes con permiso `member`. Ningún administrador puede expulsar a otro administrador; para salir, el administrador debe usar **Abandonar familia**. El backend MUST rechazar la baja de un administrador aunque la interfaz no ofrezca la acción.
- Q: ¿Dónde se muestra la cancelación de una invitación en móvil? → A: igual que en web, como icono X con nombre accesible en la parte superior derecha de la tarjeta; la confirmación que nombra el rol se conserva y Copiar y Compartir siguen en el bloque de acciones.
- Q: ¿Qué spec recibe el comportamiento de la tarjeta **Puesta en marcha**? → A: se aplica a **003-ux-audit** (Home / UX-01, FR-020); la spec 004 no cambia.
- Q: ¿Dónde se persiste que la tarjeta **Puesta en marcha** ya se mostró? → A: en el backend, por persona y familia (atributo de la membresía); no en memoria del dispositivo.
- Q: ¿Cuándo se marca la tarjeta **Puesta en marcha** como "ya mostrada"? → A: al renderizarla por primera vez con los tres pasos completos, sin esperar a que terminen los 30 s.
- Q: ¿La marca de "ya mostrada" se rearma cuando un paso vuelve a quedar incompleto? → A: sí; con un paso incompleto la tarjeta se muestra siempre y, al recompletar los tres, vuelve a mostrarse una vez durante 30 s.
- Q: ¿El estado "ya mostrada" se reinicia al cambiar de familia? → A: sí; se guarda por persona + familia, así que en una familia nueva la tarjeta vuelve a mostrarse una vez.
- Q: ¿Cómo deben alinearse el título "Código de invitación", la insignia de estado y la X dentro de cada bloque de código de la tarjeta **Invitaciones**? → A: los tres MUST quedar centrados verticalmente sobre la misma línea horizontal, sin que ninguno quede más arriba o más abajo, en web y móvil; si no caben, el título se acorta antes que romper la línea.

### Session 2026-12-17

- Q: Si la tarjeta **Puesta en marcha** ya se ocultó en esta sesión de Home y luego se elimina al último integrante hasta dejar solo a la persona creadora, ¿cómo debe reaparecer en Home si la pantalla sigue abierta (por ejemplo, en móvil al volver desde Familia)? → A: Reaparece automáticamente al revalidar el estado de la familia (al volver a Home, recuperar foco o recibir `family.changed`), reiniciando el ocultado local de la tarjeta.
- Q: ¿El copy del tercer paso debe ser **Integrantes agregados** como etiqueta fija en ambos estados, o solo cuando el paso está completado? → A: Solo como etiqueta de completado (**Integrantes agregados** / **Members added**); mientras está pendiente se mantiene **Agregar integrantes a tu familia** / **Add members to your family**, sin conteo.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Entrar y entender para qué sirve Kitho (Priority: P1)

Una persona abre Kitho por primera vez. Antes de pedirle una cuenta, la pantalla le dice qué es
Kitho hoy (el lugar de la familia para organizarse), qué llegará después (finanzas y presupuestos,
en camino) y qué ocurre con sus datos. Entra con Google y continúa.

**Why this priority**: sin esta explicación la primera pantalla es una barrera de confianza y el
producto promete algo que todavía no existe.

**Independent Test**: una persona que solo ve la pantalla de entrada puede decir en una frase qué
hace Kitho y qué no hace todavía.

**Acceptance Scenarios**:

1. **Given** una persona sin sesión, **When** abre la app, **Then** ve la promesa de organización,
   la mención de finanzas "en camino", una sola acción de acceso y una nota de confianza.
2. **Given** una persona sin sesión, **When** activa el acceso con Google y es nueva, **Then**
   continúa al perfil mínimo (solo si falta), nunca a Home.
3. **Given** una persona sin sesión, **When** el acceso falla, **Then** ve un mensaje claro con
   opción de reintentar.
4. **Given** una persona sin sesión, **When** intenta abrir directamente una pantalla del ciclo de
   familia, **Then** es enviada al login y no ve esa pantalla.

---

### User Story 2 - Crear la familia o unirse con un código (Priority: P1)

Una persona con sesión y sin familia elige entre crear una familia o unirse con un código. Cada
opción declara su consecuencia antes de elegir: crear implica nombre, moneda única y ser
administrador; unirse implica que el rol lo define quien invita.

**Why this priority**: es el único camino para llegar a Home; si se elige mal, el error aparece
después y cuesta corregirlo.

**Independent Test**: se puede probar cada camino por separado y ambos terminan en Home con una
familia activa.

**Acceptance Scenarios**:

1. **Given** una persona sin familia, **When** crea una familia, **Then** queda como administrador
   con el rol padre o madre, la familia tiene una moneda única y llega a Home.
2. **Given** una persona sin familia, **When** abre "unirme", **Then** solo se le pide el código;
   no se le piden rol ni parentesco.
3. **Given** una persona sin familia, **When** introduce un código válido, **Then** entra en esa
   familia con el rol declarado en el código y llega a Home.
4. **Given** una persona sin familia, **When** el código está usado, caducado o no existe,
   **Then** ve el motivo concreto y puede corregir o volver a elegir.
5. **Given** una persona sin familia que llegó con un código de invitación pendiente, **When** ve
   la pantalla de elegir familia, **Then** "unirme con un código" es la acción primaria y el código
   aparece listo para confirmar.

---

### User Story 3 - Invitar declarando el rol de la persona invitada (Priority: P1)

Quien administra la familia genera un código de un solo uso e indica quién va a entrar en dos
niveles: padre, madre, hijo, hija u otro; si elige **Otro**, elige a su vez abuelo, abuela, tío,
tía, sobrino, sobrina u otro. Quien se une no vuelve a elegir rol.

**Why this priority**: define los permisos de cada integrante en el momento correcto, sin pedirle
datos de modelo a quien solo quiere entrar.

**Independent Test**: con dos cuentas, se genera un código con cada rol y se verifica el permiso
con el que entra la segunda cuenta.

**Acceptance Scenarios**:

1. **Given** una persona administradora, **When** genera un código con rol padre o madre,
   **Then** quien lo use entra como administrador de esa familia.
2. **Given** una persona administradora, **When** genera un código con rol hijo o hija,
   **Then** quien lo use entra como miembro, sin permisos de administración.
3. **Given** una persona que no administra, **When** entra a la pantalla Familia, **Then** no ve el
   botón **Invitar** ni la tarjeta de invitaciones, y tampoco accede a ningún código.
4. **Given** un código ya emitido antes de este cambio (sin rol declarado), **When** alguien lo
   usa, **Then** entra como miembro y la lista lo muestra como "Miembro".
5. **Given** una persona administradora que elige **Otro** en el primer selector, **When** abre el
   segundo selector, **Then** elige entre abuelo, abuela, tío, tía, sobrino, sobrina u otro; la
   opción **Otro** del segundo nivel no pide texto y se guarda como `otro`; con cualquier opción del
   primer nivel distinta de **Otro**, el segundo selector no aparece ni se envía.
6. **Given** una persona administradora con códigos pendientes, **When** vuelve a la pantalla
   Familia, **Then** ve la tarjeta **Invitaciones** con cada código vigente listo para copiar o
   compartir.
7. **Given** una invitación pendiente, **When** la persona administradora pulsa la X y confirma la
   cancelación, **Then** el código deja de funcionar, desaparece del listado y se confirma junto a
   la tarjeta **Invitaciones**.
8. **Given** la pantalla Familia abierta con el canal en tiempo real conectado, **When** otra
   persona acepta una invitación, **Then** en unos pocos segundos (objetivo ≤2 s) el código
   desaparece y aparece la persona nueva sin recargar; si el canal no está disponible, el respaldo
   REST lo refleja en ≤30 s o al volver a la pantalla.
9. **Given** una persona que es expulsada o sale de la familia mientras tiene la pantalla abierta,
   **When** se confirma la mutación, **Then** recibe primero la invalidación y su siguiente
   revalidación REST la lleva por el flujo de reconciliación de sesión existente.

---

### User Story 4 - Volver a entrar cuando ya hay familia (Priority: P2)

Una persona que ya pertenece a una familia abre la app y llega directo a Home, donde ve el estado
de su familia y qué le falta hacer. Las finanzas se anuncian como próximas, no como disponibles.

**Why this priority**: el regreso no debe pagar el costo del onboarding otra vez.

**Independent Test**: con una cuenta con familia, abrir la app lleva a Home sin pasar por el ciclo
de familia.

**Acceptance Scenarios**:

1. **Given** una persona con familia, **When** entra, **Then** llega a Home directamente.
2. **Given** una persona con familia, **When** abre Home, **Then** ve el estado de la familia y la
   sección financiera como "en camino", nunca con datos simulados.
3. **Given** una persona con familia, **When** intenta abrir una pantalla del ciclo de familia,
   **Then** se le redirige a Home.
4. **Given** una familia con integrantes de varios roles, **When** se abre la lista de
   **Integrantes**, **Then** aparecen en el orden padre, madre, hijo/hija, abuelo/abuela, tío/tía,
   sobrino/sobrina, otro y al final quienes no tienen rol, con desempate alfabético dentro del mismo
   rol.
5. **Given** un integrante con un nombre largo en móvil, **When** se muestra su fila, **Then** el
   nombre se trunca con elipsis, el rol se recorta antes y la X y las flechas permanecen en la misma
   fila, sin desbordar a una segunda.
6. **Given** una persona con familia y la tarjeta **Puesta en marcha** con al menos un paso
   incompleto, **When** abre Home, **Then** ve la tarjeta; **When** completa los tres pasos, **Then**
   la tarjeta se muestra una sola vez y desaparece con una animación a los 30 s; **When** un paso
   vuelve a quedar incompleto, **Then** la tarjeta reaparece.

---

### User Story 5 - Crear la familia en pasos guiados (Priority: P2)

Una persona con sesión y sin familia elige crear. En lugar de un único formulario, avanza en tres
pasos: pone el nombre, elige la moneda (y entiende que no se puede cambiar) y confirma su rol con un
resumen antes de crear. Puede volver atrás sin perder lo escrito o salir descartando el borrador.

**Why this priority**: es una refinación del alta de familia (no un camino nuevo); guía las dos
consecuencias que más se malentienden —moneda única e irreversible, y rol padre/madre = administrador—
y reduce errores, pero el formulario único ya cumple el objetivo.

**Independent Test**: completar el wizard con nombre vacío (bloquea en el paso 1), moneda inválida
(bloquea en el paso 2) y confirmar el rol; el resultado crea la familia y llega a Home.

**Acceptance Scenarios**:

1. **Given** una persona sin familia en el alta, **When** abre crear familia, **Then** ve el paso 1
   (nombre) con la única acción primaria "Continuar", y el progreso "Paso 1 de 3".
2. **Given** el paso 1, **When** el nombre está vacío o supera 120, **Then** "Continuar" está
   deshabilitado y, si se fuerza, aparece error local.
3. **Given** el paso 2, **When** entra, **Then** ve la consecuencia "no se puede cambiar" antes del
   control y, si la detección automática falla, puede elegir la moneda manualmente.
4. **Given** el paso 3, **When** confirma, **Then** ve el resumen (nombre y moneda), elige padre/madre
   y la acción final **Crear familia** crea la familia una sola vez y lleva a Home.
5. **Given** cualquier paso > 1, **When** pulsa "Atrás", **Then** vuelve al paso anterior con los
   valores intactos.
6. **Given** un borrador con datos, **When** pulsa "Salir", **Then** se pide confirmación y, al
   aceptar, el borrador se descarta.
7. **Given** una recarga a mitad del wizard, **When** vuelve, **Then** retoma el paso y los valores
   guardados.

---

### Edge Cases

- Código inexistente, ya usado o caducado: mensaje específico y salida (corregir o volver).
- Código ya aceptado: para quien lo emitió deja de mostrarse como activo en cuanto vuelve a la
  pantalla; se le ofrece generar uno nuevo.
- Código válido pero la familia ya tiene 5 integrantes activos: se impide la unión y se explica.
- Código válido de padre/madre con 2 administradores activos: se impide la unión y se explica.
- Familia heredada con más de 2 administradores o más de 5 integrantes: no se expulsa ni degrada a nadie automáticamente; se bloquean nuevas uniones, invitaciones y promociones hasta volver a los límites.
- Persona que ya pertenece a una familia intenta unirse con un código: se impide con mensaje claro.
- Doble envío (doble toque/doble clic) al crear o unirse: la acción se ejecuta una sola vez.
- Sin conexión o respuesta lenta: mensaje distinto del error del servidor y opción de reintentar.
- Código resaltado por mayúsculas/minúsculas o con espacios: se normaliza antes de validar.
- Idioma español o inglés: toda la cadena existe en ambos; nunca se muestra una clave cruda.
- Lector de pantalla: la carga, el error y el éxito se anuncian; el error de código se asocia al
  campo correspondiente.
- Familia cuyo único administrador abandona: la familia conserva al menos un administrador.
- Intento de expulsar a un administrador: la acción no está disponible en la fila y el backend
  responde con error de negocio; el administrador solo sale por **Abandonar familia**.
- Persona sin sesión que abre directamente una pantalla del ciclo (enlace o historial): se le lleva
  al login; si traía un código de invitación, se conserva y, tras entrar, va a "Unirme".
- Detección de moneda lenta o fallida en el wizard: no bloquea; permite elegir la moneda manualmente
  y reintentar.
- Recarga a mitad del wizard de creación: reanuda el paso y los valores persistidos; un borrador
  corrupto se ignora y se arranca en el paso 1.
- Familia creada en otra pestaña o sesión durante el wizard: el alta responde 409/400 y se redirige
  a Home.
- Sesión caducada a mitad del wizard: se refresca y, si falla, se va al login conservando el borrador.
- Revocar una invitación ya usada o caducada: la acción no está disponible; si llega igual, se
  rechaza sin efecto y se explica.
- Revocar una invitación sin conexión: la acción se bloquea con explicación y no se ejecuta.
- Se revoca la última invitación pendiente: la tarjeta **Invitaciones** desaparece.
- Integrante sin rol (código heredado): se ordena al final de la lista y se muestra como "Miembro".
- Nombre largo en móvil: se trunca con elipsis y la fila sigue en una sola línea, con las acciones
  visibles.
- Socket caído o bloqueado: no hay errores visibles ni pérdida de la pantalla; se reintenta con
  backoff y el refresco de respaldo de 30 s mantiene la vista al día.
- Token caducado con el socket abierto: el servidor cierra con `4401`; el cliente intenta refrescar
  la sesión una vez y reconecta; si falla, conserva el respaldo REST y el manejo de sesión actual.
- Pestaña oculta o app en segundo plano: se cierra el socket y se detienen los refrescos; al volver
  se refresca una vez y se reconecta.
- Varias invalidaciones seguidas: se agrupan (~200 ms) en una sola revalidación por recurso, sin
  peticiones concurrentes duplicadas.
- Tarjeta **Puesta en marcha** sin conexión: no se puede persistir la marca de "ya mostrada"; la
  tarjeta se comporta como no vista y la marca se reintenta al recuperar la conexión.
- Home abierto con la tarjeta **Puesta en marcha** ya autoocultada y la familia reducida a 1
  integrante activo: al volver a Home, recuperar foco/visibilidad o recibir `family.changed`, se
  revalida la familia, se reinicia el ocultado local y la tarjeta vuelve a mostrarse sin recargar.
- Título "Código de invitación" largo en pantallas estrechas: se trunca con elipsis; la insignia de
  estado y la X permanecen en la misma línea, centradas verticalmente.

## Requirements *(mandatory)*

### Functional Requirements

**Entrada**

- **FR-001**: La primera pantalla con sesión ausente MUST explicar qué es Kitho hoy y MUST presentar
  las finanzas y los presupuestos como "en camino", nunca como función disponible.
- **FR-002**: La entrada MUST ofrecer una sola acción primaria de acceso y MUST declarar qué ocurre
  con los datos de la persona.
- **FR-003**: Una persona con sesión y sin familia MUST pasar por el ciclo de familia y MUST NOT
  llegar a Home.
- **FR-004**: Una persona con sesión y con familia MUST llegar a Home y MUST NOT volver a ver el
  ciclo de familia al entrar.
- **FR-005**: El perfil mínimo MUST pedirse solo cuando falte y MUST limitarse al nombre visible; la
  foto MUST NOT ser obligatoria para continuar.

**Crear familia**

- **FR-006**: Crear una familia MUST requerir un nombre de entre 1 y 120 caracteres y una moneda de
  tres letras válida.
- **FR-007**: La moneda MUST explicarse antes de crear y MUST informar que no se puede cambiar
  después.
- **FR-008**: Quien crea la familia MUST elegir su rol entre padre y madre y MUST quedar como
  administrador.

**Unirse**

- **FR-009**: Unirse MUST requerir únicamente el código; la pantalla MUST NOT pedir rol familiar ni
  parentesco.
- **FR-010**: Un código MUST ser de un solo uso, MUST caducar a los 7 días y MUST NOT permitir
  superar los 5 integrantes activos del plan gratuito ni los 2 administradores activos. Si la
  familia supera alguno de esos límites por datos heredados, MUST bloquear nuevas uniones e
  invitaciones sin expulsar ni degradar a nadie automáticamente.
- **FR-011**: Quien invita MUST declarar el rol de la persona invitada en dos niveles: primero
  padre, madre, hijo, hija u otro; si elige **Otro**, después abuelo, abuela, tío, tía, sobrino,
  sobrina u otro.
- **FR-012**: Al unirse, la persona MUST recibir el rol declarado en el código, sin posibilidad de
  elegir otro; el rol familiar MUST quedar fijo después de unirse y no MUST cambiar al promover ni
  revocar administración.
- **FR-013**: Los roles padre y madre MUST otorgar administración automáticamente y MUST conservarla
  mientras permanezcan activos en la familia; hijo, hija, tío, tía, abuelo, abuela, sobrino, sobrina
  y otro MUST entrar como miembros sin administración.
- **FR-014**: Un código emitido sin rol declarado MUST incorporar a la persona como miembro, sin rol
  familiar, y la lista MUST mostrarla como "Miembro" (nunca "Sin nombre").
- **FR-015**: Solo quien administra MUST poder generar códigos. Quien no administra MUST NOT ver el
  botón **Invitar**, ni la tarjeta de invitaciones, ni códigos pendientes. Con 2 administradores
  activos no se MUST poder invitar con rol padre/madre ni promover a otro integrante; con 5
  integrantes activos no se MUST poder invitar.

**Estados, idioma y accesibilidad**

- **FR-016**: Cada pantalla del ciclo MUST cubrir carga inicial, carga de acción (en el control),
  vacío con acción, error con reintento, error local, sin permiso explicado, éxito local y
  offline/timeout.
- **FR-017**: Todo el texto visible MUST existir en español e inglés, sin claves sin traducir ni
  jerga del modelo de datos.
- **FR-018**: La carga, el error y el éxito MUST anunciarse a tecnologías de asistencia; en web MUST
  existir recorrido por teclado y foco visible; en móvil, objetivos táctiles de al menos 44.
- **FR-019**: Ninguna pantalla MUST introducir colores, tipografías, espaciados o radios fuera de
  los tokens del sistema visual.

**Jerarquía, feedback y sistema visual**

- **FR-020**: La pantalla de inicio MUST renderizar contenido propio (estado de la familia y qué
  hacer ahora) y MUST NOT ser un redirect vacío.
- **FR-021**: Cada pantalla MUST tener una sola acción primaria; las secundarias MUST distinguirse
  visualmente y las destructivas MUST ir separadas con confirmación que nombre el objeto afectado.
- **FR-022**: El contraste MUST ser 4.5:1 en texto y 3:1 en componentes y foco, usando únicamente
  pares `on*`/`*Container` de los tokens.
- **FR-023**: El estado seleccionado MUST exponerse a tecnologías de asistencia, no solo por color.
- **FR-024**: La interfaz MUST soportar zoom 200% y texto grande sin recorte ni solapamiento, y
  MUST respetar la preferencia de movimiento reducido.
- **FR-025**: Las fechas y los números visibles (por ejemplo, la caducidad de un código) MUST
  formatearse con el idioma activo, nunca concatenados a mano.
- **FR-026**: El feedback de éxito MUST ser local e inmediato, junto al control que lo produjo;
  MUST NOT usarse un aviso global lejano, ni introducir skeletons o toasts como patrón nuevo.
- **FR-027**: La pantalla Familia MUST mostrar un botón **Invitar** arriba a la derecha del card
  **Integrantes** (solo administradores), que abre la invitación en un diálogo modal **centrado
  horizontal y verticalmente** en la ventana; con 5 integrantes activos el botón MUST quedar
  deshabilitado. Los códigos pendientes MUST listarse en una tarjeta **Invitaciones** debajo de
  Integrantes, visible solo si existen, mostrando el rol y la caducidad de cada uno con acciones de
  copiar, compartir y cancelar.
- **FR-028**: Las pantallas MUST verificarse en 375, 768, 1024 y 1440 de ancho en web y en iOS y
  Android en móvil, sin cards dentro de cards ni más de dos líneas por fila en listas. En web (de
  320 a 1440 px) y en móvil, la fila de cada integrante MUST permanecer en **una sola fila**:
  identidad a la izquierda y acciones (lápiz, flecha y X) a la derecha, sin desbordar a una segunda
  fila.
- **FR-029**: La pantalla de elegir familia MUST adaptar su acción primaria al origen de la
  persona: con un código de invitación pendiente, "unirme con un código" es la primaria y el código
  ya está disponible; sin código pendiente, "crear familia" es la primaria y "me invitaron" aparece
  como secundaria explícita. En ambos casos MUST haber una sola acción primaria.
- **FR-030**: Una persona que llega con un código de invitación pendiente MUST NOT tener que pasar
  por la pantalla de elegir familia para unirse; el código MUST conservarse a través del login de
  modo que, tras autenticarse, la persona llegue directamente a **Unirme**.
- **FR-031**: El segundo selector de vínculo MUST mostrarse y ser obligatorio únicamente cuando la
  primera opción elegida sea **Otro**; con cualquier otra opción MUST ocultarse y no enviarse al
  backend. La opción **Otro** del segundo nivel MUST NOT pedir texto y MUST enviarse como `otro`.
- **FR-032**: La acción de crear familia MUST rotularse **Crear familia** en toda la interfaz, nunca
  "crear grupo".
- **FR-033**: La invitación en Home MUST rotularse **Agregar integrantes a tu familia**, nunca
  "Invita a tu familia".

**Orden de entrada (login → familia)**

- **FR-034**: Sin sesión, la app MUST mostrar el login como primera pantalla y MUST NOT mostrar
  ninguna pantalla del ciclo de familia (elegir, crear, unirse); el ciclo MUST exigir sesión en web
  y móvil.
- **FR-035**: La secuencia de entrada MUST respetar el orden login → perfil mínimo (solo si falta) →
  ciclo de familia → Home; el perfil MUST resolverse antes de elegir, crear o unirse.

**Crear familia (wizard)**

- **FR-036**: La creación de familia MUST presentarse como un wizard de **tres pasos**
  (Nombre → Moneda → Rol + resumen), en **una sola ruta**, y MUST mostrar una **única acción
  primaria por paso**.
- **FR-037**: El paso del nombre MUST validar entre 1 y 120 caracteres y MUST bloquear "Continuar"
  mientras el valor sea inválido.
- **FR-038**: El paso de la moneda MUST explicar, **antes** del control, que no se puede cambiar
  después, y MUST ofrecer detección automática con estado de carga y selección manual si falla.
- **FR-039**: El último paso MUST confirmar el rol entre padre y madre y MUST mostrar un **resumen**
  (nombre y moneda) antes de la acción final.
- **FR-040**: El wizard MUST permitir volver al paso anterior sin perder lo introducido y salir
  descartando el borrador, con confirmación cuando haya datos.
- **FR-041**: La creación MUST seguir enviando `POST /families` **una sola vez**, al confirmar el
  último paso; el contrato backend MUST NOT cambiar.
- **FR-042**: El progreso MUST anunciarse a tecnologías de asistencia ("Paso {n} de 3"), el paso
  actual MUST exponerse (`aria-current`/estado), y el foco MUST moverse al encabezado del paso.
- **FR-043**: El borrador MUST persistirse en el cliente y MUST limpiarse al crear o al descartar;
  MUST NOT contener secretos ni datos de servidor.
- **FR-044**: Los errores de acción MUST mostrarse junto al paso que los origina; un error de
  validación de moneda MUST devolver al paso de la moneda conservando el resto.
- **FR-045**: La pantalla Familia MUST obtener los códigos pendientes de
  `GET /api/v1/families/me/invitations` (solo administradores, no usados y no caducados, del más
  reciente al más antiguo) y MUST dejar de mostrar un código en cuanto deja de estar pendiente, sin
  permitir copiarlo ni compartirlo.
- **FR-046**: La sección de la familia MUST llamarse **Familia** en la navegación (es y en, incluida
  la etiqueta accesible) y el acceso desde Home MUST rotularse "Ver familia" / "View family"; el
  encabezado interno de la pantalla MUST seguir siendo "Integrantes", sin usar jerga de modelo.
- **FR-047**: El avatar de la barra superior (web) MUST abrir un menú con **Perfil** y **Cerrar
  sesión**; en móvil, la pantalla de Perfil MUST ofrecer **Cerrar sesión**. Cerrar sesión MUST pedir
  confirmación (reutilizando el diálogo de Ajustes), limpiar la sesión y navegar a `/auth/login`.
- **FR-048**: La pantalla de Ajustes MUST dejar de ofrecer **Cerrar sesión** y MUST ofrecer **Eliminar
  cuenta** como única acción destructiva de la sección, separada del resto y con confirmación que
  nombre la cuenta.
- **FR-049**: **Eliminar cuenta** MUST desactivar la cuenta sin borrar su fila (soft delete): MUST
  bloquear el acceso en login, sesión y refresh, y MUST conservar los datos mínimos para no romper
  las referencias. Si la persona fuera el único integrante activo, la familia MUST marcarse como
  eliminada; si hubiera más integrantes, la membresía MUST quedar inactiva. Si al salir o eliminar
  una cuenta no queda ningún administrador activo, MUST promoverse automáticamente al integrante
  activo más antiguo; si al menos queda un administrador, MUST NOT cambiarse ningún permiso. La
  operación MUST ser idempotente: una segunda solicitud sin sesión válida responde `401`.
- **FR-050**: En la lista de **Integrantes**, las acciones sobre otras personas MUST ser controles
  solo-icono con nombre accesible: **Promover** con una flecha ascendente, **Revocar administración**
  con una flecha descendente y **Expulsar** con una cruz, conservando la confirmación destructiva que
  nombra a la persona. **Expulsar** MUST ofrecerse solo para integrantes con permiso `member`; la
  fila de un administrador MUST NOT mostrar esa acción. El backend MUST rechazar la baja de un
  administrador; para salir, el administrador MUST usar **Abandonar familia**. La fila de la propia
  persona MUST ofrecer un lápiz que abre **Editar perfil**.
- **FR-051**: La pantalla de Ajustes MUST NOT duplicar las acciones de Perfil (editar datos o
  avatar); esas acciones MUST ofrecerse solo en Perfil y en el acceso de edición de la fila propia
  de Integrantes.
- **FR-052**: Cada invitación pendiente MUST ofrecer una acción de **cancelación** que revoca el
  código en el servidor; tras confirmar, el código MUST dejar de poder usarse y MUST desaparecer del
  listado. La confirmación MUST nombrar el rol de la invitación. En web y móvil la acción MUST ser un
  icono X con nombre accesible en la parte superior derecha de la tarjeta; Copiar y Compartir siguen
  en el bloque de acciones. Revocar MUST validarse en el backend, MUST requerir permiso de
  administrador y MUST NOT aplicarse a una invitación ya usada o caducada (se rechaza sin efecto y se
  explica).
- **FR-053**: La lista de **Integrantes** MUST ordenarse por rol con este orden fijo: padre, madre,
  hijo/hija, abuelo/abuela, tío/tía, sobrino/sobrina, otro y, al final, quienes no tienen rol.
  Dentro del mismo rol MUST ordenarse alfabéticamente por nombre visible. El orden MUST ser el mismo
  en web y móvil.
- **FR-054**: En web y móvil, el nombre y el rol de cada integrante MUST truncarse con elipsis
  cuando no quepan, recortando primero el rol; el truncado MUST NOT empujar la X, el lápiz ni las
  flechas a otra fila.
- **FR-055**: Cancelar una invitación MUST estar disponible en web y móvil y MUST cubrir la matriz
  de estados: sin conexión se bloquea con explicación y el éxito se anuncia junto a la tarjeta
  **Invitaciones**. En móvil, la X MUST estar en la cabecera y Copiar y Compartir MUST mostrarse
  apilados a ancho completo y con su contenido centrado.
- **FR-056**: Una familia del plan gratuito MUST admitir como máximo 5 integrantes activos. Las
  familias existentes por encima de ese límite MUST conservarse sin bajas automáticas, pero MUST
  bloquear nuevas uniones e invitaciones mientras sigan por encima de 5.
- **FR-057**: Una familia MUST admitir como máximo 2 administradores activos. Cualquier
  administrador MUST poder promover a otro integrante miembro mientras haya un cupo libre; con 2
  administradores la promoción MUST rechazarse y el control MUST deshabilitarse o no mostrarse como
  disponible.
- **FR-058**: Los roles familiares `padre` y `madre` MUST ser administradores automáticamente y
  MUST conservar la administración mientras estén activos en la familia; ocupan una plaza de las 2
  disponibles. El resto de roles MUST entrar como miembros y MAY ser promovidos a administradores;
  el rol familiar MUST NOT cambiar en ninguna de estas operaciones.
- **FR-059**: Solo un administrador activo con rol familiar `padre` o `madre` MUST poder revocar la
  administración de un administrador promovido cuyo rol no sea `padre` ni `madre`. La revocación
  MUST rechazar autodegradaciones y objetivos con rol `padre`/`madre`; la interfaz MUST usar flecha
  descendente con confirmación que nombre a la persona y MUST ocultar la acción a quien no cumpla
  las reglas.
- **FR-060**: Las familias heredadas con más de 2 administradores activos MUST conservarse sin
  degradaciones automáticas; MUST bloquear invitaciones, uniones que impliquen administración y
  promociones mientras sigan por encima de 2 administradores. Las familias heredadas con más de 5
  integrantes activos MUST bloquear invitaciones y uniones mientras sigan por encima de 5.
- **FR-061**: El campo de nombre visible en el perfil MUST mostrar el placeholder exacto `ana` en
  español e inglés.
- **FR-062**: La pantalla Familia MUST actualizar automáticamente integrantes e invitaciones
  pendientes sin recargar manualmente la pantalla. Mientras está visible/activa MUST usar un canal
  WebSocket autenticado como señal de invalidación y revalidar por REST (`GET /families/me` y, para
  administradores, `GET /families/me/invitations`) al recibir `family.changed`,
  `invitations.changed`, `ready` o al recuperar foco/visibilidad/`AppState` activo. Con el socket
  abierto MUST NOT existir polling de 5 s. Si el socket no está abierto MUST reintentar la conexión
  con backoff y MUST conservar un refresco de respaldo REST cada 30 s. La revalidación de fondo
  MUST NOT mostrar el estado de carga inicial ni reemplazar el contenido por errores transitorios.
- **FR-063**: El canal WebSocket (`/api/v1/ws/family`) MUST ser solo una señal de invalidación:
  MUST NOT transportar datos de integrantes, códigos de invitación, roles ni permisos, y REST MUST
  seguir siendo la única fuente de verdad y el lugar donde viven las reglas de negocio. La
  autenticación MUST hacerse por el primer mensaje del cliente
  `{"type":"auth","token":"<access_token>"}` dentro de ≤5 s, sin token en query string ni en URL y
  sin escribirlo en logs. Si existe cabecera `Origin`, MUST validarse contra los orígenes CORS
  permitidos. Los cierres MUST usar `4400` (mensaje inválido), `4401` (token inválido, caducado o
  usuario inactivo, también al caducar el token de una conexión abierta), `4403` (sin membresía
  activa o membresía retirada) y `4408` (timeout de autenticación).
- **FR-064**: Tras cada mutación confirmada (`commit()`), el backend MUST publicar las
  invalidaciones correspondientes de forma best-effort: `invitations.changed` al crear o revocar
  una invitación; `family.changed` al aceptar una invitación (junto con `invitations.changed`),
  promover o revocar administración, expulsar, salir, eliminar la familia, actualizar el perfil y
  eliminar la cuenta. Las mutaciones fallidas o revertidas y la caducidad de invitaciones MUST NOT
  emitir eventos. Un fallo al publicar MUST NOT romper ni revertir la mutación. Al expulsar, salir,
  eliminar la familia o eliminar la cuenta, las conexiones afectadas MUST recibir primero el evento
  y después cerrarse con `4403` y motivo de cambio de membresía.
- **FR-065**: Los clientes web y móvil MUST reconectar con backoff exponencial (1, 2, 4, 8, 16 y
  máximo 30 s, con jitter), reiniciar el backoff al recibir `ready`, enviar `ping` cada 25 s y
  considerar caída la conexión sin `pong` en 10 s. MUST cerrar el socket al ocultarse la pestaña o
  pasar la app a segundo plano y, al volver, refrescar una vez y reconectar. MUST agrupar
  invalidaciones (~200 ms), evitar peticiones concurrentes duplicadas e ignorar eventos de sockets
  obsoletos. Ante `4401` MUST intentar refrescar la sesión una vez y reconectar; ante `4403` MUST
  ejecutar la reconciliación de sesión existente sin reconectar en bucle.
- **FR-066**: La tarjeta **Puesta en marcha** de Home MUST mostrarse siempre que al menos uno de los
  tres pasos (perfil, familia, invitar) esté incompleto, y en ese estado MUST NOT aplicar el contador
  de 30 s. Con los tres pasos completos MUST mostrarse una única vez y MUST ocultarse con una
  animación de salida 30 s después, respetando la preferencia de movimiento reducido (FR-024).
- **FR-067**: El backend MUST persistir por persona y familia que la tarjeta **Puesta en marcha** ya
  se mostró; la marca MUST fijarse al renderizar la tarjeta por primera vez con los tres pasos
  completos. Tras marcarse, la tarjeta MUST NOT volver a aparecer con los tres pasos completos.
- **FR-068**: Si un paso vuelve a quedar incompleto, la marca de "ya mostrada" MUST rearmarse; con un
  paso incompleto la tarjeta se muestra siempre y, al recompletar los tres, MUST mostrarse una vez más
  durante 30 s y volver a marcarse. Al rearmarse, Home MUST reiniciar su estado local de ocultado y
  volver a mostrar la tarjeta sin recargar al revalidar la familia (volver a Home, recuperar
  foco/visibilidad o recibir `family.changed`).
- **FR-069**: El estado "ya mostrada" MUST guardarse por persona **y** familia; al cambiar de familia
  MUST reiniciarse, de modo que en una familia nueva la tarjeta vuelve a mostrarse una vez.
- **FR-070**: En cada bloque de código de la tarjeta **Invitaciones**, y en el código recién generado
  dentro del diálogo de invitar, el título **Código de invitación**, la insignia de estado y la X de
  cancelar MUST quedar centrados verticalmente sobre la misma línea horizontal, sin desalineación, en
  web y móvil y en los anchos de FR-028; si el espacio no alcanza, el título MUST truncarse con
  elipsis antes que empujar la insignia o la X fuera de la línea.
- **FR-071**: En la tarjeta **Puesta en marcha**, el tercer paso (invitar) MUST usar **Agregar
  integrantes a tu familia** / **Add members to your family** mientras esté pendiente y **Integrantes
  agregados** / **Members added** cuando esté completo, sin contar integrantes en el texto.

### Key Entities

- **Persona**: quien usa Kitho. Se identifica con su cuenta de Google y tiene un nombre visible.
  Pertenece como máximo a una familia activa.
- **Familia**: núcleo familiar con nombre, una única moneda para todos sus registros, hasta 5
  integrantes activos (plan gratuito) y hasta 2 administradores activos.
- **Membresía**: vínculo entre una persona y una familia. Tiene un rol familiar fijo (padre, madre,
  hijo, hija, tío, tía, abuelo, abuela, sobrino, sobrina u otro) y un permiso de administración
  (`admin` o `member`). Padre y madre son siempre administradores; los demás entran como miembros y
  pueden ser promovidos mientras haya una plaza libre. Solo un padre o madre puede revocar la
  administración de un administrador promovido no padre/madre. Registra además, por persona y familia,
  la marca `puesta_en_marcha_vista` (que la tarjeta **Puesta en marcha** ya se mostró con los tres
  pasos completos).
- **Invitación**: código de un solo uso emitido por una persona administradora. Declara el rol de
  quien lo usará y caduca a los 7 días. El vínculo familiar se expresa con ese mismo rol; la columna
  histórica `parentesco` se conserva pero ya no forma parte del contrato. Puede ser **revocada** por
  un administrador antes de usarse; una invitación revocada no puede usarse y deja de listarse.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 90% de las personas nuevas completan la entrada (acceso → perfil si falta → familia)
  sin abandonar.
- **SC-002**: 80% de las personas nuevas llegan a Home en menos de 2 minutos desde el primer acceso.
- **SC-003**: 100% de las uniones registran el rol declarado en el código; ninguna unión pide rol a
  quien se une.
- **SC-004**: 100% de los códigos con rol padre o madre producen una membresía de administrador, y
  los códigos con rol hijo o hija, una membresía de miembro; ninguna promoción ni revocación cambia
  el rol familiar.
- **SC-020**: Ninguna familia supera 5 integrantes activos ni 2 administradores activos tras una
  unión o promoción; las familias heredadas por encima de los límites no pierden integrantes ni
  permisos automáticamente y no admiten nuevas uniones, invitaciones ni promociones hasta volver a
  los límites.
- **SC-021**: 100% de las revocaciones de administración son ejecutadas por un administrador con rol
  padre o madre sobre un administrador promovido no padre/madre; 0 revocaciones sobre padre/madre o
  sobre uno mismo.
- **SC-022**: Con el canal en tiempo real conectado, 100% de las mutaciones confirmadas relevantes se
  reflejan en la pantalla Familia abierta en ≤2 s sin recargar y 0 intervalos de polling de 5 s
  permanecen activos; sin socket disponible, el respaldo REST refleja el cambio en ≤30 s o al
  recuperar foco/visibilidad.
- **SC-023**: 0 tokens de acceso aparecen en URLs o logs; 100% de las conexiones sin token válido,
  sin membresía activa o con token caducado se cierran con el código definido; ninguna conexión
  recibe eventos de una familia ajena; expulsiones, salidas y eliminaciones cierran las conexiones
  afectadas después de notificarles.
- **SC-024**: 0 administradores activos son dados de baja por otro administrador; 100% de las bajas
  de un administrador ocurren por **Abandonar familia** o por eliminación de su propia cuenta.
- **SC-025**: 100% de las invitaciones pendientes muestran la cancelación como X accesible en la
  cabecera en web y móvil; 0 invitaciones usadas o caducadas ofrecen la acción.
- **SC-026**: 100% de las personas con algún paso incompleto ven la tarjeta **Puesta en marcha**; 100%
  de quienes completan los tres pasos la ven una sola vez y desaparece a los 30 s; 0 reapariciones tras
  marcarse, salvo que un paso vuelva a quedar incompleto.
- **SC-027**: 100% de los bloques de código muestran el título, la insignia de estado y la X centrados
  verticalmente en una sola línea, sin desalineación, en web (375/768/1024/1440) y móvil (iOS/Android).
- **SC-005**: 0 textos visibles que presenten finanzas o presupuestos como funciones disponibles.
- **SC-006**: 0 violaciones de accesibilidad detectadas por las verificaciones automatizadas en las
  pantallas del ciclo.
- **SC-007**: 100% de las claves nuevas con traducción en español e inglés.
- **SC-008**: 85% de quienes crean o se unen generan o comparten una invitación en su primera
  sesión.
- **SC-009**: 0 pantallas de entrada sin contenido propio (ninguna es un redirect vacío) y 1 sola
  acción primaria por pantalla.
- **SC-010**: 0 violaciones de contraste o de estado seleccionado en las verificaciones
  automatizadas, y las pantallas se muestran sin recorte en 375, 768, 1024 y 1440 px.
- **SC-011**: 100% de las personas con código pendiente llega a "unirme" sin pasar por la elección,
  y 0 de ellas ve "crear" como acción primaria; sin código pendiente, "crear" es la primaria.
- **SC-012**: 100% de las pantallas del ciclo de familia redirigen al login cuando no hay sesión
  (0 accesos sin sesión) y el 100% de los primeros accesos sigue el orden login → perfil (si falta) →
  ciclo de familia → Home.
- **SC-013**: 100% de las creaciones pasan por los tres pasos y envían
  `{nombre, moneda_local, rol_familiar}` una sola vez.
- **SC-014**: 0 avances de paso con el campo del paso inválido; 100% de los errores de moneda
  devuelven al paso 2 con mensaje local.
- **SC-015**: El borrador sobrevive a una recarga y se limpia al crear o descartar; 0 secretos
  persistidos.
- **SC-016**: 0 violaciones de accesibilidad (foco al paso, live region de progreso,
  `aria-current`) en las verificaciones automatizadas.
- **SC-017**: 0 códigos ya usados o caducados mostrados como pendientes y 0 códigos visibles para
  quien no administra (verificado por prueba automatizada al volver a Familia).
- **SC-018**: El menú del avatar ofrece Perfil y Cerrar sesión en web, y la pantalla de Perfil ofrece
  Cerrar sesión en móvil; 100% de los cierres piden confirmación y terminan en `/auth/login` con la
  sesión limpia.
- **SC-019**: 0 pantallas de Ajustes que ofrezcan cerrar sesión; 100% de las eliminaciones de cuenta
  desactivan el acceso (login, sesión y refresh) y dejan la familia o la membresía en el estado
  correcto (verificado por prueba automatizada).

## Assumptions

- **Alcance**: esta etapa cubre el ciclo de vida de la familia. Finanzas, presupuestos y
  transacciones pertenecen a la spec 004 y solo se anuncian como "en camino".
- **Decisiones heredadas** (`specs/003-ux-audit/decision-day-one.md`): D0 ciclo de familia primero;
  D1 promesa de organización; D2 rol declarado al invitar, padre/madre administradores; D3 moneda
  única explicada antes de crear; D4 solo administradores invitan; D5 medición con Umami.
- **Rol familiar fijo**: no se cambia el rol familiar de una persona después de unirse. Lo que se
  gestiona es el permiso de administración (promover/revocar).
- **Catálogo de roles**: padre, madre, hijo, hija, tío, tía, abuelo, abuela, sobrino, sobrina y otro.
  Padre y madre son administradores automáticamente y permanentes mientras estén activos; el resto
  entra como miembro y puede ser promovido. El wizard de creación solo ofrece padre y madre.
- **Vínculo familiar**: se elige en un segundo nivel del selector y se guarda como rol familiar; la
  opción **Otro** del segundo nivel no pide texto. El campo histórico `parentesco` deja de enviarse.
- **Padres y madres son pares**: ambos administran con los mismos permisos y pueden revocar la
  administración de administradores promovidos no padre/madre.
- **Límites del plan gratuito**: máximo 5 integrantes activos y 2 administradores activos por
  familia. Los planes de pago y la facturación quedan fuera de alcance.
- **Grandfathering**: las familias existentes por encima de los límites se conservan sin cambios
  automáticos; se bloquean nuevas uniones, invitaciones y promociones que vulneren los límites.
- **Reasignación de administrador**: si una salida, eliminación de cuenta o expulsión deja la familia
  sin administradores, se promueve al integrante activo más antiguo; si queda al menos uno, no se
  modifica nada.
- **Una familia por persona**: no existe pertenencia simultánea a varias familias activas.
- **Acceso**: se reutiliza el inicio de sesión con Google ya existente.
- **Códigos**: un solo uso, 7 días de validez, máximo 5 integrantes activos y 2 administradores
  activos por familia (plan gratuito).
- **Perfil**: el placeholder del nombre visible es exactamente `ana` en ambos idiomas.
- **Línea base**: hasta que la medición esté activa, los objetivos se contrastan con la ronda 1 de
  pruebas con 5 personas (`usability-test.md`).
- **Idiomas**: español por defecto, inglés completo; no se admiten claves sin traducir.
- **Wizard**: es de cliente; no añade entidades ni columnas, y no cambia el contrato backend.
- **Estado**: se adopta `zustand` con `persist` como borrador del wizard; es el piloto de la decisión
  de estado global prevista para la spec 004. Web con `localStorage`; móvil con el adaptador de
  `lib/storage.ts`.
- **Navegación**: ruta única; el botón "atrás" del navegador abandona el alta (documentado).
- **Tarjeta "Puesta en marcha"**: su marca de "ya mostrada" vive en la membresía (persona + familia) y
  no introduce entidades ni catálogos nuevos; el contador de 30 s es de interfaz.

## UX Gate *(mandatory for any feature touching UI)*

Checklist completa de la skill `kitho-ux`: [ux-checklist.md](./ux-checklist.md).

- **Objetivo del usuario**: entrar a Kitho y quedar dentro de su familia con el rol correcto, en
  menos de dos minutos.
- **Se cumple en <10 s**: sí en cada pantalla (promesa → acción; crear/unirse → consecuencia).
- **Acción primaria**: una por pantalla, contextual en la elección de familia (FR-029): acceder con
  Google; **con código pendiente → unirme**; **sin código → crear familia**; generar invitación. En
  el wizard, "Continuar" (pasos 1–2) y "Crear familia" (paso 3).
- **Wizard**: tres pasos con progreso anunciado, foco al encabezado del paso, "Atrás" sin pérdida y
  "Salir" con confirmación (FR-036...FR-044).
- **Acciones secundarias**: unirme con código (frente a crear), volver a la selección, reintentar;
  visualmente distintas de la primaria.
- **Acciones destructivas**: **Eliminar cuenta** (Ajustes) va separada del resto y con confirmación
  que nombre la cuenta; desactiva el acceso sin borrar los datos mínimos (FR-048, FR-049). Abandonar
  o eliminar la familia sigue viviendo en la sección Familia.
- **Estados cubiertos**: carga inicial, carga de acción, vacío, error con reintento, error local,
  sin permiso explicado, éxito local, offline/timeout (FR-016).
- **Accesibilidad**: foco visible, teclado, live regions, estado seleccionado, contraste 4.5:1/3:1,
  touch ≥44, zoom 200%, movimiento reducido (FR-018, FR-022, FR-023, FR-024).
- **Tokens**: cero valores fuera de `design-tokens/tokens.json` (FR-019).
- **Responsive**: 375 / 768 / 1024 / 1440 (web) e iOS/Android (móvil) (FR-028).
- **Home y familia**: la tarjeta **Puesta en marcha** se muestra mientras falte un paso y se auto-oculta
  a los 30 s una sola vez con los tres completos (FR-066...FR-069); en **Invitaciones**, el título, la
  insignia de estado y la X quedan alineados en una sola línea (FR-070, SC-026/SC-027).
- **Métricas**: eventos `app_open`, `login_start`, `login_success`, `profile_submit`,
  `family_choice`, `family_created`, `family_joined`, `home_view`, `invite_generated`,
  `invite_shared` (`metrics.md`), sin PII.
- **Veredicto**: aprobado con observaciones — falta añadir el enlace visible a privacidad/términos
  (UX-02.2). La jerarquía contextual de la elección de familia está decidida (FR-029/FR-030) y se
  verifica en la ronda 1.

- **Tiempo real en memoria**: el canal WebSocket de invalidación vive en memoria del único proceso
  Uvicorn actual y no cambia el modelo de datos ni añade dependencias, migraciones o copy. Para
  escalar a varios workers o instancias se requiere Redis pub/sub (ver `research.md` R19).
