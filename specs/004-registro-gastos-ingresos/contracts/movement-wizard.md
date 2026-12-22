# UI Contract: Wizard de alta y edición de movimientos

**Feature**: 004-registro-gastos-ingresos · **Enmiendas**: 2026-12-17, 2026-12-18, 2026-12-21 (pantallas de categorías, tarjetas de dos líneas y eliminación lógica), 2026-12-22 (filtros plegables y notificaciones en Perfil)
**Cubre**: FR-002, FR-003, FR-004, FR-005, FR-009, FR-010, FR-011, FR-013, FR-030, FR-031, FR-046,
FR-053, FR-054, FR-055, FR-056, FR-057, FR-058, FR-059, FR-060 y FR-061 (SC-001, SC-009, SC-010,
SC-011, SC-012, SC-013, SC-014)

Este contrato describe el comportamiento observable del asistente en **web y móvil**. No cambia la API:
el movimiento se sigue enviando completo en un único `POST /api/v1/movements` o
`PATCH /api/v1/movements/{id}` (ver [`openapi.yaml`](./openapi.yaml)). El backend sigue siendo la
autoridad de permisos, ventana de gracia, duplicados y totales.

## 1. Estructura

```text
┌ Stepper: "Paso n de 3" ─────────────────────── [X] ────┐
│ 1 Categorías   2 Fecha y detalles   3 Monto            │
└────────────────────────────────────────────────────────┘

Paso 1  Pestañas Gastos | Ingresos
        Cuadrícula de categorías (tarjetas de dos líneas: icono arriba, nombre abajo)
        [Nueva categoría]  [Ajustes]  ← solo administradores, al final fuera de la cuadrícula

Paso 2  Fecha        (control "Hoy" + calendario; futuro bloqueado)
        Producto     (solo gastos)
        Descripción  (multilínea, plegada por defecto)
        [Atrás]                    [Continuar]  ← única acción primaria

Paso 3  Monto        (teclado: dígitos, +, -, retroceso, "=" / "✓")
        [Atrás]                    [= / ✓]      ← única acción primaria
```

- **Una acción primaria por paso**: paso 1 = la categoría elegida; paso 2 = **Continuar**;
  paso 3 = `=`/`✓`. **Atrás**, la **X** y los botones **Nueva categoría**/**Ajustes** son secundarios.
- **Paso 1 sin «Otros»**: la cuadrícula solo contiene tarjetas de categoría; no hay tarjeta ni casilla
  **Nueva categoría** dentro de la rejilla. **Nueva categoría** y **Ajustes** son dos botones
  separados al final del listado, visibles solo para administradores y ocultos en solo lectura.
- El asistente es el mismo para alta y edición y en ambas plataformas. No hay botón de guardar fuera
  del teclado ni botón **Cancelar** inferior en el paso 1.
- **X superior derecha**: visible en los tres pasos; cancela y vuelve al historial (FR-057).

## 2. Transiciones

| Desde | Acción | Efecto |
|-------|--------|--------|
| 1 | Tocar una categoría | Selecciona la categoría y avanza al paso 2 |
| 1 | Cambiar pestaña Gastos/Ingresos | Limpia la categoría y permanece en el paso 1 |
| 1 | **Nueva categoría** (solo admin) | Abre dentro del wizard la pantalla de alta (tipo + nombre/icono/color); no cambia de paso, borrador ni tipo activo |
| 1 | **Ajustes** (solo admin) | Abre dentro del wizard la pantalla de gestión (tipo + filas de categorías); no cambia de paso, borrador ni tipo activo |
| 2 | **Continuar** | Si fecha ≤ hoy y hay categoría, avanza al paso 3; si no, error local del paso |
| 2 | **Atrás** | Vuelve al paso 1 conservando todos los valores |
| 3 | **Atrás** | Vuelve al paso 2 conservando todos los valores |
| 3 | `=` con operación pendiente | Resuelve la operación; permanece en el paso 3 |
| 3 | `✓` sin operación pendiente | Valida y guarda (red o cola offline) |
| 1, 2, 3 | **X** (superior derecha) | Descarta el borrador de inmediato y vuelve al historial, sin confirmación |
| cualquiera | Salir | Descarta el estado del asistente |

- El botón de retroceso del wizard se etiqueta **Atrás** / **Back** (`finance.new.back`); el resto de
  la app conserva `common.back` («Volver»).
- La **X** tiene nombre accesible **Cancelar** / **Cancel**, no muestra diálogo y sustituye al botón
  **Cancelar** inferior del paso 1. Se deshabilita mientras se está guardando.

- En **edición** el asistente arranca en el paso 1 con la categoría actual seleccionada y **Continuar**
  habilitado; tocar otra categoría también avanza al paso 2.
- Las pantallas **Nueva categoría** y **Ajustes** se abren sobre el wizard sin desmontar
  `MovementForm`; al cerrarlas o tras crear/editar/eliminar se vuelve al paso 1 con el borrador y el
  tipo activo intactos. El detalle de transiciones, filas y copy vive en §11.
- Al cambiar de paso el foco va al encabezado del paso (web) y el paso se anuncia (móvil). El progreso
  se anuncia como "Paso {n} de 3" (`role="progressbar"`, `aria-current="step"` / estado seleccionado).

## 3. Validación por paso

| Paso | Regla | Dónde se muestra el error |
|------|-------|---------------------------|
| 1 | Debe existir categoría para avanzar | El paso 1 no avanza; el error de categoría vive en el orquestador |
| 2 | `fecha <= hoy` | Junto a la fecha, dentro del paso 2 |
| 2 | Categoría del tipo activo | Se resuelve al elegir en el paso 1 |
| 3 | `monto > 0` y expresión válida | Junto al teclado (`###.##`, ≤ 2 decimales) |
| 3 | Aviso de duplicado (no bloqueante) | Banner junto al teclado, con **Guardar igual** / **Revisar** |

El backend repite todas las validaciones (FR-049); un `409 period_closed`,
`409 category_not_available`, `409 duplicate_movement` o `422` se muestra junto al teclado y mantiene el
paso 3.

## 4. Descripción plegable

| Estado | Comportamiento |
|--------|----------------|
| Plegada (por defecto, alta y edición con texto) | Se ve la etiqueta y un control con flecha hacia abajo; el área de texto no ocupa espacio |
| Expandida | Área multilínea; la flecha pasa a hacia arriba |
| Al plegar | El texto escrito se conserva y se envía al guardar |
| Accesibilidad | El control expone su estado (`aria-expanded` / `accessibilityState.expanded`) y tiene nombre accesible (**Mostrar/Ocultar descripción**) |

## 5. Solo lectura y sin conexión

| Contexto | Comportamiento |
|----------|----------------|
| Mes cerrado o fuera de la ventana de gracia | El asistente se recorre con **Continuar/Atrás** para revisar; todos los controles están deshabilitados y no hay `✓` de guardado. El aviso de solo lectura y la papelera viven fuera del asistente |
| Alta sin conexión | `✓` encola el alta localmente y confirma como guardado local (FR-037) |
| Edición sin conexión | Bloqueada con explicación; no se guarda (FR-038) |

## 6. Botón `+` (solo móvil, FR-053)

| Propiedad | Requisito |
|-----------|-----------|
| Forma | Círculo relleno (`shape.full`) |
| Color | Fondo `primary`, icono `onPrimary` (tokens `design-tokens/tokens.json`) |
| Toque | ≥ 44 (se usa `touchTarget.min` = 48) |
| Nombre accesible | **Registrar movimiento** / **Record movement** (`finance.history.register`) |
| Posición | Encabezado de Movimientos, junto al período (sin cambios) |
| Acción | Suena el efecto de agregar y abre el asistente en el paso 1 |

Web no muestra este botón: el acceso al alta sigue siendo la entrada **Movimientos** y la acción del
estado vacío.

## 7. Sonidos (solo móvil, FR-054)

| Evento | Sonido | Condiciones |
|--------|--------|-------------|
| Pulsar `+` | Efecto breve de agregar | Primer plano; respeta modo silencio; si el audio falla, abre el asistente igual |
| Guardado correcto con `✓` (alta/edición en línea o alta encolada) | Efecto breve de confirmación, distinto del anterior | Primer plano; respeta modo silencio; fallo de audio no bloquea el guardado |
| Error de validación | — | Sin sonido |
| Error de red no encolado | — | Sin sonido |
| Aviso de duplicado mostrado | — | Sin sonido; suena solo si el usuario confirma **Guardar igual** y el guardado se completa |

- Configuración: `setAudioModeAsync({ playsInSilentMode: false, shouldPlayInBackground: false,
  interruptionMode: "mixWithOthers" })`.
- `playsInSilentMode: false` suprime el audio con el móvil en silencio (iOS) y con el timbre en silencio
  o vibración (Android).
- Con la app en segundo plano (`AppState.currentState !== "active"`) no suena.
- En web ambas funciones son no-op.

## 8. Accesibilidad (AA)

- Pasos anunciados ("Paso n de 3"), paso activo expuesto y foco al encabezado del paso.
- Teclado completo en web: pestañas, cuadrícula, botones **Nueva categoría**/**Ajustes**, campos,
  control de la descripción, teclado de monto y **X** de cancelar; `Esc` cierra el calendario y las
  pantallas de categorías.
- La descripción plegable expone su estado; el texto no se pierde al plegar.
- Etiquetas accesibles en controles sin texto visible (`=`, `✓`, retroceso, `+`, **X** con nombre
  **Cancelar** / **Cancel**); el icono de la X es decorativo.
- Live regions en carga, error y éxito; confirmación local junto al control.
- Touch ≥ 44, contraste 4.5:1 / 3:1 con pares `on*`/`*Container`, zoom 200% y movimiento reducido
  respetado (el cambio de paso no depende de animación).
- En la cuadrícula cada tarjeta tiene exactamente dos líneas centradas (icono en línea 1, nombre en
  línea 2); el nombre se trunca con elipsis en esa línea y el nombre completo sigue disponible como
  `title` (web) y `accessibilityLabel` (móvil).
- En **Ajustes**, los botones compactos de icono **Editar** y **Eliminar** llevan nombre accesible
  (`aria-label`/`accessibilityLabel`), touch ≥ 44, foco visible y el icono es decorativo (icono 18 y
  contenedor visual 32 dentro de área táctil 48). El modal **Editar categoría** atrapa el foco en web,
  lo devuelve al botón **Editar** al cerrar y asocia su título; el encabezado de cada pantalla recibe el
  foco al abrir y los estados de carga/error/éxito se anuncian en live regions.

## 9. Copy (nuevo)

| Clave | es | en |
|-------|----|----|
| `finance.new.steps.category` | Categorías | Categories |
| `finance.new.steps.details` | Fecha y detalles | Date and details |
| `finance.new.steps.amount` | Monto | Amount |
| `finance.new.progress` | Paso {current} de {total} | Step {current} of {total} |
| `finance.new.continue` | Continuar | Continue |
| `finance.new.description.expand` | Mostrar descripción | Show description |
| `finance.new.description.collapse` | Ocultar descripción | Hide description |
| `finance.new.back` | Atrás | Back |
| `finance.history.register` | Registrar movimiento | Record movement |
| `finance.categories.create` | Nueva categoría | New category |
| `finance.categories.settings` | Ajustes | Settings |
| `finance.categories.edit` | Editar | Edit |
| `finance.categories.editTitle` | Editar categoría | Edit category |
| `finance.categories.delete` | Eliminar | Delete |
| `finance.categories.deleteConfirm` | ¿Eliminar «{name}»? Dejará de ofrecerse para nuevos registros; su historial y sus totales se conservan. | Delete "{name}"? It will no longer be offered for new records; its history and totals are kept. |
| `finance.categories.productCount` | {count} productos (0 productos, 1 producto, {count} productos) | {count} products (0 products, 1 product, {count} products) |

La **X** reutiliza `common.cancel` (**Cancelar** / **Cancel**) como nombre accesible y no añade texto
visible. **Atrás** usa `finance.new.back` solo en el wizard; `common.back` («Volver») se conserva en el
resto de la app. **Editar** y **Eliminar** usan `finance.categories.edit`/`delete` como nombre
accesible de los botones de icono; el título del modal usa `finance.categories.editTitle`. Las claves
`finance.categories.rename`, `archive`, `archived`, `archiveConfirm` y `seedBadge` dejan de usarse en
la UI de gestión. No se introduce jerga de modelo ni claves sin traducir.

## 10. Arranque, caché y precarga (FR-055)

| Aspecto | Comportamiento |
|---------|----------------|
| Contexto cacheado | Familia y catálogo se leen por `user.id` desde memoria o almacenamiento local antes de la red; abrir el alta con caché muestra el paso 1 sin indicador bloqueante y revalida en segundo plano |
| Arranque en paralelo | La pantalla de alta inicia `GET /family` y `GET /categories` a la vez; la apertura no espera la una a la otra |
| Deduplicación | Historial y wizard comparten las peticiones en vuelo por usuario: no se repiten `GET /family` ni `GET /categories` al navegar entre ambos |
| Catálogo | Se solicita completo una vez (sin `tipo`) y se filtra Gastos/Ingresos en cliente; cambiar de pestaña no dispara otra petición |
| Precarga | En web, Movimientos precarga la ruta `/movements/new` y calienta el contexto; en móvil, la pestaña de Movimientos calienta el mismo contexto |
| Invalidación | Crear, editar o eliminar lógicamente una categoría limpia la caché de categorías del usuario; la siguiente apertura revalida y refleja el cambio |
| Fallos | Si la revalidación falla y hay caché, se conserva el catálogo cacheado (offline); sin caché se mantienen carga, error con reintento y vacío. `401`/`403` no se sustituyen por caché: aplica `useAuthGuard` |
| Aislamiento | Las claves de memoria/almacenamiento incluyen `user.id`; un usuario no lee la caché de otro |

No cambia el formato de las peticiones ni la autoridad del backend sobre permisos, categorías
eliminadas lógicamente, duplicados o período.

## 11. Paso 1, pantalla «Nueva categoría» y pantalla «Ajustes» (FR-003, FR-031, FR-033, FR-058, FR-059)

| Aspecto | Comportamiento |
|---------|----------------|
| Cuadrícula del paso 1 | Contiene solo tarjetas de categorías activas del tipo seleccionado; no hay tarjeta ni casilla **Nueva categoría** ni «Otros» |
| Tarjeta de categoría | Exactamente dos líneas centradas: línea 1 = icono en su círculo de color/estado; línea 2 = nombre en una sola línea con truncado por elipsis y nombre completo accesible (`title` web / `accessibilityLabel` móvil). Sin contador, insignias ni texto adicional. Conserva el estado seleccionado (`aria-pressed`/`selected`) |
| Botones al final del paso 1 | Fuera de la cuadrícula, solo para administradores y si no es `readOnly`, dos botones separados: **Nueva categoría** (`finance.categories.create`, icono `Plus`) y **Ajustes** (`finance.categories.settings`, icono `Settings`). Touch ≥ 44, foco visible y etiqueta accesible; siguen disponibles en el estado vacío. Un miembro no ve ninguno |
| «Otros» | Ya no se siembra en familias nuevas y en las existentes queda eliminada lógicamente (`archived_at`); no se ofrece en el paso 1 ni en **Ajustes** |
| Pantalla **Nueva categoría** | Al pulsar **Nueva categoría** se abre dentro del wizard una pantalla titulada **Nueva categoría** sin navegar ni desmontar el borrador. Solo contiene: (a) sección de tipo de movimiento (Gastos/Ingresos, inicializada en el tipo activo); (b) tarjeta con **Nombre**, **Icono** y **Color** y Guardar/Cancelar. No muestra listado de categorías, ni acciones de editar/eliminar/archivar, ni un segundo **Nueva categoría** |
| Crear categoría | Guardar exige nombre no vacío e icono/color del catálogo permitido; llama a `POST /categories` con el tipo elegido en la pantalla, invalida/refresca el catálogo, cierra la pantalla y vuelve al paso 1 conservando borrador y tipo activo. La categoría creada queda disponible y seleccionable en su tipo (si es el otro tipo, aparece al cambiar de pestaña). Cancelar/cerrar vuelve al paso 1 sin cambios |
| Pantalla **Ajustes** | Al pulsar **Ajustes** se abre dentro del wizard una pantalla titulada **Ajustes**, sin perder borrador ni tipo activo. Contiene: (a) sección de tipo de movimiento (Gastos/Ingresos, inicializada en el tipo activo); (b) listado de categorías activas de ese tipo (`archived_at === null`; las eliminadas no aparecen). No hay **Nueva categoría** ni **Archivar** dentro del listado |
| Fila de categoría en **Ajustes** | Cada categoría ocupa una sola fila: icono en su círculo de color a la izquierda; bloque central de dos líneas —línea 1 nombre/título truncado con nombre completo accesible, línea 2 cantidad de productos desde `product_count` con copy localizado—; a la derecha, botones compactos de icono **Editar** (`Pencil`) y **Eliminar** (`Trash2`), con nombre accesible, contenedor visual 32 e icono 18 dentro de área táctil 48, foco visible y sin texto visible. Sin insignias que añadan líneas; el bloque central se trunca y las acciones permanecen a la derecha |
| Editar | Abre un modal titulado **Editar categoría** con los valores actuales de nombre, icono y color; validación local de nombre no vacío e icono/color permitidos; guardar llama a `PATCH /categories/{id}` con `{ nombre, icono, color_rol }`, invalida/refresca el catálogo y actualiza la fila y la cuadrícula; cancelar/cerrar no llama a la API y devuelve el foco al botón **Editar**; error dentro del modal con reintento sin cerrarlo; conserva movimientos históricos y borrador del wizard |
| Eliminar | Pide confirmación en la misma pantalla nombrando la categoría y explicando que dejará de ofrecerse pero su historial y totales se conservan; al confirmar llama al borrado lógico existente (`POST /categories/{id}/archive` → `archived_at`), invalida/refresca el catálogo, retira la fila de **Ajustes** y la categoría de la cuadrícula; los movimientos no se modifican y siguen visibles en Movimientos y en los totales con su nombre histórico. No existe acción **Archivar** separada |
| Cerrar pantallas | Cancelar/cerrar cualquiera de las dos pantallas vuelve al paso 1 con el borrador y el tipo activo intactos; un error de red/permiso se muestra en la pantalla con reintento y no pierde el borrador |
| Contenedor y altura | En web el `Dialog` limita la altura a la ventana (`max-h-[calc(100dvh-2rem)]`) con scroll vertical; en móvil el panel se limita a la altura de la ventana (`useWindowDimensions`) y su cuerpo usa `ScrollView` con `keyboardShouldPersistTaps="handled"` y `keyboardDismissMode="on-drag"`, dentro de `KeyboardAvoidingView`. Título y cierre permanecen visibles fuera del scroll |
| Teclado y pantalla pequeña | En **Nueva categoría** deben alcanzarse tipo, nombre, icono, color y guardar; en **Ajustes**, tipo, filas y acciones. La pantalla no se cierra al escribir ni al elegir icono y los controles no quedan ocultos por el teclado |
| Estado y caché | `MovementForm` mantiene `categoryScreen` (`create`/`settings`/`null`), `categoryScreenTipo` local y `categories`; abrir/cerrar o cambiar el tipo dentro de una pantalla no altera el `tipo` ni el paso del wizard. Toda mutación invalida la caché de categorías y refresca la cuadrícula; alternar Gastos/Ingresos no repite `GET /categories` |
| Miembro | No ve **Nueva categoría** ni **Ajustes**; si llega a `/movements/categories` por enlace directo, ve la explicación `adminOnly` |

## 12. Pantalla Movimientos sin acceso al gestor (FR-058)

| Aspecto | Comportamiento |
|---------|----------------|
| Acceso **Categorías** | No existe botón/entrada en web ni en móvil |
| Filtro por categoría | Se conserva (Select en web, chips en móvil) y sigue filtrando historial y totales |
| Filtro por producto | Se conserva (FR-036) |
| Ruta `/movements/categories` | Sigue existiendo para enlaces directos; para admin reutiliza el listado de **Ajustes** y para un miembro muestra la explicación `adminOnly`. No se enlaza desde Movimientos |

## 13. Perfil y notificaciones (FR-046, FR-061, SC-014)

Aplica a **web y móvil**. No cambia la API: se reutilizan las consultas y mutaciones existentes de
notificaciones y la cola offline local.

```text
Perfil
┌ Avatar   Nombre                                         ┐
│          email                                          │
│          rol                                            │
└─────────────────────────────────────────────────────────┘
  [ Perfil ]  [ Notificaciones ]          ← pestañas, estado seleccionado accesible

Pestaña Perfil                            Pestaña Notificaciones
- Editar perfil                           - contador de no leídas
- Editar avatar                           - avisos de cierre de mes
- Ajustes                                 - avisos locales pendientes/huérfanos
- Cerrar sesión                           - acción por aviso
                                          - Marcar todas como leídas
```

| Aspecto | Comportamiento |
|---------|----------------|
| Identidad | Avatar, nombre, email y rol permanecen en la parte superior de Perfil, antes de las pestañas |
| Pestañas | Orden fijo **Perfil** y luego **Notificaciones**; estado seleccionado accesible (`role="tab"`/`aria-selected` en web; `accessibilityState`/`selected` en móvil), foco visible, teclado completo en web y touch ≥ 44 |
| Pestaña **Notificaciones** | Bandeja completa: contador de no leídas, avisos de cierre de mes y pendientes/huérfanos locales, acciones actuales sobre cada aviso y **Marcar todas como leídas**. Abrir la pestaña no marca avisos como leídos |
| Pestaña **Perfil** | Botones actuales **Editar perfil**, **Editar avatar**, **Ajustes** y **Cerrar sesión** con sus flujos y confirmaciones existentes |
| Pestaña inicial | Sin destino explícito: **Notificaciones** si hay no leídas (servidor + pendientes locales); **Perfil** si no hay ninguna. El orden visual **Perfil** / **Notificaciones** no cambia esta regla |
| `/notifications` y push | La ruta `/notifications` (web y móvil) y el toque en una notificación push abren Perfil en la pestaña **Notificaciones**, aunque no haya no leídas. Los avisos huérfanos/pendientes conservan la acción de abrir la edición del movimiento desde la bandeja |
| Accesos únicos | Movimientos (web y móvil) no muestra sección ni enlace de notificaciones; Inicio móvil no muestra la fila **Notificaciones**; la barra superior web no muestra campana (`NotificationBell` retirado de `TopAppBar`) |
| Home sin atajos | Home (web y móvil) no muestra los botones **Ver familia**, **Editar perfil** ni **Abrir ajustes**; familia, perfil y ajustes siguen accesibles desde la navegación principal y la pestaña **Perfil** |
| Contador en el icono de Perfil | La navegación web (sidebar/rail/bottom) y la pestaña `profile` móvil muestran el número `serverUnread + pendientes + huérfanos` cuando es `> 0`; baja al marcar avisos como leídos y desaparece en cero (sin `0`). Nombre accesible con la cantidad (no solo color). Si falla la consulta, la navegación y Perfil siguen operativos y no se muestra número |
| Copy y accesibilidad | Copy es/en completo para pestañas, badge accesible y estados; sin jerga de modelo; live regions para carga/error/éxito; sin valores visuales fuera de tokens |

## 14. Filtros plegables de Movimientos (FR-060, SC-013)

Aplica a **web y móvil**.

| Aspecto | Comportamiento |
|---------|----------------|
| Estado inicial | La sección de filtros y búsqueda arranca **oculta** en cada apertura de Movimientos |
| Botón | Botón de icono **Filtros** (`finance.history.filters`) en la fila superior, en el grupo de acciones a la derecha: web junto a **Nuevo movimiento**; móvil junto al `+`. Nombre accesible **Filtros** / **Filters**, touch ≥ 44, `expanded`/`aria-expanded` |
| Contenido plegable | Todos los controles: categoría, producto, integrante (solo admin) y búsqueda. Al mostrar se ven todos; al ocultar desaparecen todos |
| Filtros activos | Ocultar la sección no limpia filtros ni búsqueda; el historial sigue filtrado y los valores se conservan al reabrir. Si hay filtros/búsqueda activos con la sección cerrada, el botón muestra indicador visual y accesible (`finance.history.filtersActive`, p. ej. **Filtros (activos)**) |
| Accesibilidad | Botón enfocable por teclado, estado expandido expuesto, indicador no dependiente solo del color, sin valores visuales fuera de tokens |

## Review & Acceptance Checklist

- [ ] Probar el modal **Editar categoría** con teclado y lector de pantalla (foco, campos, error y retorno al botón **Editar**)
- [ ] Verificar los botones compactos **Editar**/**Eliminar** con touch ≥ 44 y que eliminar conserva los movimientos visibles
- [ ] Probar con teclado y lector de pantalla las pestañas de Perfil y el badge del icono de Perfil
- [ ] Verificar que `/notifications` y push abren Perfil en **Notificaciones** y que abrir la pestaña no marca leídas
- [ ] Verificar que no existen accesos a notificaciones en Movimientos, Inicio móvil ni barra superior web
- [ ] Verificar que Home (web y móvil) no muestra **Ver familia**, **Editar perfil** ni **Abrir ajustes**, y que esos destinos siguen alcanzables
- [ ] Verificar que el orden de pestañas es **Perfil** y luego **Notificaciones** sin alterar la pestaña inicial
- [ ] Verificar que los filtros arrancan ocultos, se alternan y conservan su valor e indicador de activos al ocultarse
- [ ] Verificar copy es/en y ausencia de valores visuales fuera de tokens