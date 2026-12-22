# Research: Registro de ingresos y gastos por categorías

**Feature**: 004-registro-gastos-ingresos
**Date**: 2026-11-30

## Decisions

### 1. Representación del dinero

- **Decision**: `NUMERIC(12,2)` en PostgreSQL, `Decimal` en Python y `condecimal(max_digits=12,
  decimal_places=2)` en Pydantic. Los montos se serializan como string en JSON. El tipo define el
  signo; el valor siempre es `>= 0`.
- **Rationale**: cumple Constitución III (precisión de dos decimales) y FR-007/FR-008. Evita errores
  de coma flotante en totales y en JavaScript.
- **Alternatives considered**: `float`/`double` (rechazado por precisión); enteros de centavos
  (válido pero obliga a conversiones en toda la API y la UI).

### 2. Período mensual y ventana de gracia

- **Decision**: una nueva setting `APP_TIMEZONE` (por defecto `UTC`) define los límites de período.
  El período es `YYYY-MM`. Un período es editable si:
  1. es el mes corriente, o
  2. es el mes inmediatamente anterior y el día local es `<= 7` y no existe `MonthlyClose` para ese
     período.
- **Rationale**: la Constitución v1.2.0 fija la ventana y el backend debe ser la autoridad. No se
  añade zona horaria a `Family` para no ampliar el modelo fuera de la spec; la zona se configura por
  despliegue.
- **Alternatives considered**: usar la zona del cliente (no confiable); añadir `zona_horaria` a
  `Family` (requiere cambio de modelo/spec); usar UTC puro (más simple pero cierra el mes a destiempo
  para Latam/España).

### 3. Cierre mensual

- **Decision**: `MonthlyClose(family_id, period)` con `UNIQUE(family_id, period)`. El cierre manual
  solo se permite al **admin**, solo sobre el mes anterior y solo durante la gracia. El cierre por
  fecha es implícito (`is_editable` falso a partir del día 8) y no necesita fila.
- **Rationale**: FR-026–FR-029. El cierre manual es idempotente y deja trazabilidad (`closed_by`,
  `closed_at`); el automático no requiere job.
- **Alternatives considered**: marcar cada movimiento como cerrado (costoso e innecesario); cerrar
  también el mes corriente (la spec solo prevé el mes pasado).

### 4. Seed de categorías

- **Decision**: catálogo semilla por tipo, con `seed_key` único por familia. La migración siembra a
  las familias existentes y `family_service.create_family` siembra a las nuevas, dentro de la misma
  transacción.
- **Rationale**: FR-030 y Clarifications ("se aplica también a familias existentes"). `seed_key`
  evita duplicados si la migración se reintenta y permite distinguir semilla de categorías creadas
  por el usuario.
- **Alternatives considered**: seed solo en creación de familia (deja sin catálogo a las familias
  existentes); seed global compartido entre familias (impide editar/eliminar por familia).

### 5. Productos y anti-duplicados

- **Decision**: `Product(category_id, nombre, nombre_normalizado, created_by)`, con
  `UNIQUE(category_id, nombre_normalizado)`. La normalización aplica `unicodedata.normalize("NFKD")`,
  elimina diacríticos, colapsa espacios y pasa a minúsculas. `POST` devuelve `200` con el existente o
  `201` con el nuevo.
- **Rationale**: FR-034–FR-036; prepara la detección de frecuencia futura sin implementarla. Evita
  duplicados por mayúsculas/acentos.
- **Alternatives considered**: texto libre sin catálogo (rompe el filtrado); unicidad exacta por
  string (permite "Leche" y "leche").

### 6. Offline y sincronización

- **Decision**: cola local **solo de altas nuevas**. Cada alta lleva `client_id` (UUID v4 generado en
  el dispositivo). El backend tiene `UNIQUE(family_id, client_id)` y, si recibe un `client_id`
  repetido, devuelve el movimiento existente con `200` en lugar de crear otro.
  - Web: `localStorage` con una lista JSON acotada.
  - Móvil: `@react-native-async-storage/async-storage`.
  - Detección de red: evento `online` en web; `expo-network` en móvil.
- **Rationale**: FR-037–FR-042. El volumen de altas es bajo y no requiere SQLite ni IndexedDB. La
  idempotencia resuelve reintentos y doble envío.
- **Alternatives considered**: IndexedDB/SQLite (más potencia, más complejidad para un MVP);
  sincronización sin `client_id` (duplica al reintentar); permitir editar/borrar offline (fuera de
  alcance y con conflictos costosos).

### 7. Conflictos al sincronizar

- **Decision**: si la categoría ya no existe o está eliminada lógicamente, el backend responde
  `409 {code: "category_not_available", meta: {movement_client_id}}`. El cliente conserva el alta en
  estado `orphan`, crea una notificación local y la muestra en la bandeja; al abrirla, lleva al
  formulario de edición con la categoría vacía. Si la fecha cae en un período ya cerrado, responde
  `409 {code: "period_closed"}` y el cliente pide ajustar fecha o categoría antes de reintentar.
- **Rationale**: FR-040/FR-041 y Clarifications. No se persiste un movimiento inválido ni se pierde
  el dato del usuario.
- **Alternatives considered**: guardar con `category_id = NULL` (rompe la integridad y los reportes);
  descartar el movimiento (pérdida de datos); recrear la categoría (viola la decisión del admin).

### 8. Duplicados de movimiento

- **Decision**: `POST /movements` acepta `allow_duplicate` (default `false`). Si existe un movimiento
  no eliminado con la misma familia, fecha, monto y categoría, responde
  `409 {code: "duplicate_movement", meta: {movement_id}}`. El cliente muestra un diálogo no
  bloqueante y reintenta con `allow_duplicate=true`.
- **Rationale**: FR-014. Funciona igual online y offline, y la decisión final es del usuario.
- **Alternatives considered**: aviso solo en cliente (no confiable y no cubre la cola); bloquear
  duplicados (la spec pide aviso no bloqueante).

### 9. Papelera y deshacer

- **Decision**: borrado lógico con `deleted_at`; los movimientos eliminados se excluyen de totales.
  `POST /movements/{id}/restore` permite restaurar mientras el período siga editable. La UI muestra
  "Deshacer" durante unos segundos, pero la operación es reversible dentro de la ventana.
- **Rationale**: FR-025. Evita pérdida accidental sin introducir un modelo de auditoría complejo.
- **Alternatives considered**: borrado físico (irreversible); papelera ilimitada (fuera de alcance).

### 10. Visibilidad por rol

- **Decision**: el backend filtra por autor para `member` y devuelve aparte `family_totals`
  agregados. El admin recibe todos los movimientos y puede filtrar por `author_user_id`. El
  `summary` devuelve `scope: "own" | "family"` y el desglose correspondiente.
- **Rationale**: Constitución III.1 y FR-019/FR-020/FR-044. La UI no decide visibilidad.
- **Alternatives considered**: filtrar en el cliente (prohibido: el backend es la autoridad).

### 11. Notificaciones y bandeja

- **Decision**: tabla `notifications` para avisos de servidor (cierre de mes). La bandeja del cliente
  mezcla esas notificaciones con las locales (movimientos huérfanos/pendientes). `read_at` marca
  lectura; el badge cuenta no leídas de ambas fuentes.
- **Rationale**: FR-046. Un pendiente offline no puede existir en el servidor todavía; mezclar ambas
  fuentes evita una segunda UX.
- **Alternatives considered**: solo servidor (pierde huérfanos offline); solo local (pierde avisos
  entre dispositivos).

### 12. Push y recordatorios

- **Decision**: `push_tokens` por usuario/dispositivo. `expo-notifications` obtiene el token y lo
  envía a `POST /notifications/push-tokens`. El scheduler envía un push el **día 1** y otro el
  **día 7** de la gracia a las **09:00** de `APP_TIMEZONE`, solo a administradores. El banner in-app
  permanece durante toda la ventana.
- **Rationale**: FR-047 y Clarifications ("banner + push solo a admins"); dos avisos evitan spam y
  cubren el inicio y el cierre de la ventana.
- **Alternatives considered**: push diario (ruido); un solo push el día 1 (fácil de olvidar);
  websockets (innecesario).

### 13. Scheduler

- **Decision**: servicio `scheduler` en `docker-compose.yml` con la misma imagen del backend y
  `python -m app.jobs.scheduler`, usando APScheduler con un job diario. El job es idempotente por
  `(family_id, user_id, type, period)`.
- **Rationale**: evita que múltiples workers de API dupliquen envíos y mantiene la paridad Docker
  exigida por la Constitución II. Un contenedor extra es más simple que añadir Celery/Redis.
- **Alternatives considered**: APScheduler dentro de la API (duplica con varios workers); Celery +
  Redis (infraestructura desproporcionada); `pg_cron` (acopla la lógica al motor).

### 14. Catálogo visual de categorías

- **Decision**: catálogo cerrado de claves de icono Lucide y roles de color semánticos en
  `shared/finance/category-catalog.json`. El backend valida la clave; el frontend la mapea a
  `lucide-react` / `lucide-react-native`. Los colores usan pares `*Container`/`on*Container` de
  `design-tokens/tokens.json`.
- **Rationale**: FR-031 y el playbook (tokens como fuente única). Evita que el admin introduzca
  iconos o colores arbitrarios.
- **Alternatives considered**: icono/color libre (rompe el sistema visual); sin iconos (peor
  reconocimiento en la rejilla).

### 15. Cálculo de totales

- **Decision**: agregación SQL (`SUM` sobre `NUMERIC`) por período, tipo y categoría, excluyendo
  `deleted_at IS NOT NULL`. Los totales se devuelven como strings decimales y el cliente los formatea
  con `Intl.NumberFormat` y la moneda de la familia.
- **Rationale**: FR-015/FR-016/SC-007 y precisión decimal.
- **Alternatives considered**: sumar en el cliente (depende de la página cargada); sumar en Python
  (correcto pero menos eficiente con muchos registros).

### 16. i18n y errores

- **Decision**: nuevas claves `finance.*` y errores en `shared/i18n/es.json`, `shared/i18n/en.json` y
  `shared/errors/error-keys.json`; se regeneran los artefactos con
  `node scripts/generate-shared.mjs`. Los errores nuevos usan `detail` como objeto
  `{code, message, meta}` y se mantiene compatibilidad con `detail` string.
- **Rationale**: proceso vigente de la spec 002 y FR-050. Permite traducir en render y distinguir
  conflictos.
- **Alternatives considered**: hardcodear textos en componentes (prohibido); cambiar el envelope
  global de errores (rompe clientes existentes).

### 17. Testing

- **Decision**: `pytest` para dominio/API, Jest + RTL + `jest-axe` para web, Jest + RNTL para móvil y
  Playwright para e2e web. La cola offline se prueba con reloj/fetch simulados y reintentos.
- **Rationale**: reutiliza la infraestructura de pruebas existente y cubre los SC.
- **Alternatives considered**: solo e2e (lento y frágil); solo unitarias (no cubren permisos ni
  ventana temporal).

## Enmienda 2026-12-17 — Wizard de movimiento y feedback sonoro

### 18. Un solo wizard de 3 pasos para alta y edición

- **Decision**: `MovementForm` pasa a orquestador con `step: 1 | 2 | 3` en estado local, sin ruta ni
  query param por paso. Web y móvil usan el mismo asistente y el mismo orden: (1) Categorías,
  (2) Fecha, producto y descripción, (3) Monto. En edición el asistente arranca en el paso 1 con la
  categoría actual preseleccionada y **Continuar** habilitado, para revisar o corregir sin re-elegir.
- **Rationale**: FR-002/FR-053 piden un único asistente en ambas plataformas y para alta y edición. Un
  solo componente evita dos flujos que se desincronicen y conserva el aviso de duplicado, la cola
  offline y la idempotencia ya existentes. El estado local basta porque el registro no necesita
  sobrevivir a una recarga (a diferencia del wizard de familia de la spec 003).
- **Alternatives considered**: asistentes separados de alta y edición (duplicación y deriva de copy);
  una ruta por paso con URL (no hay requisito de enlace profundo y complica el flujo de huérfanos
  `?orphan=`); acordeón en una sola página (no cumple el orden y el avance explícitos de la spec).

### 19. Navegación y validación por paso

- **Decision**: en el paso 1, tocar una categoría la selecciona y avanza automáticamente; cambiar de
  pestaña Gastos/Ingresos limpia la categoría y no avanza. En el paso 2 la acción primaria es
  **Continuar** (valida fecha no futura y categoría presente) y **Atrás** vuelve sin perder valores. En
  el paso 3 solo se guarda desde el teclado. Cada paso tiene una única acción primaria; el paso 1 no
  muestra botón primario porque la acción es la propia categoría.
- **Rationale**: FR-003/FR-004; reduce toques (SC-001) y coloca cada error en el paso que lo origina.
- **Alternatives considered**: avanzar con doble toque (acción oculta y no accesible); avanzar solo con
  un botón **Continuar** también en el paso 1 (un toque extra sin beneficio); validar todo al guardar
  (feedback tardío y salto de paso confuso).

### 20. Descripción multilínea plegada por defecto

- **Decision**: la descripción ocupa el tercer lugar del paso 2 y es un área de texto multilínea
  plegada por defecto, también al editar un movimiento que ya tiene texto. Un control con flecha la
  despliega y la pliega, expone `aria-expanded`/`accessibilityState.expanded`, y el texto existente se
  conserva y se envía aunque permanezca plegada.
- **Rationale**: FR-011. Mantiene el paso 2 corto (fecha y producto son los campos frecuentes) sin
  perder el dato ya escrito ni obligar a desplegar para guardar.
- **Alternatives considered**: mostrar siempre el área de texto (más peso visual y scroll); plegarla
  solo en alta (inconsistente entre alta y edición); descartar el texto al plegar (pérdida de datos).

### 21. Guardado con `=`, `✓` y sonido de confirmación

- **Decision**: el botón de acción del teclado alterna `=` (resuelve la operación pendiente) y `✓`
  (guarda). Se elimina el botón de guardar separado en web y móvil. El sonido de confirmación suena
  solo tras un guardado correcto: `201`/`200` en línea o alta encolada sin conexión (que la interfaz
  presenta como guardado local). No suena en error de validación, error de red no encolado ni al
  mostrar el aviso de duplicado; sí cuando el usuario confirma **Guardar igual** y la operación se
  completa.
- **Rationale**: FR-005/FR-013/FR-054 y SC-001. El teclado ya conoce el estado de la operación, así que
  un botón aparte duplicaba la acción primaria. Encolar sin conexión es un éxito local explícito, por
  lo que el feedback sonoro debe ser coherente con el mensaje que ve la persona.
- **Alternatives considered**: mantener el botón inferior de guardado (dos acciones primarias y más
  toques); sonar solo en línea (el alta offline quedaría muda aunque se confirme el guardado); sonar
  al mostrar el duplicado (castigaría una acción válida que aún no se ha completado).

### 22. Sonidos con `expo-audio` y respeto del modo silencio

- **Decision**: `expo-audio` (recomendada `~58.0.12`) con dos assets cortos y distintos
  (`assets/sounds/add.wav`, `assets/sounds/confirm.wav`). `lib/finance/sounds.ts` expone
  `playAddSound()` y `playConfirmSound()`: no-op en web, si `AppState.currentState !== "active"` o si
  el audio falla (error tragado). Configuración única:
  `setAudioModeAsync({ playsInSilentMode: false, shouldPlayInBackground: false, interruptionMode: "mixWithOthers" })`.
- **Rationale**: la documentación de `expo-audio` indica que `playsInSilentMode: false` suprime la
  reproducción con el móvil en silencio (iOS) y con el timbre en silencio o vibración (Android), que es
  exactamente FR-054. `shouldPlayInBackground: false` y la guarda de `AppState` cubren "solo en primer
  plano"; `mixWithOthers` evita cortar la música del usuario con un efecto de 100 ms. Un fallo de audio
  nunca debe romper la navegación ni el guardado.
- **Alternatives considered**: `expo-av` (reemplazada por `expo-audio` en el SDK 58);
  `expo-haptics` (no es sonido); Web Audio / `react-native-audio-api` (más potencia de la necesaria y
  sin la semántica de sesión de audio que resuelve el modo silencio); sonidos remotos (latencia y
  dependencia de red).

### 23. Botón `+` móvil relleno y accesible

- **Decision**: se añade la variante `filled` a `IconButton` (móvil) y Movimientos la usa para el `+`:
  círculo (`shape.full`), fondo `colors.primary`, icono `Plus` en `colors.onPrimary`,
  `touchTarget.min` (48 ≥ 44) y etiqueta accesible `finance.history.register` =
  **Registrar movimiento** / **Record movement**. Conserva su posición en el encabezado del historial.
- **Rationale**: FR-053. Reutiliza el componente `ui` en vez de un botón ad hoc, mantiene los tokens
  como fuente única y conserva el nombre accesible que ya usaban las pruebas.
- **Alternatives considered**: un `Pressable` local solo en la pantalla (duplica estilos y estados);
  mantener el `IconButton` de texto (no cumple el relleno circular pedido); un `FAB` flotante nuevo
  (cambia la jerarquía y la posición que la spec manda conservar).

## Enmienda 2026-12-18 — Carga rápida del wizard

### 24. Contexto de finanzas stale-while-revalidate por usuario

- **Decision**: `lib/finance/context.ts` en web y móvil expone `peekFamily`/`peekCategories` (memoria y
  luego `localStorage`/`AsyncStorage`) y `refreshFamily`/`refreshCategories` (API, memoria y caché). Las
  peticiones en vuelo se comparten por `user.id` con un `Map`, de modo que historial y wizard no
  duplican `GET /family` ni `GET /categories`. `invalidateCategories` incrementa la versión, borra la
  memoria y llama a `clearCategoriesCache`; si una petición antigua termina después, no repuebla la
  caché. `resetFinanceContextForTests` limpia los mapas entre pruebas.
- **Rationale**: FR-055/SC-011. La latencia percibida del primer paso dependía de dos viajes en serie
  (familia → categorías) y de una petición por pestaña; mostrar caché mientras se revalida elimina el
  bloqueo sin romper el contrato ni la autoridad del backend. Aislar por `user.id` evita fugas entre
  cuentas en un mismo dispositivo.
- **Alternatives considered**: caché global sin usuario (riesgo de datos de otra cuenta); revalidar
  solo al montar sin deduplicar (el historial y el wizard duplican peticiones); confiar en la caché sin
  revalidar (catálogo obsoleto); descartar la respuesta en vuelo con un flag booleano (una segunda
  mutación podría quedar pisada; la versión lo evita).

### 25. Arranque en paralelo y catálogo completo una vez

- **Decision**: la pantalla de alta lanza familia y catálogo en paralelo (`Promise.all`/llamadas
  concurrentes) y pinta el paso 1 con lo cacheado. En móvil `MovementForm` llama a `listCategories()`
  sin `tipo` y filtra las pestañas Gastos/Ingresos en cliente; cambiar de pestaña no solicita de nuevo.
  La lista de Movimientos web usa `router.prefetch("/movements/new")` y calienta el contexto; la
  pestaña móvil usa el mismo contexto. Ante error, se conserva lo cacheado salvo `401`/`403`, que sigue
  el flujo de sesión.
- **Rationale**: FR-003/FR-055 y plan `Performance Goals`. Reduce la apertura a ≤ 2 peticiones
  paralelas compartidas y elimina el viaje extra al tocar Ingresos.
- **Alternatives considered**: pedir categorías por `tipo` en cada pestaña (consistente con la API pero
  más lento y con parpadeo); esperar `getFamily` antes de pedir categorías (cascada original);
  precargar datos en el servidor de Next (mayor complejidad y no sirve a la app móvil).

### 26. Invalidación del catálogo tras mutaciones

- **Decision**: `CategoryManager`/`MovementForm` de web y móvil llaman a `invalidateCategories(userId)`
  después de crear, editar o eliminar lógicamente una categoría; la caché de familia no se invalida.
  La siguiente apertura
  del wizard revalida con `GET /categories`.
- **Rationale**: FR-055 y US4. Sin invalidación, el wizard podría ofrecer una categoría recién
  eliminada o no mostrar la nueva durante el resto de la sesión.
- **Alternatives considered**: actualizar la caché local con la respuesta de la mutación (más complejo
  para eliminar/editar y fácil de desincronizar con productos); TTL corto (sigue mostrando datos
  obsoletos tras la mutación).

### 27. Medición y verificación

- **Decision**: las pruebas Jest de web y móvil verifican el render inmediato con categorías cacheadas
  y que alternar Gastos/Ingresos no repite `listCategories`; el contexto se reinicia en `beforeEach`.
  La medición se ejecutó con Playwright en web y con el export web de la app móvil como proxy
  (`performance.mark` en ambos) y se registró en `quickstart.md` (escenario 11). La medición del
  binario nativo con Maestro/`adb` queda pendiente de un dispositivo o emulador operativo; en este
  entorno no están disponibles.
- **Rationale**: FR-055/SC-011 y la instrucción de medir antes de optimizar; no se inventan cifras sin
  instrumento.
- **Alternatives considered**: declarar la mejora solo por inspección del código (no verificable);
  añadir una librería de métricas nueva (fuera de alcance y sin dispositivo donde medirla).

## Enmienda 2026-12-18 — Copy Atrás y cancelar con X

### 28. Copy «Atrás» acotado al wizard

- **Decision**: se añade `finance.new.back` («Atrás» / «Back») en `shared/i18n/{es,en}.json` y se usa
  en los botones de retroceso de los pasos 2 y 3 del wizard. `common.back` sigue siendo «Volver» en el
  resto de la app.
- **Rationale**: FR-056 y la clarificación de que el cambio es solo del wizard. Evita alterar el copy
  de onboarding, ajustes, detalle de movimiento y otras pantallas que reutilizan `common.back`.
- **Alternatives considered**: cambiar `common.back` globalmente (propaga el cambio fuera de alcance);
  hardcodear «Atrás» en los componentes (rompe i18n y la paridad es/en); reutilizar un texto del
  backend (no es copy del servidor).

### 29. Botón X de cancelar en el encabezado del wizard

- **Decision**: el wizard envuelve el `Stepper` y un botón icono `X` en una fila superior alineada a
  la derecha, visible en los pasos 1, 2 y 3. El botón invoca `onCancel` de inmediato, sin confirmación,
  tiene nombre accesible `common.cancel` (**Cancelar** / **Cancel**), foco visible y touch ≥ 44; se
  deshabilita mientras `saving`. Se retira el botón **Cancelar** inferior del paso 1 en web y móvil.
- **Rationale**: FR-057 y las clarificaciones de producto: cancelar desde cualquier paso con un único
  control, descartando el borrador local como hacía el Cancelar existente. Reutiliza el icono `X` de
  Lucide y los componentes/tokens existentes, sin añadir un diálogo ni estado nuevo.
- **Alternatives considered**: mantener ambos botones de cancelar (dos controles para la misma acción
  y ruido en el paso 1); pedir confirmación (la spec resolvió descarte inmediato y el borrador no
  persiste); poner la X en el header de `Page` (quedaría fuera del wizard y no sería visible en todos
  los pasos ni en editores con su propio header); usar un enlace de texto «Cancelar» (no cumple la X
  superior derecha).

## Enmienda 2026-12-18 y 2026-12-21 — Categorías en el wizard, alta/Ajustes y gestión en filas

### 30. Retiro de la categoría «Otros»

- **Decision**: se eliminan `other_expense` y `other_income` de la semilla (`category_seed.py`,
  `shared/finance/category-catalog.json`). La migración
  `alembic/versions/012_archive_other_categories.py` marca `archived_at = now()` en las categorías
  existentes con esos `seed_key` si aún no lo están (eliminación lógica), sin borrar filas ni
  movimientos. Las familias nuevas ya no reciben «Otros»; los movimientos históricos conservan su
  `category_id`, nombre y totales.
- **Rationale**: FR-030/FR-033 y la clarificación de producto. La eliminación lógica conserva la
  integridad histórica y evita que «Otros» siga apareciendo como categoría activa muerta.
- **Alternatives considered**: borrar la categoría (rompe FK/histórico y viola FR-033); ocultarla solo
  en la UI (sigue activa en filtros y catálogo, inconsistente); mantenerla y añadir un botón de alta
  extra (contradice la retirada de «Otros»).

### 31. Paso 1: tarjetas de dos líneas y botones al final

- **Decision**: la cuadrícula del paso 1 contiene solo tarjetas de categoría. Cada tarjeta tiene
  exactamente dos líneas centradas: icono en la línea 1 y nombre en la línea 2; el nombre se trunca con
  elipsis en esa línea y conserva el nombre completo accesible (`title` en web,
  `accessibilityLabel` en móvil). No hay tarjeta **Nueva categoría** ni «Otros» dentro de la rejilla.
  Al final del listado, fuera de la rejilla y solo para administradores cuando no es `readOnly`, se
  muestran dos botones separados: **Nueva categoría** (icono `Plus`) y **Ajustes** (icono `Settings`).
- **Rationale**: FR-003/FR-058/FR-059/SC-012. Separa la acción de alta de la gestión, evita una casilla
  de acción mezclada con categorías y da un layout uniforme en tarjetas estrechas sin perder el nombre
  accesible.
- **Alternatives considered**: mantener **Nueva categoría** como tarjeta de la cuadrícula (rechazado
  por la clarificación del 2026-12-21); icono + nombre en una sola línea (sustituido por tarjetas de dos
  líneas); botones dentro de la rejilla (se confunden con categorías y complican el foco/lectura).

### 32. Movimientos sin acceso al gestor «Categorías»

- **Decision**: se retira el botón **Categorías** de la cabecera web y el enlace equivalente móvil de
  la pantalla Movimientos. Se conservan el filtro por categoría (Select en web, chips en móvil) y el
  filtro por producto (FR-017/FR-036). La ruta `/movements/categories` sigue existiendo para enlaces
  directos y para mostrar la explicación `adminOnly` a un miembro; para admin reutiliza el listado de
  **Ajustes**.
- **Rationale**: FR-058 y la clarificación de producto; preserva el filtrado del historial y permite
  enlaces existentes.
- **Alternatives considered**: quitar también el filtro (contradice FR-017); mantener el botón
  (contradice la petición); eliminar la ruta (rompe enlaces y la explicación de permisos).

### 33. Pantalla «Nueva categoría» dentro del wizard

- **Decision**: pulsar **Nueva categoría** abre un `Dialog`/`Modal` dentro del wizard (sin navegar ni
  desmontar `MovementForm`) con dos secciones: tipo de movimiento (Gastos/Ingresos, inicializado en el
  tipo activo) y tarjeta de **Nombre, Icono y Color** con Guardar/Cancelar. No muestra listado de
  categorías ni acciones de editar/eliminar/archivar ni un segundo botón de alta. Al guardar:
  `POST /categories` con el tipo elegido, `invalidateCategories(userId)`, refresco del catálogo, cierre
  de la pantalla y vuelta al paso 1 conservando borrador y tipo activo del wizard; la categoría creada
  queda disponible y seleccionable en su tipo. Cancelar/cerrar vuelve al paso 1 sin cambios.
- **Rationale**: FR-059/SC-012. Mantiene el contexto del wizard (especialmente en edición), evita
  mezclar alta con gestión y reutiliza el formulario, backend y tokens existentes sin nuevos endpoints.
- **Alternatives considered**: diálogo único con listado y alta (el usuario pidió separar el listado en
  **Ajustes**); navegar a `/movements/categories` (pierde borrador y paso); auto-seleccionar la categoría
  recién creada (la spec solo exige que quede seleccionable y preserva el borrador/tipo).

### 34. Pantalla «Ajustes» dentro del wizard y filas de categoría

- **Decision**: pulsar **Ajustes** abre una pantalla dentro del wizard con la sección de tipo de
  movimiento (inicializada en el tipo activo) y el listado de categorías activas de ese tipo. Cada
  categoría ocupa una sola fila: icono a la izquierda; bloque central de dos líneas (línea 1 título,
  línea 2 cantidad de productos desde `product_count`); al final, botones compactos de icono para
  **Editar** (`Pencil`) y **Eliminar** (`Trash2`), con etiquetas accesibles, touch ≥ 44 y foco visible
  (actualizado el 2026-12-22: ver R49–R52). No muestra **Archivar** ni **Nueva categoría** ni insignias
  que añadan líneas. Editar abre un modal con nombre, icono y color y guarda con
  `PATCH /categories/{id}`; eliminar pide confirmación nombrando la categoría y llama al borrado lógico
  (los movimientos siguen visibles en Movimientos y en los totales). Al cerrar se vuelve al paso 1 con
  borrador y tipo activos intactos.
- **Rationale**: FR-031/FR-033/FR-059/SC-012. Ofrece una gestión compacta, escaneable y accesible en
  web y móvil, y reutiliza el `product_count` ya presente en `GET /categories` sin cambios de API.
- **Alternatives considered**: lista con botones de texto y badges (más alto y ruidoso, no cumple la
  fila compacta); abrir editar/eliminar en diálogos anidados (complica teclado/foco dentro del
  wizard); mostrar categorías eliminadas en ajustes (el usuario pidió que dejen de aparecer).

### 35. «Eliminar» reemplaza a «Archivar» sin cambios de API

- **Decision**: se retira la acción y el copy **Archivar** de la UI. El botón **Eliminar** de cada fila
  de **Ajustes** ejecuta una eliminación lógica mediante el endpoint existente
  `POST /categories/{id}/archive`, que marca `archived_at`, conserva la fila y los movimientos
  históricos (nombre y totales) y hace que la categoría deje de ofrecerse en el wizard y de aparecer en
  **Ajustes**. La confirmación nombra la categoría y explica que el histórico se conserva. La UI carga
  por defecto solo categorías activas (o filtra `archived_at === null`) y no hay endpoint, columna ni
  migración nuevos.
- **Rationale**: FR-031/FR-033/FR-059; la spec define **Eliminar** como borrado lógico y pide quitar
  **Archivar** como acción separada. Reutilizar el endpoint evita cambios de contrato y riesgos de
  despliegue, manteniendo la autoridad de permisos en el backend. Actualizado el 2026-12-22: los
  movimientos de la categoría no se archivan ni ocultan; siguen visibles en Movimientos y en los totales
  con su nombre histórico (R51).
- **Alternatives considered**: añadir `DELETE /categories/{id}` físico (rompe histórico y viola
  FR-033); añadir otro endpoint de borrado lógico duplicado (contrato y backend innecesarios); mantener
  **Archivar** oculto o como alias (contradice la UI solicitada).

### 36. Pantallas de categoría en pantalla pequeña y con teclado

- **Decision**: `CategoryManagerDialog` admite los modos `create` y `settings` y usa el mismo contenedor
  seguro de `Dialog`: en web altura máxima de la ventana y scroll vertical; en móvil
  `KeyboardAvoidingView` (padding en iOS), panel acotado con `useWindowDimensions` y cuerpo `ScrollView`
  con `keyboardShouldPersistTaps="handled"` y `keyboardDismissMode="on-drag"`, manteniendo título y
  cierre fuera del scroll. En alta deben alcanzarse tipo, nombre, icono, color y guardar; en **Ajustes**
  tipo, filas y acciones.
- **Rationale**: FR-059/SC-012. Evita que el teclado o una pantalla pequeña oculten el formulario o la
  lista; se conserva la corrección previa del `Dialog` móvil y se prueba en ambas pantallas.
- **Alternatives considered**: pantallas sin scroll (contenido cortado); navegación a rutas aparte
  (pierde borrador); quitar el encabezado fijo del diálogo (se pierde el cierre accesible).

### 37. Estado, caché y permisos

- **Decision**: `MovementForm` mantiene `categoryScreen` (`create`/`settings`/`null`),
  `categoryScreenTipo` local y `categories`; abrir/cerrar o cambiar el tipo dentro de una pantalla no
  cambia el `tipo` ni el `step` del wizard ni su borrador. Crear, editar o eliminar lógicamente
  invalida la caché de categorías del usuario (`invalidateCategories`) y refresca la cuadrícula; el
  alta no repite `GET /categories` al alternar pestañas. Los botones y pantallas solo se ofrecen a
  administradores; el miembro no los ve y la ruta directa muestra `adminOnly`; el backend mantiene
  `403 admin_only`.
- **Rationale**: FR-055/FR-058/FR-059/SC-012. Conserva el estado del movimiento y la caché coherente;
  evita acciones de gestión para miembros.
- **Alternatives considered**: estado global de categorías (más superficie y riesgo de perder borrador);
  recargar toda la pantalla tras cada mutación (parpadeo y pérdida de foco); mostrar botones
  deshabilitados a miembros (no cumple «no ve acciones de gestión»).

### 38. Copy, accesibilidad y tokens

- **Decision**: se añaden claves i18n es/en para **Ajustes** (`finance.categories.settings`),
  **Editar** (`finance.categories.edit`), título del modal (`finance.categories.editTitle`),
  **Eliminar** (`finance.categories.delete`), confirmación de borrado lógico con nombre y conservación
  del histórico (`finance.categories.deleteConfirm`) y cantidad de productos
  (`finance.categories.productCount`, incluyendo cero/plural); se retiran del uso UI `rename`,
  `archive`, `archived`, `archiveConfirm` y `seedBadge`. Las tarjetas y filas usan truncado con nombre
  completo accesible, iconos decorativos con `aria-hidden` y botones de icono con
  `aria-label`/`accessibilityLabel`. Se usan exclusivamente tokens y componentes existentes; el
  encabezado de cada pantalla recibe foco al abrir y los estados usan live regions. Actualizado el
  2026-12-22 con R49–R52.
- **Rationale**: FR-003/FR-059/SC-012, accesibilidad AA y sistema visual único. Evita jerga de modelo y
  mantiene etiquetas claras para acciones sin texto visible.
- **Alternatives considered**: dejar copy «Archivar» en inglés/es (contradice la acción pedida); iconos
  sin etiqueta accesible (inaccesible); tamaños/colores ad hoc (rompe tokens).

### 39. Verificación de las enmiendas

- **Decision**: pruebas de backend para semilla sin «Otros», migración 012 idempotente y conservación
  de movimientos/totales; pruebas web y móvil para permisos, botones al final, ausencia de tarjeta
  **Nueva categoría** y de «Otros» en la rejilla, tarjetas de dos líneas centradas con truncado y
  nombre completo accesible, pantalla de alta sin listado ni acciones de gestión, **Ajustes** con filas
  de una fila (icono + título/productos en dos líneas + iconos compactos editar/eliminar), eliminación lógica
  sin **Archivar**, borrador/tipo intactos, errores con reintento y `Dialog` desplazable con teclado
  abierto; e2e web actualizado y `jest-axe`; `check-shared`, `check-ui`, `check-contrast`, `lint`,
  `typecheck`, suites y e2e.
- **Rationale**: FR-003/FR-030/FR-031/FR-033/FR-058/FR-059/SC-012; cubre migración, permisos, layout,
  borrado lógico y regresiones de accesibilidad.
- **Alternatives considered**: probar solo componentes (no detecta pérdida de borrador, permisos ni
  navegación); omitir migración o e2e (riesgo en familias existentes y en la pantalla real).

### 40. Alternativas de arquitectura de pantallas descartadas

- **Decision**: se mantiene un único `CategoryManagerDialog` con dos modos dentro del wizard y se
  reutilizan `CategoryManager` (formulario y listado) y `CategoryGrid`; no se añaden rutas ni paquetes.
  El contenedor se monta solo mientras la pantalla está abierta para inicializar el tipo activo y
  desmontar el estado local al cerrar, sin desmontar `MovementForm`.
- **Rationale**: FR-059/SC-012; menor superficie, paridad web/móvil y conservación del borrador.
- **Alternatives considered**: dos componentes contenedores independientes duplicando el diálogo (más
  código y riesgo de divergencia); una ruta dedicada para alta/ajustes (pierde el borrador y complica
  la vuelta al paso 1); reutilizar el diálogo único anterior con listado y alta mezclados (rechazado
  por la clarificación 2026-12-21).

## Open Questions Resolved

No quedan `NEEDS CLARIFICATION`: las decisiones de producto se resolvieron en la spec y las técnicas
en este documento. La enmienda 2026-12-17 no abre incógnitas: el wizard y los sonidos se resolvieron en
R18–R23 y en `contracts/movement-wizard.md`, sin afectar al backend ni al contrato de API. La enmienda
2026-12-18 tampoco: la caché y el arranque paralelo se resuelven en R24–R27 y en
`contracts/movement-wizard.md` §10, sin cambios de API; la medición en dispositivo se registra como
verificación pendiente. La ampliación de copy Atrás y cancelación con X se resuelve en R28–R29 y en
`contracts/movement-wizard.md` §1–§3/§9, sin cambios de backend, API, datos ni tokens. Las enmiendas de
categorías en el wizard (2026-12-18) y de tarjetas de dos líneas, alta/Ajustes separados y gestión en
filas (2026-12-21) se resuelven en R30–R40, `data-model.md` (estados de UI y migración 012) y
`contracts/movement-wizard.md` §1–§2/§9/§11–§12; el backend solo cambia semilla/migración, sin nuevos
endpoints ni cambios de API.

## Enmienda 2026-12-22 — Filtros plegables y notificaciones en Perfil

### 41. Sección plegable de filtros y búsqueda en Movimientos

- **Decision**: en Movimientos (web y móvil) todos los controles de filtrado y búsqueda —categoría,
  producto, integrante (solo admin) y búsqueda— viven en una sección plegable que arranca oculta. El
  botón de icono **Filtros** (`SliderHorizontal`/icono existente permitido) se coloca en la fila
  superior, en el grupo de acciones a la derecha (web junto a **Nuevo movimiento**; móvil junto al `+`),
  con nombre accesible **Filtros** / **Filters**, touch ≥ 44 y estado `expanded`/`aria-expanded`. Al
  pulsarlo muestra u oculta la sección completa; ocultarla no limpia los valores aplicados. Si hay
  filtros o búsqueda activos con la sección cerrada, el botón muestra un indicador visual y accesible
  (`finance.history.filtersActive`: punto/contador y etiqueta **Filtros (activos)** o equivalente).
- **Rationale**: FR-060 y SC-013; reduce ruido en la pantalla de historial sin perder el filtrado
  aplicado ni la paridad web/móvil. Es estado local de UI, sin cambios de API.
- **Alternatives considered**: ocultar solo algunos filtros (contradice la clarificación); limpiar
  filtros al ocultar (el historial dejaría de reflejar lo elegido); botón con texto (el usuario pidió
  botón de icono en el grupo de acciones).

### 42. Notificaciones únicamente en la pestaña Notificaciones de Perfil

- **Decision**: la pantalla **Perfil** (web y móvil) conserva arriba el bloque de identidad —avatar,
  nombre, email y rol— y debajo muestra dos pestañas en orden **Perfil** y **Notificaciones**, con
  estado seleccionado accesible. **Notificaciones** aloja la bandeja completa existente: contador de no
  leídas, avisos de cierre de mes y pendientes/huérfanos locales, acciones sobre cada aviso y **Marcar
  todas como leídas**. **Perfil** aloja los botones actuales **Editar perfil**, **Editar avatar**,
  **Ajustes** y **Cerrar sesión**. Movimientos (web y móvil) deja de mostrar sección o acceso a
  notificaciones; se retiran la fila **Notificaciones** de Inicio móvil y la campana
  (`NotificationBell`) de la barra superior web. No se añaden endpoints: la bandeja sigue consumiendo
  las notificaciones del servidor y la cola offline local.
- **Rationale**: FR-046/FR-061/SC-014; un único punto de entrada coherente en ambas plataformas,
  reutilizando componentes y consultas existentes.
- **Alternatives considered**: mantener la campana web o la fila móvil (accesos duplicados); mover solo
  la lista y dejar acciones fuera (incompleto); crear una ruta nueva de notificaciones (más superficie
  y rompe enlaces existentes).

### 43. Contador de no leídas en el icono de Perfil

- **Decision**: el icono de **Perfil** de la navegación web (sidebar, rail y bottom) y de la pestaña
  `profile` móvil muestra un badge numérico cuando el total de no leídas es mayor que cero. El total es
  `no leídas del servidor + avisos locales pendientes de la cola offline + huérfanos`, la misma fuente
  que la bandeja de Perfil. El número disminuye al marcar avisos como leídos (individual o **Marcar
  todas como leídas**) y desaparece al llegar a cero (sin mostrar `0`). El badge expone nombre accesible
  con la cantidad (p. ej. «Perfil, 3 notificaciones sin leer») y no depende solo del color. Si la
  consulta falla, la navegación y Perfil siguen operativos y el icono no muestra número.
- **Rationale**: FR-046/SC-014; el usuario ve el pendiente desde cualquier pantalla sin duplicar una
  campana y sin cambios de contrato con el backend.
- **Alternatives considered**: contar solo notificaciones del servidor (ignora la cola offline
  pendiente); mostrar un punto sin número (contradice el contador numérico pedido); mantener la campana
  web (duplica el acceso).

### 44. Pestaña inicial de Perfil y llegada desde `/notifications` o push

- **Decision**: el orden visual de las pestañas es **Perfil** y luego **Notificaciones**, pero al abrir
  Perfil sin destino explícito se selecciona **Notificaciones** si hay no leídas (incluidos avisos
  locales pendientes) y **Perfil** si no hay ninguna. La ruta `/notifications` (web y
  móvil) y el toque en una notificación push —también los avisos de movimiento— abren Perfil con la
  pestaña **Notificaciones** activa; la ruta antigua redirige o renderiza Perfil con esa pestaña. Los
  avisos huérfanos/pendientes conservan desde la bandeja su acción de abrir la edición del movimiento.
- **Rationale**: FR-046/SC-014; conserva enlaces y notificaciones existentes sin mantener pantallas
  duplicadas.
- **Alternatives considered**: abrir siempre **Perfil** (oculta avisos pendientes al llegar desde un
  push); abrir siempre **Notificaciones** (ignora el estado sin pendientes); mantener una pantalla
  `/notifications` separada (duplica la UI y contradice el acceso único).

### 45. Marcado manual al abrir la pestaña

- **Decision**: abrir la pestaña **Notificaciones** no dispara `markRead` ni `markAllRead`; el contador
  no cambia por el simple hecho de mostrarla. El marcado sigue siendo manual: al abrir un aviso o con
  **Marcar todas como leídas**. Tras marcar, el badge del icono de Perfil se actualiza desde la misma
  fuente reactiva.
- **Rationale**: FR-046 y clarificación 2026-12-22; evita perder avisos no leídos por entrar a Perfil y
  mantiene el comportamiento actual de la bandeja.
- **Alternatives considered**: marcar todo como leído al mostrar la pestaña (cambia el contador sin
  acción del usuario); marcar tras un retraso (comportamiento implícito difícil de probar).

### 46. Verificación y accesibilidad de la enmienda

- **Decision**: pruebas de web (Jest/RTL + `jest-axe` + e2e) y móvil (Jest/RNTL) para: filtros ocultos
  por defecto, alternancia, indicador de filtros activos y valores conservados al ocultar; ausencia de
  notificaciones en Movimientos, Inicio móvil y `TopAppBar` web; Perfil con identidad y pestañas en
  orden **Perfil** / **Notificaciones**; pestaña inicial según no leídas; `/notifications` y push abren
  **Notificaciones**; abrir la pestaña no marca leídas; badge numérico accesible que baja al marcar y
  desaparece en cero; estado offline con pendientes locales; ausencia de los botones **Ver familia**,
  **Editar perfil** y **Abrir ajustes** en Home web/móvil. Guardas `check-shared`, `check-ui`,
  `check-contrast`, `lint`, `typecheck` y suites/e2e.
- **Rationale**: FR-043/FR-046/FR-060/FR-061 y SC-013/SC-014/SC-015; cubre paridad, navegación,
  accesibilidad y regresiones.
- **Alternatives considered**: probar solo componentes (no detecta rutas/push ni ausencia de accesos
  antiguos); omitir estado offline (el contador perdería avisos locales).

### 47. Botones retirados de Home

- **Decision**: en Home (web y móvil) se retiran los botones **Ver familia**, **Editar perfil** y
  **Abrir ajustes** (`dashboard.membersCta`, `dashboard.profileCta`, `dashboard.settingsCta`) junto con
  sus `router.push` a `/family/members`, `/profile/edit` y `/settings`. Se conservan la tarjeta de
  familia, el checklist (incluido su CTA **Invitar integrante** cuando hay invitación pendiente y es
  admin), el resumen financiero y la navegación principal; familia, perfil y ajustes siguen accesibles
  desde la navegación y la pestaña **Perfil**.
- **Rationale**: FR-043/SC-015 y clarificación 2026-12-22; Home queda como resumen y checklist, sin
  atajos duplicados, en paridad web/móvil.
- **Alternatives considered**: retirarlos solo en móvil (rompe paridad y contradice la clarificación);
  retirar también el CTA de invitación del checklist (no es uno de los tres botones pedidos y forma
  parte del onboarding); sustituirlos por otros enlaces (duplicaría navegación existente).

### 48. Orden de pestañas de Perfil sin cambiar la pestaña inicial

- **Decision**: las pestañas de **Perfil** se renderizan primero **Perfil** y luego **Notificaciones**,
  en web y móvil. La pestaña inicial no cambia: sin destino explícito es **Notificaciones** si hay no
  leídas (servidor + pendientes locales) y **Perfil** si no hay ninguna; `/notifications` y push siguen
  abriendo **Notificaciones**.
- **Rationale**: clarificación 2026-12-22 y FR-061/SC-014; mantiene el acceso rápido a avisos
  pendientes sin perder el orden solicitado.
- **Alternatives considered**: seleccionar siempre **Perfil** al abrir (habría ocultado avisos
  pendientes y contradicho la clarificación, que pidió solo cambiar el orden); cambiar el orden solo en
  una plataforma (rompe paridad).

### 49. Edición de categoría en modal con nombre, icono y color

- **Decision**: el botón **Editar** de cada fila de **Ajustes** abre un modal (`Dialog` existente) en
  web y móvil titulado **Editar categoría** con los valores actuales de nombre, icono y color. Guardar
  valida los mismos límites del backend (nombre no vacío, icono/color del catálogo cerrado), llama a
  `PATCH /categories/{id}` con `{ nombre, icono, color_rol }`, invalida la caché y actualiza la fila y
  la cuadrícula sin alterar movimientos; cancelar/cerrar no llama a la API. El modal atrapa el foco en
  web, devuelve el foco al botón **Editar** al cerrar y muestra el error con **Reintentar** dentro del
  modal sin cerrarlo.
- **Rationale**: FR-031/FR-059/SC-012 y clarificación 2026-12-22; permite editar los tres atributos de
  la categoría con el backend existente y sin perder el borrador del wizard.
- **Alternatives considered**: mantener la edición inline solo de nombre (no cumple el modal ni la
  edición de icono/color); navegar a otra ruta (pierde borrador y tipo activo); crear un endpoint nuevo
  (innecesario: `CategoryUpdate` ya admite los tres campos).

### 50. Botones compactos de Editar y Eliminar en Ajustes

- **Decision**: los dos botones de acción de cada fila se reducen visualmente a un contenedor circular
  de 32 (`spacing[8]`) con icono de 18 (`iconSize.sm`), sin texto visible, dentro de un área táctil de
  48 (`touchTarget.min`/`min-h-12 min-w-12`) para cumplir el mínimo de 44 sin solaparse. Mantienen
  nombre accesible **Editar**/**Eliminar** (`aria-label`/`accessibilityLabel`), foco visible, estados
  deshabilitado/cargando y contraste por tokens.
- **Rationale**: FR-059/SC-012 y petición 2026-12-22; reduce el peso visual de la fila sin sacrificar
  accesibilidad táctil ni introducir valores fuera de tokens.
- **Alternatives considered**: reducir el propio `Pressable`/botón por debajo de 44 (incumple
  accesibilidad); dejar botones de 48 visuales (no responde a «más pequeños»); usar botones de texto
  (vuelve a filas más altas y ruidosas).

### 51. Eliminar categoría conserva los movimientos visibles

- **Decision**: **Eliminar** sigue llamando a `POST /categories/{id}/archive` para marcar
  `archived_at` en la categoría; la fila desaparece de **Ajustes** y del wizard. No se modifica
  `Movement` ni se marca `deleted_at` en los movimientos: siguen visibles en Movimientos y en los
  totales con su nombre histórico. La confirmación nombra la categoría y explica que el historial se
  conserva. No existe acción separada **Archivar**.
- **Rationale**: clarificación 2026-12-22 (elección «conservar visibles en historial»), FR-031/FR-033 y
  SC-012; evita pérdida de histórico y mantiene el contrato y la autoridad del backend.
- **Alternatives considered**: archivar/ocultar movimientos con `deleted_at` (elegido no, alteraría
  totales e historial y exigiría cambios de backend); eliminar físicamente la categoría o movimientos
  (rompe histórico); mantener la categoría en listados (contradice la petición).

### 52. Verificación de la enmienda de Ajustes

- **Decision**: pruebas web (Jest/RTL + `jest-axe` + e2e) y móvil (Jest/RNTL) para: modal de edición
  con campos actuales, guardar con `PATCH /categories/{id}` y actualización de fila/cuadrícula,
  cancelar sin API y retorno de foco, error dentro del modal con reintento, botones compactos con
  nombre accesible y touch ≥ 44, **Eliminar** conserva movimientos visibles y totales, y borrador del
  wizard intacto. Guardas `check-shared`, `check-ui`, `check-contrast`, `lint`, `typecheck` y suites/e2e.
- **Rationale**: FR-031/FR-033/FR-059 y SC-012; cubre accesibilidad, paridad, persistencia y
  regresiones del wizard.
- **Alternatives considered**: probar solo componentes (no detecta foco/teclado ni flujo e2e); omitir
  la prueba de movimientos visibles tras eliminar (riesgo de archivado accidental).

## Open Questions Resolved

No quedan `NEEDS CLARIFICATION`: las decisiones de producto se resolvieron en la spec y las técnicas
en este documento. La enmienda 2026-12-17 no abre incógnitas: el wizard y los sonidos se resolvieron en
R18–R23 y en `contracts/movement-wizard.md`, sin afectar al backend ni al contrato de API. La enmienda
2026-12-18 tampoco: la caché y el arranque paralelo se resuelven en R24–R27 y en
`contracts/movement-wizard.md` §10, sin cambios de API; la medición en dispositivo se registra como
verificación pendiente. La ampliación de copy Atrás y cancelación con X se resuelve en R28–R29 y en
`contracts/movement-wizard.md` §1–§3/§9, sin cambios de backend, API, datos ni tokens. Las enmiendas de
categorías en el wizard (2026-12-18) y de tarjetas de dos líneas, alta/Ajustes separados y gestión en
filas (2026-12-21) se resuelven en R30–R40, `data-model.md` (estados de UI y migración 012) y
`contracts/movement-wizard.md` §1–§2/§9/§11–§12; el backend solo cambia semilla/migración, sin nuevos
endpoints ni cambios de API. La enmienda 2026-12-22 (filtros plegables, notificaciones en Perfil y Home
limpio) se resuelve en R41–R48, `data-model.md` (estado de UI de filtros, pestañas y contador, y Home
sin botones retirados) y `contracts/movement-wizard.md` §13–§14 y Home; sin cambios de backend, API,
datos ni tokens. La enmienda 2026-12-22 de **Ajustes** (modal de edición y acciones compactas) se
resuelve en R49–R52, `data-model.md` (estado del modal y filas de Ajustes) y
`contracts/movement-wizard.md` §9/§11; sin cambios de backend, API, datos ni tokens.
