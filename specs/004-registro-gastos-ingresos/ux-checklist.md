# UX Gate — Registro de ingresos y gastos por categorías

Copia de la checklist de `.specify/templates/ux-checklist.md` completada para la spec 004.
Referencia: `docs/ux-playbook.md` y `.opencode/skills/kitho-ux/SKILL.md`.

## 1. Objetivo y jerarquía

- [x] Objetivo del usuario en una frase: registrar un gasto o ingreso en segundos y ver cómo va el mes.
- [x] Se cumple en <10 s desde que abre la pantalla: sí (alta con calculadora y resumen en Home).
- [x] Acción primaria (una sola): tocar la categoría (paso 1); **Continuar** (paso 2); `=`/`✓` (paso 3);
  `+` (historial); abrir Movimientos (Home).
- [x] Acciones secundarias: cambiar tipo (Gastos/Ingresos), **Atrás**, **X** de cancelar en la parte
  superior derecha (visible en los tres pasos y única acción de cancelar), cambiar fecha, añadir
  producto, desplegar la descripción, filtrar, buscar. Visualmente distintas de la primaria.
- [x] Acciones destructivas (nombre del objeto en la confirmación): eliminar **este movimiento**;
  eliminar **esta categoría** (borrado lógico, conservando historial y totales); **Cierre de mes** de
  la familia (confirmación explícita e irreversible).

## 2. Estados

| Estado | Cubierto | Nota |
| --- | --- | --- |
| Carga inicial | ☑ | Lista y resumen con indicador accesible; sin saltos de layout. En el wizard, si familia y catálogo están cacheados, el paso 1 se renderiza de inmediato y revalida en segundo plano (FR-055). |
| Carga de acción (control, no pantalla) | ☑ | `✓` del teclado, eliminar, cerrar mes muestran progreso local y se deshabilitan. |
| Vacío (con CTA) | ☑ | Mes sin movimientos: título, explicación y acción de registrar; catálogo vacío en el paso 1. |
| Error de carga + reintentar | ☑ | Conserva lo último bueno; botón de reintento (paso 1 y lista). |
| Error de acción local | ☑ | Mensaje junto al teclado o al control que lo originó (paso 2 fecha, sincronizar). |
| Sin permiso (explicado) | ☑ | Miembro ante catálogo o movimientos ajenos: explica quién puede. |
| Éxito local | ☑ | Confirmación junto al teclado, no un banner lejano; en móvil, sonido de confirmación tras el guardado correcto. |
| Offline / timeout | ☑ | Distinto de "error del servidor"; cola local y pendientes de sincronizar; en edición se bloquea con explicación. |

## 3. Copy e i18n

- [x] Español e inglés completos; ninguna clave nueva sin traducir.
- [x] Sin jerga de modelo (`tipo`, `estado`, ids internos): se traduce a lenguaje humano.
- [x] Las consecuencias se explican antes de la acción (moneda, cierre de mes irreversible, ventana de gracia).
- [x] Fechas/números con el locale activo y moneda única de la familia.
- [x] Términos consistentes con `specs/002-ui-styles-and-views/spec.md` y `specs/003-ux-audit/copy-deck-b.md`.

## 4. Accesibilidad (AA)

- [x] Foco visible en todos los interactivos.
- [x] Recorrido completo por teclado (incluida la calculadora); `Esc` cierra el calendario y los diálogos.
- [x] Etiqueta accesible en controles sin texto visible (botón `=`/`✓`, iconos de categoría decorativos con
  nombre accesible, botón `+` móvil como **Registrar movimiento**, **X** del wizard como **Cancelar**).
- [x] Live region en carga/éxito/error y en el progreso del wizard ("Paso {n} de 3"); el paso activo se
  expone (`aria-current`/estado) y el foco va al encabezado del paso.
- [x] Estado seleccionado expuesto (pasos, pestañas Gastos/Ingresos, filtros), no solo por color.
- [x] La sección de filtros de Movimientos está oculta por defecto y se muestra/oculta con un botón de
  icono **Filtros** con área táctil ≥ 44, estado expandido expuesto (`aria-expanded`/`accessibilityState`)
  y nombre accesible que indica **Filtros (activos)** cuando hay filtros aplicados con la sección oculta
  (FR-060, SC-013).
- [x] La descripción plegable expone su estado (`aria-expanded`/`accessibilityState.expanded`), tiene
  nombre accesible y conserva el texto al plegarse.
- [x] El sonido es refuerzo, no información: todo lo que comunica (guardado, error, duplicado) también
  se anuncia en texto con live regions; el silencio del dispositivo no oculta nada.
- [x] Contraste 4.5:1 texto / 3:1 UI y foco, usando pares `on*`/`*Container`.
- [x] Touch ≥ 44 y targets no solapados (el `+` móvil usa `touchTarget.min`).
- [x] Pantallas de gestión dentro del wizard (**Nueva categoría** y **Ajustes**): el panel se limita a la
  altura visible y el cuerpo se desplaza; en móvil se adapta al teclado para que tipo, nombre, selector de
  icono, filas y cierre sigan siendo alcanzables, y no se duplica la acción **Nueva categoría** mientras
  el alta está abierta. Los botones **Nueva categoría** y **Ajustes** del paso 1 se apilan y cada uno ocupa
  el 100 % del ancho del contenedor en web y móvil, con el texto completo visible. Las filas de **Ajustes**
  muestran icono, título truncado con nombre accesible, cantidad de productos y botones compactos de icono
  **Editar**/**Eliminar** (contenedor visual 32 e icono 18 dentro de un área táctil ≥ 44 con nombre
  accesible), sin **Archivar** ni alta en el listado. **Editar** abre un modal titulado **Editar
  categoría** con nombre, icono y color; atrapa y devuelve el foco al botón **Editar**, cancela sin llamar
  a la API y muestra errores con reintento dentro del modal. **Eliminar** confirma nombrando la categoría,
  aplica borrado lógico y conserva los movimientos visibles en Movimientos y en los totales con su nombre
  histórico (FR-031, FR-059, SC-012).
- [x] Notificaciones en **Perfil**: bloque de identidad (avatar, nombre, email, rol) arriba y pestañas
  **Perfil** / **Notificaciones** debajo, en ese orden, sin alterar la pestaña inicial; abrir
  **Notificaciones** no marca avisos como leídos y el icono de **Perfil** muestra el número de no leídas
  (servidor + pendientes locales/huérfanos) con etiqueta accesible, ocultándolo en cero; sin accesos
  duplicados en Movimientos, Inicio móvil ni campana web (FR-046, FR-061, SC-014).
- [x] Home (web y móvil) no muestra los botones **Ver familia**, **Editar perfil** ni **Abrir ajustes**;
  familia, perfil y ajustes siguen alcanzables desde la navegación principal y la pestaña **Perfil**, y el
  resumen, la tarjeta de familia y el checklist conservan sus estados y accesibilidad (FR-043, SC-015).
- [x] Reduced motion respetado: el cambio de paso no depende de animación.

## 5. Sistema visual

- [x] Cero colores, spacing o tipografía fuera de tokens. El `+` móvil usa `shape.full`, `primary`,
  `onPrimary`, `iconSize` y `touchTarget`; el campo multilínea reutiliza `TextField`/`Field`.
- [x] Componentes reutilizados de `components/ui` (sin duplicados); el wizard reutiliza `Stepper`,
  `Tabs`, `CategoryGrid`, `AmountKeypad` y `ProductField`.
- [x] Sin temas, paletas ni fuentes paralelas; iconos de un conjunto fijo.
- [x] Responsive verificado: 375 / 768 / 1024 / 1440 (web) e iOS/Android (móvil).
- [x] Sin cards dentro de cards ni más de 2 líneas por fila en listas.

## 6. Métricas

- [x] Evento(s) de entrada, éxito y abandono definidos (sin PII): abrir alta / movimiento guardado / salir sin
  guardar; sincronización offline; cierre de mes.
- [x] Métrica de éxito de la feature: primer registro completado al primer intento (≥90 %).
- [x] Prueba con 5 personas si cambia el Día 1: sí, porque se reemplaza "Finanzas en camino" en Home.

## 7. Veredicto

- [x] Aprobado para implementar; la enmienda constitucional v1.2.0 se aprobó el 2026-11-30.
- [x] Aprobado con observaciones (listar): el **wizard de 3 pasos** (FR-053) y los **sonidos móviles**
  (FR-054) son un cambio de interfaz sin reglas nuevas de negocio; el sonido es refuerzo (no la única
  señal de éxito) y todo su comportamiento queda cubierto por pruebas de web, móvil y e2e. La carga
  rápida (FR-055) es una optimización de cliente sin cambios visuales ni de copy; mantiene los 8
  estados y se cubre con pruebas de render cacheado y petición única de catálogo. El copy **Atrás**
  acotado al wizard y la **X** de cancelar (FR-056, FR-057) son cambios de interfaz sin reglas nuevas
  de negocio; la X es la única acción de cancelar, con touch ≥ 44 y nombre accesible, y el descarte
  inmediato del borrador local fue aprobado en la clarificación 2026-12-18. La gestión de categorías en
  el paso 1 (FR-003, FR-030, FR-058, FR-059, SC-012) conserva los 8 estados, reutiliza `CategoryManager`
  y tokens existentes; **Nueva categoría** (tipo + nombre/icono/color) y **Ajustes** (filas con icono,
  título, cantidad de productos y acciones compactas de icono **Editar**/**Eliminar** con touch ≥ 44) se
  abren dentro del wizard sin desmontarlo, acotan su altura y se desplazan, se adaptan al teclado en
  móvil y comparten paridad web/móvil; sus botones de acceso se apilan a todo el ancho del contenedor
  (clarificación 2026-12-22). **Editar** abre un modal con nombre, icono y color y devuelve el foco al
  cerrar; **Eliminar** realiza el borrado lógico conservando los movimientos visibles y los totales, sin
  acción **Archivar** separada. La
  enmienda 2026-12-22 mueve las notificaciones a la pestaña **Notificaciones** de **Perfil** (orden
  **Perfil** y luego **Notificaciones**, conservando la pestaña inicial) con el contador de no leídas en
  el icono de **Perfil**, retira accesos duplicados y los botones **Ver familia**, **Editar perfil** y
  **Abrir ajustes** de Home, y ajusta `/notifications` y push a Perfil; reutiliza `Tabs`, tokens y
  consultas existentes sin cambios de backend (FR-043, FR-046, FR-061, SC-014, SC-015).
- [ ] Rechazado: falta ___ (no pasar a `tasks`)
