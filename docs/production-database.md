# Base de datos de producción (Neon)

La base de producción vive en el proyecto **kitho-prod**
(`cold-morning-91195003`), región `aws-us-east-1`, PostgreSQL 18.

## Conexiones

- **API y scheduler**: usar la conexión **pooled** de Neon en `DATABASE_URL`
  (con `sslmode=require`).
- **Migraciones Alembic**: usar la conexión **direct** en
  `PROD_DATABASE_URL_DIRECT`.
- No guardar cadenas de conexión en el repositorio ni en logs.

## CI: validar migraciones en cada PR

`.github/workflows/backend.yml` levanta un PostgreSQL 18 temporal y ejecuta
`alembic upgrade head` y `alembic current` contra una base vacía. No necesita
secretos de Neon.

## CD: aplicar migraciones a producción

El workflow manual `.github/workflows/db-migrate-production.yml` usa el secret
`PROD_DATABASE_URL_DIRECT` y el environment `production`.

Configuración en GitHub:

1. Crear el secret `PROD_DATABASE_URL_DIRECT` (conexión directa de Neon).
2. Si el plan de GitHub lo permite, crear el environment `production` con
   revisores obligatorios.
3. Ejecutar el workflow desde Actions → **Migrar base de producción**.
4. Verificar en los logs que `alembic current` muestra
   `012_archive_other_categories (head)`.

## Primera migración manual

```bash
cd backend
DATABASE_URL="postgresql://..." alembic upgrade head
DATABASE_URL="postgresql://..." alembic current
```

## Backup y restauración

Neon mantiene su ventana de restauración del plan; además, antes de cambios
grandes se puede sacar un dump lógico:

```bash
pg_dump --no-owner --no-privileges --format=custom \
  --file=kitho-$(date +%F).dump "$PROD_DATABASE_URL_DIRECT"
```

Restauración en una base vacía:

```bash
pg_restore --no-owner --no-privileges --dbname="$DATABASE_URL" kitho-YYYY-MM-DD.dump
```
