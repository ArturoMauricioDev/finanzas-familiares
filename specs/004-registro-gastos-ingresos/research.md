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
  existentes); seed global compartido entre familias (impide renombrar/archivar por familia).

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

- **Decision**: si la categoría ya no existe o está archivada, el backend responde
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

- **Decision**: `CategoryManager` de web y móvil llama a `invalidateCategories(userId)` después de
  crear, renombrar o archivar una categoría; la caché de familia no se invalida. La siguiente apertura
  del wizard revalida con `GET /categories`.
- **Rationale**: FR-055 y US4. Sin invalidación, el wizard podría ofrecer una categoría recién
  archivada o no mostrar la nueva durante el resto de la sesión.
- **Alternatives considered**: actualizar la caché local con la respuesta de la mutación (más complejo
  para archivar/renombrar y fácil de desincronizar con productos); TTL corto (sigue mostrando datos
  obsoletos tras la mutación).

### 27. Medición y verificación

- **Decision**: las pruebas Jest de web y móvil verifican el render inmediato con categorías cacheadas
  y que alternar Gastos/Ingresos no repite `listCategories`; el contexto se reinicia en `beforeEach`.
  La medición temporal (Playwright trace/`performance.mark` en web y Maestro/`performance.mark` en
  móvil) requiere Chromium con dependencias del sistema (`libnspr4`) y `adb`/Maestro con dispositivo o
  emulador; en este entorno no están disponibles, por lo que T170 queda abierta con ese bloqueo
  documentado.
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

## Open Questions Resolved

No quedan `NEEDS CLARIFICATION`: las decisiones de producto se resolvieron en la spec y las técnicas
en este documento. La enmienda 2026-12-17 no abre incógnitas: el wizard y los sonidos se resolvieron en
R18–R23 y en `contracts/movement-wizard.md`, sin afectar al backend ni al contrato de API. La enmienda
2026-12-18 tampoco: la caché y el arranque paralelo se resuelven en R24–R27 y en
`contracts/movement-wizard.md` §10, sin cambios de API; la medición en dispositivo se registra como
verificación pendiente. La ampliación de copy Atrás y cancelación con X se resuelve en R28–R29 y en
`contracts/movement-wizard.md` §1–§3/§9, sin cambios de backend, API, datos ni tokens.