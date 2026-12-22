# Feature Specification: Registro de ingresos y gastos por categorías

**Feature Branch**: `004-registro-gastos-ingresos`

**Created**: 2026-11-30

**Status**: Draft

**Input**: User description: "Sección de registro de gastos e ingresos por categorías para Kitho (spec 004): alta rápida con calculadora, catálogo de categorías con productos, historial del mes, edición con ventana de gracia y cierre mensual, offline y avisos."

## Clarifications

### Session 2026-11-30

Decisiones de producto tomadas antes de escribir la spec. Cada una resuelve una ambigüedad que de otro modo
provocaría retrabajo.

- **Alcance**: esta spec cubre registro de movimientos y catálogo de categorías/productos. **No** cubre
  presupuesto, alerta de exceso ni flujo de reajuste (se difieren a la spec de presupuesto).
- **Plataformas**: web y móvil en paridad.
- **Tipos**: gastos e ingresos con catálogos **separados**; los ingresos **no** tienen segundo nivel.
- **Categorías**: semilla por defecto; el administrador crea, edita nombre, icono y color en un modal y
  elimina lógicamente (conservando los movimientos visibles en el historial y los totales). Son de la
  familia (compartidas). Dos niveles: **categoría > producto**.
- **Producto**: catálogo vivo, pertenece a una sola categoría, lo crean los integrantes al escribir con
  sugerencia anti-duplicados; es filtrable y reutilizable. No se archiva en esta spec.
- **Campos del movimiento**: monto, tipo, categoría, fecha, descripción/nota y autor (automático). El producto
  es opcional y solo aplica a gastos.
- **Fecha**: cualquier fecha pasada; el futuro queda bloqueado en el calendario.
- **Monto**: siempre ≥ 0; el tipo define el signo; dos decimales.
- **Edición/borrado**: mes corriente **más los 7 primeros días del mes siguiente** (ventana de gracia).
  Papelera con opción de deshacer. El admin corrige cualquier movimiento; el miembro solo los propios.
  Aprobado mediante **enmienda constitucional v1.2.0** el 2026-11-30 (ver Nota de gobierno).
- **Cierre de mes**: lo realiza **solo un administrador** y afecta a **toda la familia**; silencia banner y
  push y bloquea el mes de inmediato. Los avisos de cierre llegan **solo a administradores**.
- **Historial**: se muestra el mes completo agrupado por día con subtotales, filtro por categoría y búsqueda
  por texto (nota/producto).
- **Visibilidad por rol**: el miembro ve sus movimientos + totales agregados y su **desglose propio**; el
  admin ve el detalle de toda la familia.
- **Offline**: cola **solo de altas nuevas** (sin editar ni borrar) en web y móvil; sincronización automática
  al detectar red; los movimientos cuya categoría fue eliminada lógicamente se reasignan desde una
  notificación.
- **Recurrentes/plantillas**: fuera de esta spec.
- **Exportación**: ninguna.
- **Aviso de duplicado**: no bloqueante (mismo día, monto y categoría).
- **Métricas**: se instrumentan en esta spec.
- **Semilla de categorías**: se aplica también a las familias ya existentes.

### Session 2026-12-17

Decisiones sobre el registro de movimientos en móvil y web (botón `+`, sonidos y wizard de alta/edición).

- **Botón `+` en móvil**: DEBE mostrarse como botón circular relleno con el color primario, icono en
  color sobre primario, tamaño táctil ≥ 44 y etiqueta accesible **Registrar movimiento**. Conserva su
  posición en el encabezado de Movimientos.
- **Sonido del botón `+`**: reproduce un sonido breve de “agregar” al pulsarlo, solo con la app en
  primer plano y respetando el modo silencio del dispositivo; si el audio falla, la navegación continúa.
- **Wizard de 3 pasos**: tanto el alta como la edición usan el mismo asistente en móvil y web:
  (1) Categorías, (2) Fecha, producto y descripción, (3) Monto.
- **Paso 1 (Categorías)**: las pestañas **Gastos** / **Ingresos** se muestran arriba de la cuadrícula;
  al tocar una categoría se avanza automáticamente al paso 2.
- **Paso 2 (Fecha, producto y descripción)**: el orden es Fecha → Producto → Descripción. Avanza al
  paso 3 con el botón **Continuar** y permite volver atrás. Descripción es un área de texto multilínea
  plegada por defecto, incluso al editar un movimiento con descripción existente; la flecha hacia abajo
  la despliega y la flecha hacia arriba la pliega. El texto existente se conserva y se guarda aunque
  permanezca plegado.
- **Paso 3 (Monto)**: el botón del teclado muestra `=` mientras hay una operación pendiente y `✓`
  cuando no la hay; `=` resuelve la operación y `✓` guarda el movimiento. No existe un botón separado
  de guardar.
- **Sonido al guardar con `✓`**: reproduce un sonido breve de confirmación distinto al de `+`, solo
  tras guardar correctamente, con la app en primer plano y respetando el modo silencio. No suena ante
  errores de validación, red o aviso de duplicado, y un fallo de audio no bloquea el guardado.

### Session 2026-12-18

Decisiones sobre el arranque rápido y el catálogo del wizard de movimiento en web y móvil (sin cambios de contrato).

- **Contexto cacheado por usuario**: familia y catálogo se guardan por `user.id` en memoria y
  almacenamiento local (localStorage en web, AsyncStorage en móvil). Abrir el wizard con contexto
  cacheado DEBE renderizar el paso 1 de inmediato sin indicador bloqueante y revalidar contra la API en
  segundo plano. La caché de un usuario nunca se comparte con otro.
- **Sin cascada de red**: al entrar al alta se lanzan en paralelo las peticiones de familia y catálogo;
  las peticiones en vuelo se deduplican entre historial y wizard para no repetir `GET /family` ni
  `GET /categories` al navegar.
- **Categorías completas una sola vez**: el wizard obtiene el catálogo completo (`GET /categories` sin
  `tipo`) y filtra Gastos/Ingresos en cliente; cambiar de pestaña no repite la petición.
- **Precalentamiento**: en web, la lista de Movimientos precarga la ruta `/movements/new` y calienta el
  contexto compartido; en móvil, la pestaña de Movimientos calienta el mismo contexto antes de abrir el
  wizard.
- **Invalidación**: crear, editar o eliminar una categoría limpia la caché de categorías del usuario
  para que la siguiente apertura revalide; la caché de familia se conserva.
- **Fallos**: si la revalidación falla con datos cacheados disponibles, el wizard conserva el catálogo
  cacheado (comportamiento offline de la spec); si no hay caché, mantiene los estados de carga, error
  con reintento y vacío ya especificados. Un error de autenticación (`401`/`403`) no DEBE sustituirse
  por la caché: sigue el flujo de sesión de `useAuthGuard`.
- **Verificación**: la apertura con caché y la petición única de categorías se cubren con pruebas de
  flujo en web y móvil; la medición de tiempos en dispositivo/e2e queda pendiente de un entorno con
  `adb`/Maestro y navegador Playwright operativo (ver `quickstart.md`).
- Q: Al pulsar la X para cancelar el wizard, ¿debe descartar de inmediato lo escrito o pedir confirmación si ya hay datos capturados? → A: Descartar de inmediato (la X cierra el wizard y vuelve al historial en cualquier paso, sin diálogo, igual que el actual Cancelar).
- Q: ¿El cambio de «Volver» a «Atrás» debe aplicarse solo al botón del wizard de movimientos o al texto común de volver en toda la app? → A: Solo en el wizard (clave propia con «Atrás» / «Back»; el resto de la app conserva «Volver»).
- Q: La X superior derecha, ¿sustituye al botón «Cancelar» que hoy aparece en el paso 1 o debe mantenerse también abajo? → A: Sustituir al Cancelar inferior (la X es la única acción de cancelar del wizard en todos los pasos).
- Q: En la pantalla Movimientos, ¿qué debe dejar de mostrarse: solo el acceso al gestor «Categorías» o también el filtro de categorías del historial? → A: Solo el acceso «Categorías» en web y móvil; el filtro por categoría del historial se conserva (actualizado el 2026-12-22: los filtros y la búsqueda se agrupan en una sección plegable, oculta por defecto).
- Q: Al retirar «Otros» del paso 1, ¿qué debe pasar con la categoría «Otros» de gastos e ingresos? → A: Retirarla del catálogo: las familias nuevas no la reciben y en las existentes se elimina lógicamente, conservando el nombre y los totales de los movimientos históricos. Actualizado el 2026-12-21: **Nueva categoría** deja de ser una casilla de la cuadrícula y pasa a ser un botón al final del listado, junto a **Ajustes**.
- Q: ¿Quién debe ver los botones **Nueva categoría** y **Ajustes** en el paso 1? → A: Solo los administradores; los miembros no ven acciones de gestión y, si llegan al gestor por un enlace directo, se les explica que es del administrador.
- Q: Al pulsar «Nueva categoría», ¿qué debe abrirse? → A: Actualizado el 2026-12-21: una pantalla dentro del wizard con la sección de tipo de movimiento y la tarjeta de nombre, icono y color, sin listado de categorías ni acciones de gestión; al crearla se actualiza la cuadrícula y se vuelve al paso 1 sin perder el borrador. El listado se abre con **Ajustes**.
- Q: ¿Cómo debe mostrarse el nombre de cada categoría en el paso 1? → A: Actualizado el 2026-12-21: en una tarjeta de dos líneas centradas, con el icono en la línea 1 y el nombre en la línea 2; si el nombre no cabe se trunca con elipsis y se conserva el nombre completo accesible.

### Session 2026-12-21

Decisiones sobre la disposición en tarjetas de las categorías del paso 1 (sin cambios de contrato).

- Q: En el paso 1, ¿cómo se dispone el icono y el nombre en cada tarjeta de categoría? → A: En dos líneas exactas y centradas: icono en la línea 1 y nombre en la línea 2; la tarjeta no muestra más líneas ni contenido.
- Q: ¿El layout de dos líneas se aplica también a la casilla «Nueva categoría»? → A: Actualizado el 2026-12-21: la casilla «Nueva categoría» se retira de la cuadrícula; el layout de dos líneas aplica solo a las tarjetas de categoría, mientras que **Nueva categoría** y **Ajustes** son botones al final del listado.
- Q: ¿Cómo deben alinearse el icono y el texto dentro de la tarjeta? → A: Centrados horizontalmente, en web y móvil.
- Q: ¿Qué debe ocurrir al pulsar eliminar en una categoría que ya tiene movimientos? → A: Se retira la acción **Archivar**; **Eliminar** hace el borrado lógico de la categoría conservando los movimientos históricos, su nombre y los totales, y la categoría deja de aparecer en el listado del wizard.
- Q: ¿Qué debe mostrar la segunda línea de cada fila de categoría en **Ajustes**? → A: La cantidad de productos; cada categoría ocupa una sola fila con el icono, un bloque de texto de dos líneas (título y cantidad de productos) y los botones compactos de editar y eliminar (actualizado el 2026-12-22).
- Q: ¿Dónde se abren las pantallas de agregar categoría y **Ajustes**? → A: Dentro del wizard, como vistas/diálogos de pantalla completa, sin perder el borrador ni el tipo activo; al cerrar o crear se vuelve al paso 1.

### Session 2026-12-22

Decisiones sobre el ancho de los botones de gestión del paso 1, la gestión de categorías en **Ajustes**,
la sección de filtros de Movimientos y las notificaciones en Perfil (sin cambios de contrato).

- Q: ¿Cómo deben ocupar el ancho del contenedor los botones **Nueva categoría** y **Ajustes** en el paso 1? → A: Apilados y cada uno al 100 % del ancho del contenedor, en web y móvil; uno debajo del otro, con el texto completo visible y área táctil ≥ 44.
- Q: ¿La sección de filtros que se muestra y oculta con el botón incluye también el campo de búsqueda o solo los filtros de categoría, producto e integrante? → A: Todos los filtros y la búsqueda: la sección plegable agrupa categoría, producto, integrante y búsqueda; al ocultarla desaparecen todos los controles de filtrado y la búsqueda.
- Q: ¿Dónde debe quedar exactamente el botón de icono de filtros en la parte superior derecha de Movimientos? → A: En la fila superior de Movimientos, en la sección de acciones a la derecha, como botón de icono pequeño junto a las acciones existentes (en web junto a **Nuevo movimiento** y en móvil junto al `+`).
- Q: Cuando la sección de filtros está oculta pero hay filtros aplicados, ¿el botón de filtros debe indicarlo? → A: Sí: el botón muestra un indicador visual y accesible de filtros activos; los filtros siguen aplicados al historial mientras la sección está oculta.
- Q: ¿En qué plataformas debe aplicarse el cambio de notificaciones al perfil y el contador en el icono de perfil? → A: En móvil y web, en paridad: en ambas las notificaciones viven en el perfil y el icono de Perfil de la navegación muestra el contador; se retiran los accesos duplicados fuera del perfil.
- Q: ¿Qué número debe mostrar el icono de Perfil cuando hay notificaciones? → A: Las no leídas (notificaciones sin leer del servidor más avisos locales pendientes de la cola offline); el número disminuye al marcarlas como leídas y desaparece al llegar a cero.
- Q: Con las notificaciones en Perfil, ¿qué debe pasar con los demás accesos actuales (la fila de Notificaciones en Inicio móvil, la campana web, la ruta `/notifications` y el toque en una notificación push)? → A: Único acceso en Perfil: se retiran la fila de Notificaciones de Inicio y la campana web; `/notifications` y el toque en una notificación push llevan al Perfil con la pestaña Notificaciones abierta.
- Q: Al abrir Perfil sin venir de un enlace de notificaciones, ¿qué pestaña debe quedar seleccionada inicialmente? → A: Se abre Notificaciones si hay notificaciones no leídas (incluidos los avisos locales pendientes) y Perfil si no hay ninguna.
- Q: ¿Abrir la pestaña Notificaciones debe marcar automáticamente las notificaciones como leídas o conservar el marcado manual actual? → A: Conservar el marcado manual: abrir la pestaña no cambia el contador; cada aviso se marca al abrirse o con **Marcar todas como leídas**.
- Q: ¿En qué plataformas debe dejar de mostrarse en la pantalla de inicio los botones **Ver familia**, **Editar perfil** y **Abrir ajustes**? → A: En web y móvil, en paridad; esos accesos siguen disponibles desde la navegación y desde **Perfil**.
- Q: En la pantalla Perfil, ¿en qué orden deben aparecer las pestañas **Perfil** y **Notificaciones** y eso cambia la pestaña inicial? → A: Primero **Perfil** y luego **Notificaciones**; la selección inicial se conserva: **Notificaciones** si hay no leídas o se llega con `?tab=notifications`, y **Perfil** si no hay ninguna.
- Q: En **Ajustes**, ¿qué debe hacer el botón de editar de cada categoría? → A: Abre un modal en web y móvil para editar nombre, icono y color de esa categoría; al guardar actualiza la fila y la cuadrícula sin alterar los movimientos históricos. La acción se etiqueta **Editar**.
- Q: ¿Cómo de pequeños deben ser los botones de editar y eliminar de cada fila de **Ajustes**? → A: Botones de icono compactos, más pequeños que los actuales y sin texto visible, con icono reducido, nombre accesible **Editar** / **Eliminar** y área táctil ≥ 44.
- Q: Al eliminar una categoría, ¿qué debe pasar exactamente con los movimientos que pertenecen a esa categoría? → A: Se conservan visibles en Movimientos y en los totales con su nombre histórico; solo la categoría se elimina lógicamente y desaparece de **Ajustes** y del listado del wizard.

## Nota de gobierno (enmienda constitucional v1.2.0 aprobada)

La **ventana de gracia de 7 días** para editar el mes anterior requería modificar la Constitución
(Principio III.3 y Restricciones Adicionales). La enmienda **v1.2.0** fue **aprobada el 2026-11-30** y ya
contempla:

1. la ventana de edición "mes corriente más los primeros 7 días del mes siguiente", y
2. el Cierre Mensual como inmutable **al vencer la gracia o al ejecutarse el Cierre de mes manual**, lo que
   ocurra primero.

La enmienda no elimina principios ni invalida datos existentes, por lo que no requiere migración. La spec queda
desbloqueada para `/speckit.plan`; el texto vigente está en `.specify/memory/constitution.md` (v1.2.0).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Registrar un gasto o un ingreso en segundos (Priority: P1)

Como integrante, quiero registrar un gasto o un ingreso con muy pocos toques, usando una calculadora para
sumar o restar, para no perder tiempo ni dejar el dato para después.

**Why this priority**: Es el corazón del producto financiero y la acción de mayor frecuencia. Sin registro
ágil, el historial y los resúmenes no existen.

**Independent Test**: Se prueba abriendo la sección Movimientos, pulsando **+**, eligiendo Gastos, tocando
una categoría (avanza al paso 2), revisando fecha y campos opcionales, pulsando **Continuar**, escribiendo
un monto con la calculadora y guardando con `✓`; el movimiento aparece en la lista del día con el total
actualizado. Como administrador se comprueba que al final del listado hay botones **Nueva categoría** y
**Ajustes**, apilados a todo el ancho del contenedor, que abren sus pantallas dentro del wizard sin perder
el borrador; como miembro se comprueba que
esos botones no aparecen.

**Acceptance Scenarios**:

1. **Given** un integrante con familia, **When** abre Movimientos y pulsa **+**, **Then** entra al paso 1
   del wizard con dos pestañas: **Gastos** e **Ingresos**.
2. **Given** la pestaña Gastos en el paso 1, **When** la selecciona, **Then** ve la rejilla de categorías
   de gasto en tarjetas de dos líneas centradas: icono en la línea 1 y nombre en la línea 2, sin más
   líneas ni contenido; si un nombre no cabe, se trunca en esa línea con elipsis y el nombre completo
   sigue siendo accesible.
3. **Given** el paso 1 con categorías, **When** el usuario toca una categoría, **Then** se avanza
   automáticamente al paso 2, que muestra en orden fecha, producto y descripción.
4. **Given** el paso 2, **When** el usuario pulsa **Continuar**, **Then** se habilita el paso 3 con un
   teclado tipo calculadora con dígitos, `+`, `-` y un botón que muestra `=` mientras hay una operación
   pendiente y un check (`✓`) cuando no la hay.
5. **Given** el teclado en modo operación, **When** el usuario encadena `2.500 + 1.300 + 800` y pulsa
   `=` y luego `✓`, **Then** se resuelve la operación y se guarda el total neto `4.600`.
6. **Given** un gasto en edición o alta, **When** el monto resultante es negativo o cero, **Then** no se
   permite guardar y se explica por qué.
7. **Given** el botón de fecha mostrando **Hoy** en el paso 2, **When** el usuario lo pulsa, **Then** se
   abre un calendario que permite elegir cualquier día pasado y bloquea los días futuros.
8. **Given** un gasto, **When** el usuario escribe un producto (campo opcional) en el paso 2, **Then**
   puede continuar con o sin producto; en Ingresos el campo de producto no existe.
9. **Given** el paso 2, **When** el usuario no despliega la descripción, **Then** ve solo el control con
   la flecha hacia abajo; al pulsarla aparece el área de texto multilínea y la flecha cambia a hacia
   arriba para plegarla de nuevo. Al editar un movimiento con descripción, esta empieza plegada y su
   texto se conserva aunque no se despliegue.
10. **Given** todos los campos válidos en el paso 3, **When** el usuario pulsa `✓`, **Then** el
    movimiento se guarda, se confirma localmente, suena el sonido de confirmación en móvil y aparece en
    el historial del mes. No hay botón de guardar separado del teclado.
11. **Given** un movimiento con el mismo día, monto y categoría que otro ya existente, **When** el
    usuario intenta guardar, **Then** se muestra un aviso no bloqueante y el usuario puede continuar.
12. **Given** el botón `+` en Movimientos móvil, **When** el usuario lo pulsa, **Then** se reproduce un
    sonido breve de agregar (respetando el modo silencio) y se abre el wizard. Si el audio falla, el
    wizard se abre igualmente.
13. **Given** un administrador en el paso 1 de cualquiera de las dos pestañas, **When** consulta el final
    del listado de categorías, **Then** no existe una tarjeta **Nueva categoría** entre las categorías y ve
    dos botones separados, **Nueva categoría** y **Ajustes**, apilados y cada uno al 100 % del ancho del
    contenedor. **When** pulsa **Nueva categoría**, **Then**
    se abre dentro del wizard la pantalla de alta con la sección de tipo de movimiento y la tarjeta de
    nombre, icono y color, sin listado de categorías ni acciones de editar, archivar o eliminar; al
    crearla, la cuadrícula se actualiza, la nueva categoría puede seleccionarse y se vuelve al paso 1 sin
    perder el borrador del movimiento.
14. **Given** un administrador en el paso 1, **When** pulsa **Ajustes**, **Then** se abre dentro del wizard
    la pantalla con la sección de tipo de movimiento y luego el listado de categorías del tipo activo; cada
    categoría ocupa una sola fila con el icono primero, un bloque de texto de dos líneas (título y cantidad
    de productos) y al final los botones compactos de icono para editar y eliminar, con área táctil ≥ 44 y
    sin acción separada de archivar. **When** pulsa editar, **Then** se abre un modal para cambiar nombre,
    icono y color de esa categoría. Al eliminar una categoría con movimientos, estos siguen visibles en
    Movimientos y en los totales con su nombre histórico, y la categoría deja de aparecer en el listado del
    wizard y de **Ajustes**.
15. **Given** un integrante no administrador en el paso 1, **When** consulta el final del listado, **Then**
    no ve los botones **Nueva categoría** ni **Ajustes**; si llega al gestor de categorías por un enlace
    directo, se le explica que solo el administrador administra el catálogo.

---

### User Story 2 - Consultar el historial del mes con totales (Priority: P2)

Como integrante, quiero ver mi mes con totales de ingresos, gastos y balance, agrupado por día, y poder
filtrar o buscar, para entender en qué se fue el dinero.

**Why this priority**: Da sentido al registro: el usuario ve el resultado de lo que anotó y detecta huecos.

**Independent Test**: Con movimientos ya registrados, abrir Movimientos y verificar los totales del mes, el
agrupado por día con subtotales, que la sección de filtros está oculta por defecto y se muestra u oculta
con el botón de icono de filtros, y que desde ella se filtra por categoría y se busca por texto; comprobar
que la pantalla no ofrece el acceso al gestor **Categorías**, pero conserva el filtro por categoría.

**Acceptance Scenarios**:

1. **Given** un mes con movimientos, **When** el usuario abre Movimientos, **Then** ve el mes actual y los
   totales de **ingresos**, **gastos** y **balance**.
2. **Given** movimientos en el mes, **When** el usuario recorre la lista, **Then** los movimientos aparecen
   agrupados por día con el subtotal del día en cada encabezado.
3. **Given** el filtro de categoría, **When** el usuario elige una categoría, **Then** la lista y los totales
   muestran solo esa categoría.
4. **Given** el buscador, **When** el usuario escribe texto, **Then** se filtran los movimientos por
   coincidencia en la descripción o el producto.
5. **Given** un integrante sin rol de administrador, **When** consulta el historial, **Then** ve solo sus
   movimientos con su subtotal diario propio y, aparte, los totales consolidados de la familia.
6. **Given** un administrador, **When** consulta el historial, **Then** ve los movimientos de toda la familia
   y puede filtrar por integrante autor.
7. **Given** un mes sin movimientos, **When** el usuario abre Movimientos, **Then** ve un estado vacío con un
   título, una explicación y la acción de registrar.
8. **Given** un administrador en Movimientos (web o móvil), **When** busca el acceso al gestor de categorías,
   **Then** no existe en la pantalla; la gestión se realiza desde el paso 1 del wizard. El filtro por
   categoría del historial sigue disponible.
9. **Given** un usuario en Movimientos (web o móvil), **When** abre la pantalla, **Then** la sección de
   filtros está oculta y ve en la fila superior, en la sección de acciones a la derecha, un botón de icono
   **Filtros**; **When** pulsa el botón, **Then** se muestra la sección con categoría, producto, integrante
   y búsqueda; **When** lo pulsa de nuevo, **Then** la sección se oculta y los filtros aplicados siguen
   afectando al historial; si hay filtros activos con la sección oculta, el botón muestra un indicador
   visual y accesible.

---

### User Story 3 - Corregir, eliminar y cerrar el mes (Priority: P3)

Como integrante quiero corregir o descartar un movimiento reciente y, como administrador, cerrar el mes, para
que los números cuadren sin dañar el histórico.

**Why this priority**: Los errores de captura son inevitables; sin corrección la confianza en el dato cae. El
cierre protege la integridad del histórico.

**Independent Test**: Editar y eliminar movimientos del mes corriente; verificar que un archivo borrado se
puede deshacer; comprobar que un mes pasado fuera de la ventana queda en solo lectura y que un admin puede
cerrar el mes.

**Acceptance Scenarios**:

1. **Given** un movimiento del mes corriente, **When** el autor lo edita con el wizard de 3 pasos y guarda
   con `✓`, **Then** los totales y el historial se actualizan.
2. **Given** un movimiento del mes corriente, **When** el autor lo elimina, **Then** se mueve a la papelera y
   aparece un aviso con la opción de **deshacer** durante unos segundos.
3. **Given** un administrador, **When** intenta editar o eliminar el movimiento de otro integrante del mes,
   **Then** puede hacerlo.
4. **Given** un integrante no administrador, **When** intenta editar o eliminar un movimiento ajeno,
   **Then** la acción no está disponible y se explica quién puede.
5. **Given** un mes anterior dentro de la ventana de gracia de 7 días, **When** el usuario autorizado edita,
   elimina o agrega movimientos con fecha de ese mes, **Then** la operación se permite con las mismas reglas
   del mes corriente.
6. **Given** un mes anterior fuera de la ventana de gracia, o un mes ya cerrado, **When** el usuario intenta
   editar, eliminar o agregar, **Then** la operación se rechaza y el mes se muestra en solo lectura con un
   aviso claro.
7. **Given** un administrador durante la ventana de gracia, **When** pulsa **Cierre de mes**, **Then** el mes
   se bloquea de inmediato para toda la familia y se silencian su banner y sus avisos push.
8. **Given** un mes cerrado (por vencimiento de la gracia o por Cierre de mes), **When** cualquier usuario
   intenta modificarlo, **Then** el sistema lo rechaza incluso si la petición no proviene de la interfaz.

---

### User Story 4 - Gestionar categorías y productos (Priority: P4)

Como administrador quiero mantener el catálogo de categorías y productos, para que el registro de toda la
familia use nombres claros y consistentes.

**Why this priority**: El catálogo ordena el registro y los resúmenes; los productos habilitan filtrado y
futuras mejoras.

**Independent Test**: Como admin, crear una categoría desde el botón **Nueva categoría** del paso 1 y
gestionar el listado desde **Ajustes** (editar nombre, icono y color en un modal; eliminar lógicamente);
comprobar que el alta no muestra el listado y que cada fila de **Ajustes** muestra icono, título, cantidad
de productos y botones compactos de editar y eliminar con área táctil ≥ 44; verificar que la semilla existe
en familias nuevas y existentes sin «Otros»; verificar que un integrante puede crear un producto al vuelo
con sugerencia anti-duplicados.

**Acceptance Scenarios**:

1. **Given** una familia nueva, **When** entra a la aplicación, **Then** encuentra categorías de gasto e
   ingreso por defecto (semilla) sin la categoría «Otros».
2. **Given** una familia existente con la categoría «Otros», **When** se aplica esta versión, **Then**
   «Otros» queda eliminada lógicamente y sus movimientos históricos conservan el nombre y siguen contando en
   totales.
3. **Given** un administrador en la pestaña Gastos o Ingresos del paso 1, **When** pulsa **Nueva categoría**
   y crea una categoría con nombre, icono y color, **Then** la categoría queda disponible para registrar en
   toda la familia y aparece en la cuadrícula del tipo activo; la pantalla de alta no muestra el listado de
   categorías ni acciones de editar, archivar o eliminar.
4. **Given** un administrador, **When** pulsa editar en una categoría, **Then** se abre un modal con su
   nombre, icono y color; al guardar cambia lo visible en la fila y en la cuadrícula sin alterar los
   movimientos históricos.
5. **Given** una categoría con movimientos, **When** el administrador pulsa eliminar, **Then** la categoría
   deja de ofrecerse para nuevos registros y de aparecer en el listado del wizard y de **Ajustes**, mientras
   los movimientos siguen visibles en Movimientos y en los totales con su nombre histórico; no existe una
   acción separada de archivar.
6. **Given** un integrante que se equivoca de categoría al registrar, **When** intenta gestionar el catálogo,
   **Then** no ve los botones **Nueva categoría** ni **Ajustes** y, si llega al gestor por un enlace directo,
   se le explica que solo el administrador administra categorías.
7. **Given** un gasto en edición, **When** el usuario escribe un producto nuevo, **Then** se le sugieren
   productos existentes de esa categoría y se evita crear un duplicado (ignorando mayúsculas y acentos).
8. **Given** un producto ya creado, **When** el usuario lo busca en el filtro, **Then** puede filtrar el
   historial por ese producto.
9. **Given** un administrador con pantalla pequeña o teclado abierto en la pantalla de **Nueva categoría**,
   **When** intenta escribir el nombre o elegir un icono, **Then** la pantalla permanece dentro del área
   visible, su contenido se desplaza y el campo de nombre, el selector de icono y el cierre siguen siendo
   accesibles.
10. **Given** un administrador abre **Ajustes** en el paso 1, **When** revisa una categoría, **Then** la ve
    en una sola fila con icono, título y cantidad de productos en dos líneas de texto, y al final los
    botones compactos de icono para editar y eliminar, con área táctil ≥ 44 y nombre accesible; no existe
    botón de archivar.

---

### User Story 5 - Ver el resumen financiero en Home (Priority: P5)

Como integrante quiero ver en Home un resumen de mi situación del mes, con acceso directo a movimientos,
para saber de un vistazo cómo va la familia.

**Why this priority**: Home es el hub del producto; hoy solo promete "finanzas en camino". El resumen cierra
la promesa.

**Independent Test**: Abrir Home con movimientos del mes y verificar el balance, el desglose por categoría y el
último movimiento, además del acceso a Movimientos y de la nueva entrada en la navegación.

**Acceptance Scenarios**:

1. **Given** un integrante con movimientos en el mes, **When** abre Home, **Then** ve el balance del mes, el
   desglose por categoría y el último movimiento registrado.
2. **Given** un administrador, **When** abre Home, **Then** el desglose considera los movimientos de toda la
   familia.
3. **Given** un integrante no administrador, **When** abre Home, **Then** el desglose considera únicamente sus
   movimientos, mientras los totales consolidados de la familia se muestran aparte.
4. **Given** la tarjeta "Finanzas en camino", **When** esta funcionalidad está disponible, **Then** es
   reemplazada por el resumen y el texto de bienvenida/login deja de anunciar las finanzas como futuras.
5. **Given** cualquier usuario, **When** navega en web, **Then** encuentra una entrada propia **Movimientos**;
   **When** navega en móvil, **Then** encuentra **Movimientos** como pestaña.
6. **Given** cualquier usuario en Home (web o móvil), **When** abre la pantalla de inicio, **Then** no ve los
   botones **Ver familia**, **Editar perfil** ni **Abrir ajustes**; esos accesos siguen disponibles desde la
   navegación y desde **Perfil**.

---

### User Story 6 - Registrar sin conexión y sincronizar (Priority: P6)

Como integrante quiero registrar un movimiento aunque no tenga red y que se sincronice después, para no
perder el gasto cuando estoy en la calle sin datos.

**Why this priority**: Mejora la continuidad del registro, que es el caso de uso más frecuente, pero requiere
mecánica offline y sincronización.

**Independent Test**: Con la red desactivada, registrar uno o varios movimientos; recuperar la conexión y
comprobar que se sincronizan solos y aparecen en el historial.

**Acceptance Scenarios**:

1. **Given** el dispositivo sin conexión, **When** el usuario registra un gasto, **Then** el movimiento queda
   en una cola local y el usuario ve que está pendiente de sincronizar.
2. **Given** el dispositivo sin conexión, **When** el usuario intenta editar o eliminar un movimiento,
   **Then** la acción se bloquea hasta recuperar la conexión y se explica.
3. **Given** movimientos en cola, **When** el dispositivo recupera la red, **Then** los movimientos se envían
   automáticamente sin intervención del usuario.
4. **Given** un movimiento en cola cuya categoría fue eliminada lógicamente por un administrador mientras
   estaba offline, **When** se recupera la conexión, **Then** aparece una notificación del movimiento
   pendiente que lleva a la edición, donde el usuario debe elegir una categoría existente antes de completar
   la sincronización.
5. **Given** la ventana de gracia vigente, **When** un movimiento en cola tiene fecha de un mes que fue
   cerrado antes de sincronizar, **Then** no se sincroniza como está y se pide ajustar la fecha o la
   categoría antes de guardarlo.

---

### User Story 7 - Recibir avisos de cierre y de pendientes (Priority: P7)

Como administrador quiero que se me recuerde cerrar el mes y como integrante quiero ver mis pendientes, para
no dejar el cierre a medias ni perder registros.

**Why this priority**: Cierra el ciclo operativo del mes y da visibilidad a la sincronización pendiente.

**Independent Test**: Durante los primeros 7 días de un mes, verificar el banner y la notificación push al
administrador, que la pantalla Movimientos no muestra sección de notificaciones, que Perfil muestra las
pestañas **Perfil** / **Notificaciones** con la bandeja en **Notificaciones**, que el icono de Perfil muestra
el número de no leídas y que pulsar "Cierre de mes" silencia los recordatorios.

**Acceptance Scenarios**:

1. **Given** los primeros 7 días del mes, **When** un administrador abre la aplicación, **Then** ve un banner
   de cierre de mes en Movimientos y recibe una notificación push en el móvil.
2. **Given** un integrante no administrador, **When** existen avisos de cierre de mes, **Then** no los recibe.
3. **Given** notificaciones pendientes (movimientos huérfanos, cierre de mes), **When** el usuario abre
   Perfil en la pestaña **Notificaciones**, **Then** las ve con un contador de no leídas y puede actuar sobre
   cada una; abrir la pestaña no las marca como leídas.
4. **Given** un movimiento huérfano pendiente, **When** el usuario toca su notificación, **Then** se abre la
   pantalla de edición de ese movimiento para elegir una categoría existente.
5. **Given** un administrador, **When** pulsa **Cierre de mes**, **Then** el banner y los avisos push dejan de
   mostrarse para toda la familia.
6. **Given** un usuario en Movimientos (web o móvil), **When** abre la pantalla, **Then** no ve la sección de
   notificaciones; tampoco existe la fila de Notificaciones en Inicio móvil ni la campana en la barra superior
   web. **When** navega a `/notifications` o toca una notificación push, **Then** llega a Perfil con la pestaña
   **Notificaciones** abierta.
7. **Given** un usuario en Perfil (web o móvil), **Then** ve primero el avatar, nombre, email y rol; debajo,
   dos pestañas **Perfil** y **Notificaciones**, en ese orden. En **Perfil** están los botones **Editar perfil**,
   **Editar avatar**, **Ajustes** y **Cerrar sesión**. Al abrir Perfil sin enlace explícito se selecciona
   **Notificaciones** si hay no leídas (incluidos avisos locales pendientes) y **Perfil** si no hay ninguna.
8. **Given** uno o más avisos no leídos o pendientes locales, **When** el usuario está en cualquier pantalla,
   **Then** el icono de **Perfil** de la navegación (web y móvil) muestra un número con la cantidad; el número
   disminuye al marcar avisos como leídos y desaparece al llegar a cero.

---

### Edge Cases

- **Monto cero o negativo**: el `+`/`-` encadenado no puede terminar en un resultado ≤ 0; no se guarda y se
  explica el motivo.
- **Fecha futura**: el calendario no permite seleccionar días posteriores a hoy.
- **Categoría sin movimientos**: se puede eliminar directamente mediante borrado lógico.
- **Categoría eliminada con movimientos**: los movimientos conservan su nombre histórico y no desaparecen
  del historial ni de los totales; la categoría deja de aparecer en el listado del wizard.
- **Categoría «Otros» retirada**: las familias nuevas no la reciben y en las familias existentes queda
  eliminada lógicamente; sus movimientos históricos conservan nombre y totales y no se borran.
- **Nombre de categoría largo en el paso 1**: la tarjeta de categoría mantiene exactamente dos líneas
  centradas (icono en la línea 1 y nombre en la línea 2); si el nombre no cabe en la segunda línea se trunca
  con elipsis y el nombre completo sigue disponible para accesibilidad.
- **Sin casilla «Nueva categoría» en la cuadrícula**: las categorías ocupan la cuadrícula y, al final del
  listado, hay dos botones separados, **Nueva categoría** y **Ajustes**, apilados y cada uno al 100 % del
  ancho del contenedor.
- **Sección de filtros en Movimientos**: al abrir la pantalla está oculta; el botón de icono **Filtros** de
  la fila superior la muestra y la oculta. Si se aplica un filtro o búsqueda y se oculta la sección, el
  historial mantiene el filtrado y el botón indica que hay filtros activos.
- **Notificaciones fuera de Perfil**: Movimientos (web y móvil) no muestra sección ni acceso a notificaciones;
  Inicio móvil no muestra la fila de Notificaciones y la barra superior web no muestra campana. La ruta
  `/notifications` y el toque en una notificación push abren Perfil en la pestaña **Notificaciones**.
- **Perfil sin destino explícito**: al abrir Perfil se selecciona **Notificaciones** si hay no leídas
  (incluidos pendientes locales de la cola offline) y **Perfil** si no hay ninguna. Abrir la pestaña
  **Notificaciones** no marca avisos como leídos; el contador baja al abrir un aviso o pulsar **Marcar todas
  como leídas** y desaparece al llegar a cero.
- **Contador en el icono de Perfil**: el número combina las no leídas del servidor con los avisos locales
  pendientes; se actualiza al marcar como leídas y se oculta en cero, sin sustituirse por otro acceso fuera
  de Perfil. Si falla la consulta del contador, la navegación y el Perfil siguen funcionando y el icono se
  muestra sin número.
- **Botones retirados de Inicio**: en Home (web y móvil) no aparecen **Ver familia**, **Editar perfil** ni
  **Abrir ajustes**; la familia, el perfil y los ajustes siguen accesibles desde la navegación principal o
  desde la pestaña **Perfil** de Perfil.
- **Pantallas de Nueva categoría y Ajustes durante una edición**: abrir, crear, editar, eliminar, cerrar o
  volver no descarta el borrador del movimiento ni cambia el paso o el tipo activo.
- **Pantallas de Nueva categoría y Ajustes en pantalla pequeña o con teclado abierto**: el contenido se
  mantiene dentro del área visible con desplazamiento interno y se adapta al teclado; título, cierre y
  acciones siguen siendo accesibles.
- **Alta sin listado**: la pantalla de **Nueva categoría** solo muestra la sección de tipo de movimiento y
  la tarjeta de nombre, icono y color; no incluye el listado de categorías ni acciones de editar, archivar
  o eliminar.
- **Listado de Ajustes**: cada categoría ocupa una sola fila con icono, bloque de texto de dos líneas
  (título y cantidad de productos) y botones compactos de icono para editar y eliminar (sin texto visible,
  con área táctil ≥ 44 y nombre accesible); no existe acción de archivar.
- **Editar una categoría**: el botón de editar abre un modal con nombre, icono y color de esa categoría; al
  guardar se actualizan la fila, la cuadrícula y la caché sin cambiar el tipo ni alterar movimientos
  históricos. Cancelar o cerrar no guarda cambios y devuelve el foco al botón de editar. Un error de
  guardado se muestra dentro del modal con reintento y no cierra el modal.
- **Eliminar una categoría**: equivale al borrado lógico de la categoría; los movimientos se conservan
  visibles en Movimientos y en los totales con su nombre histórico, y la categoría desaparece del listado
  del wizard y de **Ajustes**.
- **Producto duplicado**: al escribir se sugiere el existente; no se crea duplicado por diferencias de
  mayúsculas/acentos.
- **Producto en ingresos**: los ingresos no tienen segundo nivel; el campo no se muestra.
- **Miembro intenta gestionar el catálogo**: no ve los botones **Nueva categoría** ni **Ajustes** en el
  paso 1 y, si llega al gestor por un enlace directo, se le explica que solo el administrador administra
  categorías.
- **Miembro intenta editar un movimiento ajeno**: la acción no existe y se explica.
- **Edición fuera de la ventana** (mes pasado sin gracia o mes cerrado): se rechaza en backend aunque la
  interfaz lo intentara.
- **Doble cierre de mes**: un segundo intento de Cierre de mes sobre un mes ya cerrado no produce error
  visible; el mes permanece cerrado.
- **Movimiento huérfano en cola**: no se completa la sincronización hasta reasignar categoría existente.
- **Movimiento en cola hacia un mes ya cerrado**: se pide ajustar fecha o categoría antes de guardar.
- **Fallo de red durante el registro**: el error se muestra junto al control y se ofrece reintentar, sin
  bloquear la pantalla.
- **Familia recién creada**: recibe la semilla de categorías; el primer registro parte de un estado vacío útil.
- **Sin administradores disponibles**: el mes se cierra igualmente por vencimiento de la gracia (regla por
  fecha), sin necesidad de acción manual.
- **Moneda de la familia**: todos los montos se muestran en la moneda única definida al crear la familia; no
  hay conversión.
- **Descripción plegada en edición**: al editar un movimiento con descripción, el paso 2 la muestra plegada
  por defecto; el texto se conserva y se guarda aunque el usuario no la despliegue.
- **Fallo de audio**: si el sonido del botón `+` o el de guardado no puede reproducirse, la navegación o el
  guardado continúan sin mostrar error al usuario.
- **Guardado fallido con `✓`**: ante error de validación, red o aviso de duplicado, no se reproduce el
  sonido de confirmación.
- **Cancelación con X**: al pulsar la X del wizard en cualquier paso se descarta el borrador de
  inmediato y se vuelve al historial, sin diálogo de confirmación; no queda un segundo botón
  «Cancelar» en el paso 1.

## Requirements *(mandatory)*

### Functional Requirements

#### Registro de movimientos
- **FR-001**: El sistema DEBE permitir registrar movimientos de tipo **gasto** e **ingreso** desde web y móvil.
- **FR-002**: El alta y la edición de movimientos DEBEN usar un wizard de 3 pasos en móvil y web:
  (1) Categorías, (2) Fecha, producto y descripción, (3) Monto. El paso 1 DEBE ofrecer dos pestañas,
  **Gastos** e **Ingresos**, con sus catálogos separados arriba de la cuadrícula de categorías.
- **FR-003**: En el paso 1, el sistema DEBE mostrar las categorías correspondientes al tipo elegido en
  tarjetas de dos líneas exactas y centradas: icono en la línea 1 y nombre en la línea 2, sin más
  líneas ni contenido; si el nombre no cabe en la segunda línea, DEBE truncarse con elipsis conservando
  el nombre completo accesible. Al tocar una categoría, DEBE avanzar automáticamente al paso 2.
- **FR-004**: El paso 2 DEBE mostrar los campos en orden: fecha, producto y descripción, y DEBE avanzar al
  paso 3 con el botón **Continuar** y permitir volver atrás. El paso 3 DEBE habilitar un teclado numérico
  tipo calculadora con dígitos, `+` y `-`.
- **FR-005**: El botón de confirmación del teclado DEBE mostrar `=` mientras exista una operación pendiente
  y un check (`✓`) cuando no la haya. `=` DEBE resolver la operación pendiente y `✓` DEBE guardar el
  movimiento; no DEBE existir un botón de guardar separado.
- **FR-006**: El sistema DEBE permitir encadenar sumas y restas y guardar el resultado neto.
- **FR-007**: El monto DEBE ser siempre ≥ 0; el tipo define el signo. Un resultado ≤ 0 DEBE impedir el guardado
  con explicación.
- **FR-008**: Los montos DEBEN manejar exactamente dos decimales y mostrarse con el locale activo y la moneda
  única de la familia.
- **FR-009**: La fecha DEBE ser el primer campo del paso 2, poder ser cualquier día pasado y bloquear los
  días futuros en el calendario. El botón de fecha DEBE mostrar **Hoy** por defecto.
- **FR-010**: Un gasto PUEDE llevar un **producto** opcional en el paso 2; los ingresos NO tienen producto.
- **FR-011**: El movimiento PUEDE incluir una descripción/nota libre en el paso 2, como área de texto
  multilínea plegada por defecto (incluso en edición si ya tiene texto). La flecha hacia abajo DEBE
  desplegarla y la flecha hacia arriba plegarla; el texto existente DEBE conservarse y guardarse aunque
  permanezca plegado.
- **FR-012**: El sistema DEBE asociar automáticamente el autor del movimiento, sin que el usuario lo escriba.
- **FR-013**: Al guardar con `✓`, el sistema DEBE confirmar localmente el éxito y reflejar el movimiento en
  el historial y los totales.
- **FR-014**: Si existe otro movimiento con el mismo día, monto y categoría, el sistema DEBE mostrar un aviso
  **no bloqueante** antes de guardar.
- **FR-053**: En la app móvil, el botón `+` de Movimientos DEBE ser un botón circular relleno con el color
  primario, icono en color sobre primario, tamaño táctil ≥ 44 y etiqueta accesible **Registrar
  movimiento**.
- **FR-054**: En la app móvil, el botón `+` DEBE reproducir un sonido breve de agregar y un guardado
  exitoso con `✓` DEBE reproducir un sonido breve de confirmación distinto. Ambos sonidos solo DEBEN
  reproducirse con la app en primer plano y respetando el modo silencio del dispositivo; un fallo de audio
  NO DEBE bloquear la navegación ni el guardado. El sonido de confirmación NO DEBE sonar en errores de
  validación, red o aviso de duplicado.
- **FR-055**: Al abrir el wizard, el sistema DEBE reutilizar la familia y el catálogo cacheados del
  usuario para renderizar el paso 1 sin esperar a la red, revalidar en segundo plano con familia y
  catálogo solicitados en paralelo y peticiones en vuelo deduplicadas con el historial, obtener el
  catálogo completo una sola vez para las pestañas Gastos/Ingresos y refrescar la caché de categorías
  tras crear, editar o eliminar una categoría. La caché DEBE estar aislada por usuario y un error de
  autenticación no DEBE resolverse con datos cacheados.
- **FR-056**: En el wizard de movimientos, el botón para retroceder DEBE mostrar **Atrás** / **Back**
  en lugar de «Volver»; el cambio DEBE limitarse al wizard y no alterar el copy común de otras
  pantallas.
- **FR-057**: El wizard de movimientos DEBE mostrar una **X** en la parte superior derecha, visible en
  los tres pasos, con nombre accesible **Cancelar** / **Cancel** y tamaño táctil ≥ 44. Al pulsarla
  DEBE descartar el borrador de inmediato y volver al historial sin diálogo de confirmación. La X
  sustituye al botón **Cancelar** inferior del paso 1, que DEBE retirarse.
- **FR-058**: La pantalla Movimientos NO DEBE mostrar el acceso al gestor de categorías (**Categorías**) en
  web ni en móvil; el filtro por categoría del historial DEBE conservarse. En el paso 1, la cuadrícula DEBE
  mostrar solo tarjetas de categoría, sin una casilla **Nueva categoría** entre ellas; al final del listado
  DEBEN aparecer dos botones separados, **Nueva categoría** y **Ajustes**, visibles solo para
  administradores. Cada botón DEBE apilarse en su propia fila y ocupar el 100 % del ancho del contenedor,
  en web y en móvil, con el texto completo visible y área táctil ≥ 44.
- **FR-059**: Al pulsar **Nueva categoría**, el wizard DEBE abrir dentro del wizard una pantalla de alta con
  la sección de tipo de movimiento (Gastos o Ingresos) y la tarjeta de nombre, icono y color, sin el listado
  de categorías ni acciones de editar, archivar o eliminar; al crearla, la cuadrícula DEBE actualizarse,
  la nueva categoría DEBE poder seleccionarse y se DEBE volver al paso 1 sin perder el borrador ni el tipo
  activo. Al pulsar **Ajustes**, el wizard DEBE abrir dentro del wizard una pantalla con la sección de tipo
  de movimiento y luego el listado de categorías del tipo activo; cada categoría DEBE ocupar una sola fila
  con el icono primero, un bloque de texto de dos líneas (título y cantidad de productos) y al final los
  botones compactos de icono para editar y eliminar, más pequeños que los actuales y sin texto visible, con
  icono reducido, nombre accesible **Editar** / **Eliminar** y área táctil ≥ 44. **Editar** DEBE abrir un
  modal en web y móvil con nombre, icono y color de la categoría; al guardar DEBE actualizar la fila y la
  cuadrícula, invalidar la caché y conservar los movimientos históricos. **Eliminar** DEBE realizar el
  borrado lógico de la categoría, conservar los movimientos visibles en Movimientos y en los totales con su
  nombre histórico, y la categoría DEBE dejar de aparecer en el listado del wizard y de **Ajustes**; NO
  DEBE existir una acción separada de archivar. Ambas pantallas DEBEN permanecer dentro del área visible con
  desplazamiento interno y adaptarse al teclado para que campos, iconos y cierre sigan siendo alcanzables
  en pantallas pequeñas; el modal de edición DEBE atrapar el foco en web, devolverlo al botón de editar al
  cerrar y mostrar errores de guardado dentro del propio modal. Un miembro que llegue al gestor por un
  enlace directo DEBE ver la explicación de que solo el administrador gestiona el catálogo.

#### Historial y totales
- **FR-015**: El historial DEBE mostrar el mes completo agrupado por día, con subtotal en cada día.
- **FR-016**: El historial DEBE mostrar los totales del mes de **ingresos**, **gastos** y **balance**.
- **FR-017**: El historial DEBE permitir filtrar por categoría y por integrante autor (esta última solo para
  administradores).
- **FR-018**: El historial DEBE permitir buscar por texto en la descripción y el producto.
- **FR-060**: La pantalla Movimientos (web y móvil) DEBE mostrar en la fila superior, en la sección de
  acciones a la derecha, un botón de icono de filtros con nombre accesible **Filtros** / **Filters**, área
  táctil ≥ 44 y estado expandido expuesto. Por defecto la sección de filtros DEBE estar oculta; al pulsar
  el botón DEBE mostrarse la sección con todos los controles de filtrado y búsqueda (categoría, producto,
  integrante y búsqueda), y al pulsarlo de nuevo DEBE ocultarse. Ocultar la sección NO DEBE limpiar los
  filtros aplicados: el historial sigue filtrado y, si hay filtros activos con la sección oculta, el botón
  DEBE mostrar un indicador visual y accesible de filtros activos.
- **FR-019**: Un integrante sin rol de administrador DEBE ver únicamente sus propios movimientos, con su
  subtotal propio, y los totales consolidados de la familia como dato separado.
- **FR-020**: Un administrador DEBE ver los movimientos de toda la familia y poder filtrarlos por autor.
- **FR-021**: Un mes sin movimientos DEBE mostrar un estado vacío con título, explicación y acción de registro.

#### Edición, eliminación y cierre
- **FR-022**: El autor DEBE poder editar y eliminar sus movimientos dentro del mes corriente.
- **FR-023**: El sistema DEBE permitir además editar, eliminar y agregar movimientos con fecha del mes
  inmediatamente anterior durante los **primeros 7 días** del mes en curso (ventana de gracia), conforme a la
  Constitución v1.2.0.
- **FR-024**: Un administrador DEBE poder editar y eliminar cualquier movimiento dentro de las ventanas
  vigentes; un miembro, solo los propios.
- **FR-025**: La eliminación DEBE ser recuperable mediante una **papelera con deshacer** durante unos segundos.
- **FR-026**: Fuera de la ventana vigente, o en un mes cerrado, toda escritura DEBE rechazarse en el backend,
  independientemente de la interfaz, y el mes DEBE mostrarse en solo lectura con aviso claro.
- **FR-027**: El **Cierre de mes** DEBE poder ejecutarlo únicamente un administrador y DEBE afectar a toda la
  familia, bloqueando el mes de inmediato.
- **FR-028**: El Cierre de mes DEBE silenciar el banner y las notificaciones push de cierre para toda la
  familia.
- **FR-029**: Si la gracia vence sin acción manual, el mes DEBE cerrarse automáticamente por fecha.

#### Catálogo de categorías y productos
- **FR-030**: El sistema DEBE sembrar categorías por defecto de gasto e ingreso en familias nuevas y
  existentes, sin incluir la categoría «Otros». Las categorías «Otros» ya existentes DEBEN quedar
  eliminadas lógicamente sin borrar movimientos ni alterar su nombre histórico y sus totales.
- **FR-031**: Un administrador DEBE poder crear, editar nombre, icono y color en un modal y eliminar
  lógicamente categorías de su familia.
- **FR-032**: Las categorías DEBEN ser compartidas por toda la familia.
- **FR-033**: Al eliminar una categoría con movimientos, la categoría DEBE dejar de ofrecerse y de aparecer
  en el listado del wizard y de **Ajustes**, y los movimientos DEBEN seguir visibles en Movimientos y
  conservar el nombre histórico y seguir contando en totales; NO DEBE existir una acción separada de
  archivar.
- **FR-034**: El catálogo DEBE tener dos niveles: **categoría > producto**; un producto pertenece a una sola
  categoría.
- **FR-035**: Cualquier integrante DEBE poder crear un producto al escribir, con sugerencia de productos
  existentes de esa categoría para evitar duplicados (ignorando mayúsculas y acentos).
- **FR-036**: Los productos DEBEN ser filtrables en el historial y reutilizables; en esta spec no se archivan
  ni se predicen.

#### Offline y sincronización
- **FR-037**: Sin conexión, el sistema DEBE permitir **solo crear** movimientos nuevos, tanto en web como en
  móvil.
- **FR-038**: Sin conexión, editar o eliminar DEBE bloquearse con explicación.
- **FR-039**: Los movimientos en cola DEBEN sincronizarse automáticamente al detectar red.
- **FR-040**: Un movimiento en cola cuya categoría fue eliminada lógicamente DEBE requerir reasignación a una categoría
  existente desde su notificación correspondiente antes de completar la sincronización.
- **FR-041**: Un movimiento en cola con fecha de un mes ya cerrado NO DEBE sincronizarse sin ajustar fecha o
  categoría previamente.
- **FR-042**: El sistema DEBE mostrar qué movimientos están pendientes de sincronizar.

#### Resumen, navegación y avisos
- **FR-043**: Home DEBE mostrar el balance del mes, el desglose por categoría y el último movimiento. En Home
  (web y móvil) NO DEBEN mostrarse los botones **Ver familia**, **Editar perfil** ni **Abrir ajustes**; esos
  accesos permanecen en la navegación y en **Perfil**.
- **FR-044**: El desglose por categoría DEBE respetar el rol: familiar para el administrador, propio para el
  miembro (con los totales consolidados aparte).
- **FR-045**: Debe existir una entrada propia **Movimientos** en la navegación web y como pestaña en móvil.
- **FR-046**: Debe existir una **bandeja de notificaciones** en la pestaña **Notificaciones** de la pantalla
  **Perfil** (web y móvil) con contador de no leídas, que incluya avisos de cierre de mes y de movimientos
  pendientes de sincronizar, y conserve las acciones actuales sobre cada aviso y **Marcar todas como leídas**.
  El icono de **Perfil** de la navegación en web y móvil DEBE mostrar el número de no leídas (notificaciones
  sin leer del servidor más avisos locales pendientes de la cola offline); el número disminuye al marcarlas
  como leídas y desaparece al llegar a cero, sin mostrar un valor cuando no hay pendientes. Abrir la pestaña
  **Notificaciones** NO DEBE marcar avisos como leídos por sí solo.
  NO DEBE existir otro acceso ni sección de notificaciones fuera del Perfil: Movimientos (web y móvil) no
  muestra sección de notificaciones, se retiran la fila de Notificaciones de Inicio móvil y la campana de la
  barra superior web, y la ruta `/notifications` y el toque en una notificación push DEBEN llevar al Perfil con
  la pestaña **Notificaciones** abierta. Al abrir Perfil sin ese destino explícito, la pestaña inicial DEBE
  ser **Notificaciones** si hay no leídas y **Perfil** si no hay ninguna.
- **FR-061**: La pantalla **Perfil** (web y móvil) DEBE mantener en la parte superior el avatar, nombre, email
  y rol del usuario y, debajo, mostrar dos pestañas en este orden: **Perfil** y **Notificaciones**, con estado
  seleccionado accesible. En **Notificaciones** se muestra la bandeja completa descrita en FR-046; en
  **Perfil** se muestran los botones actuales **Editar perfil**, **Editar avatar**, **Ajustes** y **Cerrar
  sesión**.
- **FR-047**: Los avisos de cierre de mes (banner y push) DEBEN mostrarse solo a administradores durante la
  ventana de gracia.
- **FR-048**: Al activar esta funcionalidad, la bienvenida y el login DEBEN dejar de anunciar las finanzas como
  "en camino", y la tarjeta "Finanzas en camino" de Home DEBE reemplazarse por el resumen.

#### Transversales
- **FR-049**: Todas las reglas de negocio de esta spec DEBEN validarse en el backend, que es la autoridad;
  la interfaz no puede saltarse permisos, ventanas de tiempo ni pertenencia a la familia.
- **FR-050**: Todo el contenido DEBE estar disponible en español e inglés, y fechas y números DEBEN usar el
  locale activo.
- **FR-051**: La funcionalidad DEBE instrumentar métricas de entrada, éxito y abandono, y de la sincronización
  offline, sin datos personales identificables.
- **FR-052**: La funcionalidad DEBE cumplir la matriz de 8 estados del playbook de UX en cada pantalla y los
  criterios de accesibilidad AA (foco, teclado, live regions, estado seleccionado, contraste, touch ≥ 44).

### Key Entities *(include if feature involves data)*

- **Movimiento**: registro financiero de la familia. Atributos: id, tipo (gasto|ingreso), monto (dos
  decimales, ≥ 0), categoría, producto (opcional, solo gastos), fecha (≤ hoy), descripción/nota, autor, fecha
  de creación, estado (activo|eliminado para papelera/deshacer). Pertenece a una familia.
- **Categoría**: clasificación del catálogo de la familia. Atributos: id, tipo (gasto|ingreso), nombre, icono,
  color semántico, orden, estado (activa|eliminada lógicamente). Compartida por la familia; la gestiona el
  administrador.
- **Producto**: segundo nivel del catálogo, dependiente de una categoría. Atributos: id, categoría, nombre
  (único por categoría ignorando mayúsculas/acentos), creador. Reutilizable y filtrable. No se archiva en esta
  spec.
- **Cierre de mes**: registro del estado mensual de la familia. Atributos: familia, período (año-mes), origen
  (manual|automático por vencimiento de gracia), quién la ejecutó, fecha/hora. Define qué meses son inmutables.
- **Notificación**: aviso dirigido a un integrante. Atributos: destinatario, tipo (cierre de mes|movimiento
  pendiente), datos asociados, estado de lectura, fecha. Alimenta la bandeja con contador.
- **Cola offline**: almacenamiento local del dispositivo con las altas pendientes de sincronizar y su estado.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Un integrante completa el registro de un movimiento en **≤ 15 segundos** y **≤ 4 toques** en el
  flujo con calculadora.
- **SC-002**: El **100 %** de los intentos de guardar montos iguales o menores que cero, o con fecha futura, son
  rechazados con explicación.
- **SC-003**: El **100 %** de las escrituras fuera de la ventana vigente (mes pasado sin gracia o mes cerrado)
  son rechazadas, incluidas las peticiones que omiten la interfaz.
- **SC-004**: En el **100 %** de las vistas, un integrante no administrador no accede al detalle de movimientos
  ajenos de forma individual.
- **SC-005**: Al menos el **99 %** de los movimientos creados sin conexión se sincronizan sin pérdida tras
  recuperar la red, dentro de una sesión normal de uso.
- **SC-006**: El **100 %** de los movimientos huérfanos termina reasignado a una categoría existente; no quedan
  movimientos sin categoría válida en el estado final.
- **SC-007**: Los totales de ingresos, gastos y balance del mes coinciden con la suma de los movimientos
  correspondientes en el **100 %** de las comprobaciones.
- **SC-008**: Tras un Cierre de mes, el **100 %** de los administradores deja de recibir banner y notificación
  push de ese mes.
- **SC-009**: Al menos el **90 %** de los usuarios completa su primer registro con éxito al primer intento.
- **SC-010**: Las pantallas nuevas cumplen accesibilidad AA sin violaciones detectadas por las pruebas
  automáticas de accesibilidad, y operan sin recorte a 200 % de zoom y con texto grande.
- **SC-011**: Con contexto cacheado de un usuario, el **100 %** de las aperturas del wizard muestra el
  paso 1 sin indicador bloqueante y revalida sin duplicar peticiones; cambiar entre Gastos e Ingresos
  no repite `GET /categories`; tras crear, editar o eliminar una categoría, el siguiente listado
  revalida y refleja el cambio en el **100 %** de las comprobaciones.
- **SC-012**: El **100 %** de las tarjetas de categoría del paso 1 muestra una tarjeta de dos líneas exactas
  y centradas (icono en la línea 1 y nombre en la línea 2) sin desbordamiento y conserva el nombre completo
  accesible; Movimientos no muestra el acceso al gestor de categorías; al final del listado solo los
  administradores ven los botones **Nueva categoría** y **Ajustes**, apilados y cada uno al 100 % del ancho
  del contenedor; **Nueva categoría** abre dentro del
  wizard el alta con tipo de movimiento y nombre, icono y color sin listado, actualiza la cuadrícula y no
  pierde el borrador; **Ajustes** abre dentro del wizard el tipo de movimiento y el listado en filas con
  icono, título, cantidad de productos y botones compactos de icono para editar y eliminar (con nombre
  accesible y área táctil ≥ 44); editar abre un modal con nombre, icono y color y actualiza fila y
  cuadrícula; eliminar conserva los movimientos visibles en Movimientos y en los totales con su nombre
  histórico y retira la categoría de **Ajustes** y del listado; ambas pantallas permanecen usables en
  pantallas pequeñas y con el teclado visible.
- **SC-013**: En el **100 %** de las aperturas de Movimientos (web y móvil), la sección de filtros está
  oculta por defecto; el botón de icono **Filtros** de la fila superior la muestra al primer clic y la
  oculta al segundo; los filtros aplicados siguen filtrando el historial cuando la sección está oculta y el
  botón indica visual y accesiblemente cuando hay filtros activos.
- **SC-014**: En el **100 %** de las vistas (web y móvil), Movimientos no muestra sección de notificaciones y
  no hay accesos a notificaciones fuera de Perfil; el Perfil muestra avatar, nombre, email y rol seguidos de
  las pestañas **Perfil** y **Notificaciones**, en ese orden; el icono de **Perfil** de la navegación
  muestra el número de no leídas (servidor + pendientes locales), que disminuye al marcar como leídas y
  desaparece en cero; y la
  pestaña inicial es **Notificaciones** cuando hay no leídas y **Perfil** cuando no hay ninguna.
- **SC-015**: En el **100 %** de las vistas de Home (web y móvil), no aparecen los botones **Ver familia**,
  **Editar perfil** ni **Abrir ajustes**, y esos accesos siguen siendo alcanzables desde la navegación o
  desde **Perfil**.

## Assumptions

- La enmienda constitucional v1.2.0 que habilita la ventana de gracia fue **aprobada el 2026-11-30**; la regla
  vigente es "mes corriente + 7 días del mes siguiente".
- La moneda única de la familia ya existe (decidida al crear la familia) y no cambia.
- Los roles ya están definidos (administrador y miembro) y el backend ya autoriza por rol y por familia.
- El usuario debe tener familia para acceder; la regla de entrada la aplica `useAuthGuard` y no cambia aquí.
- "Producto" se limita a almacenar, sugerir al escribir, filtrar y reutilizar; la detección de gasto frecuente
  y la predicción llegan en una spec posterior.
- El aviso de duplicado es informativo y no impide guardar.
- La semilla de categorías se aplica a familias nuevas y existentes; no incluye «Otros» y elimina
  lógicamente las categorías «Otros» existentes sin borrar movimientos.
- La gestión de categorías se realiza desde el paso 1 del wizard mediante los botones **Nueva categoría**
  (alta) y **Ajustes** (listado y gestión); Movimientos conserva el filtro por categoría del historial pero
  no muestra el acceso al gestor.
- No hay conversión de moneda ni movimientos entre familias.
- Las notificaciones y los avisos locales de la cola offline se consultan en la pestaña **Notificaciones** de
  Perfil; el contador del icono de Perfil reutiliza esa misma fuente sin cambios de contrato con el backend.
- Fuera de alcance: presupuesto, alerta de exceso y reajuste, recurrentes/plantillas, predicción de gasto
  frecuente y cualquier exportación.

## Dependencies

- **Enmienda constitucional v1.2.0** (ventana de gracia de 7 días y redefinición del Cierre Mensual). Aprobada
  el 2026-11-30. Habilita US3 y FR-022…FR-029; ya no es bloqueante.
- **Catálogo visual**: iconos de un conjunto fijo (Lucide) y colores desde `design-tokens/tokens.json`; si falta
  un rol semántico de color, se añade al token y se regeneran los artefactos.
- **Notificaciones push** en móvil y bandeja de notificaciones en la app.
- **Almacenamiento local y sincronización** para la cola offline en web y móvil.
- **Analítica de producto** para las métricas, sin datos personales.

## UX Gate *(mandatory for any feature touching UI)*

Checklist completa en `specs/004-registro-gastos-ingresos/ux-checklist.md`.

- **Objetivo del usuario**: registrar un gasto o ingreso en segundos y ver cómo va el mes de la familia, en
  menos de 10 segundos.
- **Acción primaria**: por pantalla es única — en el alta, guardar el movimiento; en el historial, registrar
  (botón `+`); en Home, abrir Movimientos.
- **Estados cubiertos**: carga inicial, carga de acción, vacío, error de carga con reintento, error de acción
  local, sin permiso (miembro ante el catálogo o movimientos ajenos), éxito local, offline/timeout diferenciado
  con pendientes de sincronizar.
- **Accesibilidad**: foco visible, recorrido completo por teclado (incluida la calculadora), etiquetas
  accesibles en controles sin texto, live regions en carga/éxito/error, estado seleccionado expuesto (pestañas
  y filtros), estado expandido y filtros activos expuestos en el botón de filtros de Movimientos, contador de
  no leídas expuesto con nombre accesible en el icono de Perfil (no solo por color), contraste 4.5:1/3:1 con
  pares `on*`/`*Container`, touch ≥ 44, movimiento reducido respetado.
- **Tokens**: cero valores visuales fuera de `design-tokens/tokens.json`; iconos del conjunto fijo; colores por
  rol semántico.
- **Métricas**: entrada (abrir alta), éxito (movimiento guardado), abandono (salir sin guardar), sincronización
  offline (sincronizados y huérfanos reasignados), cierre de mes; sin PII.
- **Veredicto**: aprobado para planificar; la enmienda constitucional v1.2.0 quedó aprobada el 2026-11-30, por
  lo que US3 está desbloqueada.
