# Kitho

Kitho es una aplicación de finanzas familiares con autenticación de Google, perfil obligatorio,
grupo familiar y gestión de integrantes mediante códigos de invitación de un solo uso.

## Estructura

- `backend/`: API FastAPI, SQLAlchemy, PostgreSQL y migraciones Alembic.
- `frontend-web/`: aplicación Next.js 15.
- `frontend-mobile/`: aplicación Expo SDK 58 con Expo Router.
- `specs/001-autenticacion-y-grupos/`: especificación, plan, contratos y tareas.
- `specs/002-ui-styles-and-views/`: especificación, plan, contratos y quickstart de UI, estilos,
  navegación y vistas web/móvil.

## Requisitos

- Docker y Docker Compose.
- Node.js 20 o superior.
- Credenciales de Google OAuth para web, Android e iOS.

## Backend con Docker

1. Copia las variables de entorno y ajusta los valores:
   ```bash
   cp .env.example .env
   ```
2. Levanta PostgreSQL y la API:
   ```bash
   docker compose up -d
   ```
3. Aplica las migraciones:
   ```bash
   docker compose exec backend alembic upgrade head
   ```
4. Verifica la salud del servicio:
   ```bash
   curl http://localhost:8000/health
   ```
5. Documentación interactiva: `http://localhost:8000/docs`.

Variables principales en `.env`:

| Variable               | Descripción                                                                             |
| ---------------------- | --------------------------------------------------------------------------------------- |
| `DATABASE_URL`         | Cadena de conexión PostgreSQL.                                                          |
| `SECRET_KEY`           | Clave para firmar los JWT propios.                                                      |
| `GOOGLE_CLIENT_ID`     | Client ID web usado para validar el `id_token`.                                         |
| `GOOGLE_CLIENT_IDS`    | Client IDs adicionales de Android/iOS para validar sus `id_token`, separados por comas. |
| `CORS_ORIGINS`         | Orígenes permitidos, separados por comas.                                               |
| `INVITATION_LINK_BASE` | Base de enlace heredada; la UI de feature 002 solo expone códigos.                      |

## Reiniciar la base de datos

`scripts/reset-db.sh` elimina todos los datos y deja la base como nueva. Por defecto vacía el
schema `public` y reaplica las migraciones de Alembic (`alembic upgrade head`).

```bash
Ñ           # pide confirmación, vacía y migra
./scripts/reset-db.sh -y           # sin confirmación
./scripts/reset-db.sh -y --volume  # elimina el volumen de Docker (down -v) y migra
./scripts/reset-db.sh --no-migrate # solo vacía, sin reaplicar migraciones
```

> Advertencia: es una operación destructiva e irreversible. No afecta el código ni las
> migraciones, solo los datos.

Opciones y variables de entorno:

| Opción / variable | Descripción                                                                 |
| ----------------- | --------------------------------------------------------------------------- |
| `-y`, `--yes`     | No pedir confirmación.                                                      |
| `--no-migrate`    | Vaciar la base sin reaplicar migraciones.                                   |
| `--volume`        | Eliminar el volumen de Docker (`docker compose down -v`) y recrear la base. |
| `-h`, `--help`    | Mostrar la ayuda.                                                           |
| `COMPOSE`         | Comando de Compose (por defecto `docker compose`).                          |
| `DB_SERVICE`      | Servicio de PostgreSQL (por defecto `db`).                                  |
| `BACKEND_SERVICE` | Servicio del backend (por defecto `backend`).                               |
| `POSTGRES_USER`   | Usuario de la base (por defecto `finanzas`).                                |
| `POSTGRES_DB`     | Nombre de la base (por defecto `finanzas_familiares`).                      |

## Frontend web

```bash
cd frontend-web
pnpm install
```

Crea `frontend-web/.env.local`:

```bash
NEXT_PUBLIC_API_URL=http://localhost:8000
NEXT_PUBLIC_GOOGLE_CLIENT_ID=your-google-web-client-id
```

Ejecuta:

```bash
pnpm run dev
```

La aplicación queda en `http://localhost:3000`.

## Frontend móvil

```bash
cd frontend-mobile
pnpm install
```

Crea `frontend-mobile/.env`:

```bash
EXPO_PUBLIC_API_URL=http://localhost:8000
EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=your-google-web-client-id
EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID=your-google-android-client-id
EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID=your-google-ios-client-id
EXPO_PUBLIC_GOOGLE_REDIRECT_URI=https://tu-dominio-estable/auth/login
```

Ejecuta:

```bash
pnpm start
```

En Android/iOS el inicio de sesión usa **Google Sign-In nativo**
(`react-native-nitro-google-signin`), no un `redirect_uri` con esquema personalizado. El
esquema `finanzasfamiliares` sigue usándose para el enrutado interno, pero ya no se envía a Google
como redirect. En un dispositivo físico, `EXPO_PUBLIC_API_URL` debe apuntar a la IP de la máquina
que ejecuta el backend, no a `localhost`.

### Túnel para dispositivo físico

Si el dispositivo no está en la misma red, `scripts/dev-tunnel.sh` levanta Docker Compose y un
quick tunnel de Cloudflare, y reescribe `EXPO_PUBLIC_API_URL` en `frontend-mobile/.env` con la URL
nueva:

```bash
./scripts/dev-tunnel.sh          # deja el túnel activo en primer plano
./scripts/dev-tunnel.sh --expo   # además inicia Metro/Expo
./scripts/dev-tunnel.sh --clear  # como --expo, pero limpia la caché de Metro
./scripts/dev-tunnel.sh --stop   # detiene un túnel que quedó en ejecución
```

El script verifica `GET /health` antes de escribir la URL en `frontend-mobile/.env`. El orden de
proveedores es: ngrok del proyecto (`*.exp.direct`, reutiliza la configuración de Expo en
`~/.expo/ngrok.yml`), quick tunnel de Cloudflare (`*.trycloudflare.com`) y respaldos SSH con
`serveo.net` (`*.serveousercontent.com`) y `localhost.run` (`*.lhr.life`). `TUNNEL_ATTEMPTS`
controla los intentos de Cloudflare (por defecto 3; `0` los omite y pasa directo a los respaldos).
Si `cloudflared` no está instalado lo descarga en `~/.cache/kitho`. Con `--expo` se ejecuta
`pnpm exec expo start --dev-client --tunnel ngrok`; puedes cambiarlo con `EXPO_CMD`. Se usa el
proveedor `ngrok` de Expo porque el túnel propio de Expo (`--tunnel` sin proveedor) exige
`pnpm exec expo login`. Como los `EXPO_PUBLIC_*` se inyectan al empaquetar, reinicia Metro después
de cambiar de URL: `--clear` hace eso mismo y además limpia la caché de Metro (`expo start --clear`).

## Google OAuth

- Habilita la API de Google Identity en Google Cloud Console.
- Crea credenciales OAuth 2.0 para web, Android e iOS.
- Añade `http://localhost:3000` a los orígenes autorizados de la credencial web.
- Para Android, registra el `package` `com.finanzasfamiliares.app` y el SHA-1 del keystore.
- Para iOS, registra el bundle ID `com.finanzasfamiliares.app`.
- **Android nativo (sin Firebase)**: no se usa `google-services.json`; basta con registrar el
  `package` `com.finanzasfamiliares.app` y el SHA-1 del keystore en Google Cloud Console. La app pasa
  `webClientId` explícito desde `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`.
- **iOS nativo (sin Firebase)**: no se usa `GoogleService-Info.plist`; el config plugin recibe
  `iosUrlScheme` (el reversed iOS client ID, `com.googleusercontent.apps.<id>`) en `app.json`, y la
  app pasa `iosClientId` desde `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`.
- Añade los Client IDs de Android/iOS en `GOOGLE_CLIENT_IDS` del backend para que los `id_token`
  nativos también sean válidos.
- Tras cambiar las credenciales, `app.json` o los client IDs, **reconstruye** el development build/APK
  (`npx expo prebuild --clean && npx expo run:android` o un build EAS); no basta con recargar Metro.
- Un `redirect_uri` personalizado en Android produce `Error 400: invalid_request`; no lo uses para
  el flujo nativo.
- **Expo web (`pnpm web`)**: `expo-auth-session` usa `origin + /auth/login` como `redirect_uri`, así
  que debes registrar esa URL exacta en los _Authorized redirect URIs_ de la credencial **Web**.
  Define `EXPO_PUBLIC_GOOGLE_REDIRECT_URI` con una URL estable (por ejemplo
  `https://tu-dominio-estable/auth/login`) para evitar el `redirect_uri_mismatch` cuando la URL del
  preview cambia; en local usa `http://localhost:8081/auth/login`.
- `react-native-nitro-google-signin` requiere `react-native-nitro-modules`, la New Architecture
  (predeterminada en Expo SDK 58) y un development build nativo (`expo run:android`/`expo run:ios` o
  EAS); no funciona en Expo Go.

## Artefactos compartidos (feature 002)

Los tokens de diseño, el catálogo de avatar, las claves de error y los catálogos i18n viven en
`design-tokens/` y `shared/`. Se generan copias versionadas para web y móvil:

```bash
node scripts/generate-shared.mjs
node scripts/generate-shared.mjs --check
node scripts/check-shared.mjs
node scripts/check-ui.mjs
```

No edites a mano los archivos `*.generated.*` ni `lib/generated/*`: cambia las fuentes y vuelve a
generar. `check-ui` impide importar Recharts o Victory Native fuera de `components/charts/` y
detecta colores literales fuera de los archivos generados.

El selector de moneda usa `expo-location` en móvil (permiso opcional con fallback al locale) y el
código de invitación se copia con `expo-clipboard`; ambos se declaran en `frontend-mobile/app.json`
y `frontend-mobile/package.json`.

## Pruebas y validación

```bash
# Backend
docker compose exec backend pytest
docker compose exec backend ruff check .
docker compose exec backend black --check .

# Backend + regresión PostgreSQL (opcional, base desechable)
docker compose exec db createdb -U finanzas finanzas_familiares_test
docker compose exec -e TEST_POSTGRES_URL=postgresql://finanzas:finanzas@db:5432/finanzas_familiares_test \
  backend pytest tests/test_postgres_invitation_expiry.py

# Web
cd frontend-web
pnpm run typecheck
pnpm run lint
pnpm test
pnpm run build

# Mobile
cd frontend-mobile
pnpm run typecheck
pnpm run lint
pnpm test
npx expo-doctor
```

`backend/tests/test_postgres_invitation_expiry.py` se omite si no se define `TEST_POSTGRES_URL`;
usa una base desechable (el test recrea el esquema) o, si ya existe, omite el `createdb`.

Los escenarios manuales end-to-end de autenticación están en
`specs/001-autenticacion-y-grupos/quickstart.md`; los de UI, tema, idioma, avatar y navegación
están en `specs/002-ui-styles-and-views/quickstart.md`.

## Tiempo real de Familia

La pantalla Familia se actualiza sin recargar mediante un WebSocket híbrido en
`/api/v1/ws/family`: el socket **solo señala invalidaciones** (`family.changed`,
`invitations.changed`) y los clientes revalidan siempre por REST (`GET /families/me` y, para
administradores, `GET /families/me/invitations`), que sigue siendo la única fuente de verdad.

- Autenticación por primer mensaje `{"type":"auth","token":"<access_token>"}` en ≤5 s; el token
  nunca va en la URL ni en logs. Si hay cabecera `Origin`, debe estar permitida en CORS.
- Mensajes: `ready` (`protocol: 1`), `pong`, `family.changed`, `invitations.changed`. Cierres:
  `4400` mensaje inválido, `4401` token inválido/caducado/usuario inactivo, `4403` sin membresía o
  membresía retirada, `4408` timeout de auth y `1008` origen no permitido.
- Heartbeat: `ping` cada 25 s; sin `pong` en 10 s el cliente cierra y reconecta con backoff
  1, 2, 4, 8, 16 y máximo 30 s con jitter. Al ocultar la pestaña o pasar a segundo plano se cierra el
  socket; al volver se refresca una vez y se reconecta.
- Con el socket abierto **no hay polling de 5 s**; sin socket disponible se mantiene un respaldo
  REST cada 30 s.
- El gestor de conexiones vive en memoria y es válido para el único proceso Uvicorn actual
  (`docker-compose.yml` no usa `--workers >1`). No uses varios workers ni varias instancias sin
  sustituir la publicación por Redis pub/sub; el contrato con los clientes no cambiaría.
- Contrato completo: `specs/003-ux-audit/contracts/api-realtime.md`. Validación manual:
  `specs/003-ux-audit/quickstart.md` (Escenario 11).

## Tarjeta "Puesta en marcha" (Home)

La tarjeta de Home se muestra mientras falte un paso (perfil, familia, invitar). Con los tres pasos
completos se muestra una sola vez y se auto-oculta a los 30 s con animación (respetando el movimiento
reducido). La marca `puesta_en_marcha_vista` vive en la membresía (persona + familia) y se rearma si
la familia vuelve a 1 integrante activo.

- Contrato: [`specs/003-ux-audit/contracts/api-setup-card.md`](specs/003-ux-audit/contracts/api-setup-card.md).
  Validación manual: [`specs/003-ux-audit/quickstart.md`](specs/003-ux-audit/quickstart.md)
  (Escenarios 13 y 14).

## Seguridad

- El backend valida firma, audiencia, emisor y expiración del `id_token` de Google; cualquier
  token inválido responde `401` sin crear cuentas.
- Los JWT propios incluyen `user_id`, `family_id` y `role`.
- Solo los administradores pueden invitar, promover, revocar administración y expulsar integrantes
  con permiso de miembro. Un administrador no puede dar de baja a otro: para salir debe usar
  **Abandonar familia**.
- Un grupo admite como máximo 5 integrantes activos (límite del plan gratuito) y 2 administradores
  activos. Padre y madre son administradores automáticamente mientras estén activos; el resto entra
  como miembro y puede ser promovido por cualquier administrador con cupo libre. Solo un
  administrador padre/madre puede revocar la administración de un administrador promovido no
  padre/madre. El rol familiar no cambia al promover o revocar.
- Las familias existentes por encima de los límites se conservan sin bajas ni degradaciones
  automáticas, pero no admiten nuevas uniones, invitaciones ni promociones hasta volver a los
  límites. Cada usuario pertenece a un solo grupo activo.
