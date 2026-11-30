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

## Open Questions Resolved

No quedan `NEEDS CLARIFICATION`: las decisiones de producto se resolvieron en la spec y las técnicas
en este documento.