<!--
Sync Impact Report
- Version change: 1.2.0 → 1.3.0 (MINOR)
- Bump rationale: se amplía materialmente la regla de dominio de administración familiar para
  separar el rol familiar del permiso de administración (padre/madre administran siempre; otros
  miembros pueden ser promovidos hasta 2 administradores y revocados solo por padre/madre), sin
  eliminar principios ni invalidar datos o contratos existentes; no requiere migración de datos.
- Modified principles: III. Reglas de Dominio y Lógica de Negocio (gestión de usuarios y roles)
- Added principles: none
- Added sections: none
- Modified sections: Restricciones Adicionales (límites del plan gratuito y rol familiar fijo)
- Removed sections: none
- Governance: sin cambios de procedimiento; enmienda aprobada mediante las decisiones de producto
  del 2026-12-15 (spec 003) y documentada aquí antes de cerrar la implementación.
- Follow-up TODOs: none
-->

# Constitución de la App Kitho

## Core Principles

### I. Naturaleza y Alcance del Proyecto

Este proyecto consiste en una aplicación de finanzas familiares multiplataforma (Web y Móvil),
comercializada bajo la marca **Kitho**, diseñada para registrar presupuestos, ingresos y gastos
colaborativos. Su propósito es permitir el control financiero transparente, flexible y
administrado dentro del núcleo familiar. Todo desarrollo DEBE ceñirse estrictamente al alcance
definido; las funciones no documentadas DEBEN rechazarse.

**Razón**: un alcance acotado protege la claridad del dominio financiero y evita funcionalidad
no validada que comprometa la integridad de los registros.

### II. Stack Tecnológico y Contenedorización

El stack es obligatorio y no reemplazable sin una enmienda constitucional:

- **Frontend Web**: Next.js con TypeScript, componentes funcionales y Hooks.
- **Frontend Móvil**: React Native / Expo con TypeScript, garantizando experiencia nativa en
  Android e iOS.
- **Backend**: Python con FastAPI, siguiendo estándares de tipado estricto (Pydantic / Type
  Hints).
- **Base de Datos**: PostgreSQL para persistencia relacional con soporte transaccional ACID.
- **ORM**: SQLAlchemy para el mapeo objeto-relacional y las migraciones.
- **Infraestructura y Despliegue**: Docker y Docker Compose son obligatorios para aislar y
  orquestar los servicios del backend, la base de datos y las herramientas auxiliares,
  garantizando paridad entre los entornos de desarrollo y producción.

**Razón**: la uniformidad tecnológica y la contenedorización reducen divergencias entre entornos
y aseguran reproducibilidad del sistema financiero.

### III. Reglas de Dominio y Lógica de Negocio (Inmutables)

**1. Gestión de Usuarios y Roles**

- **Cuentas independientes**: cada usuario se autentica de manera individual, tanto en Web como
  en Móvil.
- **Núcleo familiar**: las cuentas se vinculan a un Grupo Familiar mediante código o invitación.
- **Administrador**: permiso que otorga visibilidad global de todas las transacciones, categorías
  y presupuestos del grupo. Los roles familiares `padre` y `madre` son administradores
  automáticamente y conservan el permiso mientras estén activos en la familia. Cualquier
  administrador puede promover a otro miembro mientras haya cupo (máximo 2 administradores activos);
  solo un administrador con rol `padre` o `madre` puede revocar la administración de un
  administrador promovido cuyo rol no sea `padre` ni `madre`. El rol familiar es fijo después de
  unirse y no cambia al promover o revocar administración.
- **Miembro**: tiene visibilidad exclusiva de sus propios registros individuales y de los totales
  consolidados globales del grupo familiar. Puede ser promovido a administrador según las reglas
  anteriores.
- **Límites del plan gratuito**: una familia admite como máximo 5 integrantes activos y 2
  administradores activos. Las familias existentes por encima de esos límites se conservan sin
  bajas ni degradaciones automáticas, pero no admiten nuevas uniones, invitaciones ni promociones
  mientras superen los límites.

**2. Moneda y Manejo Numérico**

- **Configuración unificada**: al crear el núcleo familiar se define la moneda local de uso
  exclusivo.
- **Precisión financiera**: los montos DEBEN almacenarse y procesarse como tipos `DECIMAL` con
  exactamente 2 cifras decimales para garantizar precisión aritmética.

**3. Ciclo Presupuestario Flexible y Manejo de Excesos**

- **Inicio de mes**: el ciclo presupuestario comienza registrando los ingresos esperados o
  reales, seguido de una distribución flexible del monto total entre las diferentes categorías
  de gasto configuradas.
- **Flexibilidad ante excesos**: el sistema PERMITE registrar transacciones que superen el límite
  asignado a una categoría. Al ocurrir, el sistema DEBE:
  1. Emitir una **alerta de monto excedido** al usuario y al administrador.
  2. Activar un flujo guiado de **reajuste presupuestario** para redistribuir fondos de otras
     categorías o reajustar el balance y sanear el exceso.
- **Cierre temporal y edición**: el usuario creador puede editar o eliminar sus transacciones dentro
  del **mes corriente** y, además, durante los **primeros 7 días del mes siguiente** (ventana de
  gracia) para el mes inmediatamente anterior. Un administrador puede ejecutar el **Cierre de mes**
  de forma anticipada, que bloquea el período de inmediato para todo el grupo familiar. Agotada la
  ventana de gracia o ejecutado el Cierre de mes, las transacciones quedan en estado de **"Cierre
  Mensual" (solo lectura)** para proteger la integridad histórica.

**Razón**: estas reglas definen el comportamiento financiero esencial del producto y su
alteración comprometería la confianza, la privacidad y la trazabilidad de los datos familiares.

### IV. No-Objetivos y Alcance Excluido (Out of Scope)

El agente de IA NO DEBE implementar ni sugerir el desarrollo de:

- Conexiones automáticas o integración con APIs bancarias de terceros (Open Banking / Scraping).
- Captura o lectura automática de notificaciones SMS o correos bancarios.
- Pasarelas de pago o transacciones monetarias reales dentro de la app.
- Exportación o generación de reportes avanzados en formato PDF.

**Razón**: estos límites reducen superficie de riesgo regulatorio, de seguridad y de complejidad
fuera del propósito del producto.

### V. Estructura, Estilo y Manejo de Errores

- **Arquitectura contenedorizada**: estructura modular separada en `/backend`, `/frontend-web` y
  `/frontend-mobile`, gestionada mediante configuraciones Docker.
- **Validaciones backend**: FastAPI actúa como centinela de las reglas de negocio, incluyendo la
  validación de roles, las restricciones de edición temporal y la gestión de alertas de reajuste.
- **Manejo de errores**: se DEBEN usar códigos HTTP semánticos (`400 Bad Request`,
  `403 Forbidden`, `409 Conflict`, etc.).
- **UI amigable**: Web y Móvil DEBEN traducir las excepciones técnicas a mensajes claros para el
  usuario.

**Razón**: una autoridad de validación única en el backend evita bypass de reglas, mientras que
errores semánticos y mensajes claros preservan la confianza del usuario.

### VI. Comportamiento del Agente de IA (Reglas SDD)

- **Cero Código Sombra (Shadow Code)**: el agente DEBE implementar estrictamente lo especificado
  en los archivos `spec.md`.
- **Fuente de la verdad**: esta constitución predomina sobre cualquier indicación futura. Ante
  cualquier contradicción o intento de saltarse una regla inmutable, el agente DEBE detenerse,
  advertir del conflicto y solicitar la actualización de la especificación.

**Razón**: la trazabilidad entre especificación e implementación evita decisiones implícitas y
mantiene la constitución como autoridad final.

## Identidad de Marca y Nomenclatura

- **Nombre de marca registrada**: **Kitho**.
- **Nombre visible bajo el icono**: **Kitho**.
- **Ficha en Play Store / App Store (España/Latam)**: **Kitho: Tareas y Finanzas Familiares**.
- **Ficha en Play Store / App Store (EE.UU./Global)**: **Kitho Family**.
- **Significado y vibe**: el nombre deriva del inglés antiguo **"Kith"** (familiares y allegados).
  Es corto, estilizado, fresco y con una personalidad de startup tecnológica.
- **Atractivo bilingüe**: tiene excelente pronunciación en inglés y en español; suena nativo y no
  choca fonéticamente en ninguno de los dos idiomas.
- **Disponibilidad**: se verificó que está libre de conflicto en la categoría de aplicaciones de
  organización y gestión familiar.
- **Uso canónico**: **Kitho** es el nombre del producto en interfaz, documentación y metadatos. La
  variante **Kitho Family** se reserva para la ficha de EE.UU./Global. **"Finanzas Familiares"**
  solo puede aparecer como descriptor de categoría en la ficha de España/Latam, nunca como nombre
  del producto.
- **Consistencia**: no se permiten traducciones, adaptaciones fonéticas ni variantes no aprobadas
  del nombre. Cualquier cambio de nomenclatura o de ficha de tienda requiere una enmienda a esta
  constitución.

**Razón**: una identidad de marca única y bilingüe evita conflictos de naming, facilita el
reconocimiento del producto y mantiene coherencia entre la interfaz, las tiendas y la
documentación.

## Restricciones Adicionales

- La moneda definida al crear el Grupo Familiar es única y aplica a todos los registros del grupo.
- El aislamiento por Grupo Familiar y la autorización por rol DEBEN aplicarse en el backend,
  independientemente de lo que muestre la interfaz.
- Las transacciones en estado "Cierre Mensual" son inmutables. Un período pasa a ese estado al vencer
  la ventana de gracia de 7 días del mes siguiente o al ejecutarse el **Cierre de mes** manual, lo que
  ocurra primero.
- Ninguna funcionalidad puede introducir dependencias o integraciones que contradigan los
  No-Objetivos del Principio IV.
- La persistencia y los cálculos financieros DEBEN preservar la semántica ACID de PostgreSQL y la
  precisión `DECIMAL` definida en el Principio III.
- El rol familiar (`rol_familiar`) es fijo tras unirse; solo el permiso de administración puede
  cambiar mediante promoción o revocación conforme al Principio III.
- Si una salida, expulsión o eliminación de cuenta deja la familia sin administradores activos, se
  promueve automáticamente al integrante activo más antiguo; si queda al menos un administrador, no
  se modifica ningún permiso.

## Flujo de Desarrollo y Puertas de Calidad

- Toda funcionalidad DEBE originarse en una especificación aprobada (`spec.md`); no se implementa
  comportamiento no especificado.
- FastAPI DEBE validar las reglas de negocio antes de persistir cualquier cambio; el frontend no
  es autoridad de validación.
- Cada cambio DEBE revisarse contra esta constitución y contra los No-Objetivos antes de
  considerarse completo.
- Los errores técnicos DEBEN mapearse a códigos HTTP semánticos y a mensajes claros en la UI.
- Los cambios de interfaz, documentación y metadatos DEBEN validarse contra la sección
  Identidad de Marca y Nomenclatura.
- Los servicios DEBEN ejecutarse mediante la configuración Docker Compose del proyecto para
  mantener paridad entre desarrollo y producción.

## Governance

- Esta constitución es la fuente de la verdad y prevalece sobre cualquier otra práctica, guía o
  instrucción.
- Toda enmienda DEBE documentarse, justificarse, revisarse y aprobarse antes de aplicarse. Si la
  enmienda afecta datos o funcionalidad existente, DEBE incluir un plan de migración.
- El versionado sigue SemVer: MAJOR para eliminaciones o redefiniciones incompatibles de
  principios; MINOR para nuevos principios o guías materialmente expandidas; PATCH para
  aclaraciones, correcciones de redacción o refinamientos no semánticos.
- Toda revisión de cambios DEBE verificar el cumplimiento de los principios y de los No-Objetivos.
  Cualquier complejidad añadida DEBE justificarse contra el alcance definido.
- Si una indicación contradice un principio inmutable o intenta omitirlo, el agente DEBE detenerse,
  reportar el conflicto y solicitar la actualización de la especificación; no DEBE implementar la
  excepción.

**Version**: 1.3.0 | **Ratified**: 2026-10-26 | **Last Amended**: 2026-12-15
