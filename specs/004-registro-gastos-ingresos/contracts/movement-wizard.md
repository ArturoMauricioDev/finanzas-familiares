# UI Contract: Wizard de alta y edición de movimientos

**Feature**: 004-registro-gastos-ingresos · **Enmienda**: 2026-12-17
**Cubre**: FR-002, FR-003, FR-004, FR-005, FR-009, FR-010, FR-011, FR-013, FR-053 y FR-054 (SC-001,
SC-009, SC-010)

Este contrato describe el comportamiento observable del asistente en **web y móvil**. No cambia la API:
el movimiento se sigue enviando completo en un único `POST /api/v1/movements` o
`PATCH /api/v1/movements/{id}` (ver [`openapi.yaml`](./openapi.yaml)). El backend sigue siendo la
autoridad de permisos, ventana de gracia, duplicados y totales.

## 1. Estructura

```text
┌ Stepper: "Paso n de 3" ────────────────────────────────┐
│ 1 Categorías   2 Fecha y detalles   3 Monto            │
└────────────────────────────────────────────────────────┘

Paso 1  Pestañas Gastos | Ingresos
        Cuadrícula de categorías (icono + nombre)

Paso 2  Fecha        (control "Hoy" + calendario; futuro bloqueado)
        Producto     (solo gastos)
        Descripción  (multilínea, plegada por defecto)
        [Atrás]                    [Continuar]  ← única acción primaria

Paso 3  Monto        (teclado: dígitos, +, -, retroceso, "=" / "✓")
        [Atrás]                    [= / ✓]      ← única acción primaria
```

- **Una acción primaria por paso**: paso 1 = la categoría elegida; paso 2 = **Continuar**;
  paso 3 = `=`/`✓`. **Atrás** es secundaria.
- El asistente es el mismo para alta y edición y en ambas plataformas. No hay botón de guardar fuera
  del teclado.

## 2. Transiciones

| Desde | Acción | Efecto |
|-------|--------|--------|
| 1 | Tocar una categoría | Selecciona la categoría y avanza al paso 2 |
| 1 | Cambiar pestaña Gastos/Ingresos | Limpia la categoría y permanece en el paso 1 |
| 2 | **Continuar** | Si fecha ≤ hoy y hay categoría, avanza al paso 3; si no, error local del paso |
| 2 | **Atrás** | Vuelve al paso 1 conservando todos los valores |
| 3 | **Atrás** | Vuelve al paso 2 conservando todos los valores |
| 3 | `=` con operación pendiente | Resuelve la operación; permanece en el paso 3 |
| 3 | `✓` sin operación pendiente | Valida y guarda (red o cola offline) |
| cualquiera | Salir | Descarta el estado del asistente |

- En **edición** el asistente arranca en el paso 1 con la categoría actual seleccionada y **Continuar**
  habilitado; tocar otra categoría también avanza al paso 2.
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
- Teclado completo en web: pestañas, cuadrícula, campos, control de la descripción y teclado de monto;
  `Esc` cierra el calendario y los diálogos.
- La descripción plegable expone su estado; el texto no se pierde al plegar.
- Etiquetas accesibles en controles sin texto visible (`=`, `✓`, retroceso, `+`).
- Live regions en carga, error y éxito; confirmación local junto al control.
- Touch ≥ 44, contraste 4.5:1 / 3:1 con pares `on*`/`*Container`, zoom 200% y movimiento reducido
  respetado (el cambio de paso no depende de animación).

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
| `finance.history.register` | Registrar movimiento | Record movement |

**Atrás** reutiliza `common.back`. No se introduce jerga de modelo ni claves sin traducir.