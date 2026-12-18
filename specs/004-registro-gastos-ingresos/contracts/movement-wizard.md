# UI Contract: Wizard de alta y edición de movimientos

**Feature**: 004-registro-gastos-ingresos · **Enmiendas**: 2026-12-17, 2026-12-18
**Cubre**: FR-002, FR-003, FR-004, FR-005, FR-009, FR-010, FR-011, FR-013, FR-053, FR-054, FR-055,
FR-056 y FR-057 (SC-001, SC-009, SC-010, SC-011)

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
        Cuadrícula de categorías (icono + nombre)

Paso 2  Fecha        (control "Hoy" + calendario; futuro bloqueado)
        Producto     (solo gastos)
        Descripción  (multilínea, plegada por defecto)
        [Atrás]                    [Continuar]  ← única acción primaria

Paso 3  Monto        (teclado: dígitos, +, -, retroceso, "=" / "✓")
        [Atrás]                    [= / ✓]      ← única acción primaria
```

- **Una acción primaria por paso**: paso 1 = la categoría elegida; paso 2 = **Continuar**;
  paso 3 = `=`/`✓`. **Atrás** y la **X** son secundarias.
- El asistente es el mismo para alta y edición y en ambas plataformas. No hay botón de guardar fuera
  del teclado ni botón **Cancelar** inferior en el paso 1.
- **X superior derecha**: visible en los tres pasos; cancela y vuelve al historial (FR-057).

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
| 1, 2, 3 | **X** (superior derecha) | Descarta el borrador de inmediato y vuelve al historial, sin confirmación |
| cualquiera | Salir | Descarta el estado del asistente |

- El botón de retroceso del wizard se etiqueta **Atrás** / **Back** (`finance.new.back`); el resto de
  la app conserva `common.back` («Volver»).
- La **X** tiene nombre accesible **Cancelar** / **Cancel**, no muestra diálogo y sustituye al botón
  **Cancelar** inferior del paso 1. Se deshabilita mientras se está guardando.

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
- Teclado completo en web: pestañas, cuadrícula, campos, control de la descripción, teclado de monto y
  **X** de cancelar; `Esc` cierra el calendario y los diálogos.
- La descripción plegable expone su estado; el texto no se pierde al plegar.
- Etiquetas accesibles en controles sin texto visible (`=`, `✓`, retroceso, `+`, **X** con nombre
  **Cancelar** / **Cancel**); el icono de la X es decorativo.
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
| `finance.new.back` | Atrás | Back |
| `finance.history.register` | Registrar movimiento | Record movement |

La **X** reutiliza `common.cancel` (**Cancelar** / **Cancel**) como nombre accesible y no añade texto
visible. **Atrás** usa `finance.new.back` solo en el wizard; `common.back` («Volver») se conserva en el
resto de la app. No se introduce jerga de modelo ni claves sin traducir.

## 10. Arranque, caché y precarga (FR-055)

| Aspecto | Comportamiento |
|---------|----------------|
| Contexto cacheado | Familia y catálogo se leen por `user.id` desde memoria o almacenamiento local antes de la red; abrir el alta con caché muestra el paso 1 sin indicador bloqueante y revalida en segundo plano |
| Arranque en paralelo | La pantalla de alta inicia `GET /family` y `GET /categories` a la vez; la apertura no espera la una a la otra |
| Deduplicación | Historial y wizard comparten las peticiones en vuelo por usuario: no se repiten `GET /family` ni `GET /categories` al navegar entre ambos |
| Catálogo | Se solicita completo una vez (sin `tipo`) y se filtra Gastos/Ingresos en cliente; cambiar de pestaña no dispara otra petición |
| Precarga | En web, Movimientos precarga la ruta `/movements/new` y calienta el contexto; en móvil, la pestaña de Movimientos calienta el mismo contexto |
| Invalidación | Crear, renombrar o archivar una categoría limpia la caché de categorías del usuario; la siguiente apertura revalida y refleja el cambio |
| Fallos | Si la revalidación falla y hay caché, se conserva el catálogo cacheado (offline); sin caché se mantienen carga, error con reintento y vacío. `401`/`403` no se sustituyen por caché: aplica `useAuthGuard` |
| Aislamiento | Las claves de memoria/almacenamiento incluyen `user.id`; un usuario no lee la caché de otro |

No cambia el formato de las peticiones ni la autoridad del backend sobre permisos, categorías
archivadas, duplicados o período.