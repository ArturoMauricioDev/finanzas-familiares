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
- [x] Acciones destructivas (nombre del objeto en la confirmación): eliminar **este movimiento**; archivar
  **esta categoría**; **Cierre de mes** de la familia (confirmación explícita e irreversible).
- [x] Acciones destructivas (nombre del objeto en la confirmación): eliminar **este movimiento**; archivar
  **esta categoría**; **Cierre de mes** de la familia (confirmación explícita e irreversible).

## 2. Estados

| Estado | Cubierto | Nota |
| --- | --- | --- |
| Carga inicial | ☑ | Lista y resumen con indicador accesible; sin saltos de layout. En el wizard, si familia y catálogo están cacheados, el paso 1 se renderiza de inmediato y revalida en segundo plano (FR-055). |
| Carga de acción (control, no pantalla) | ☑ | `✓` del teclado, archivar, cerrar mes muestran progreso local y se deshabilitan. |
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
- [x] La descripción plegable expone su estado (`aria-expanded`/`accessibilityState.expanded`), tiene
  nombre accesible y conserva el texto al plegarse.
- [x] El sonido es refuerzo, no información: todo lo que comunica (guardado, error, duplicado) también
  se anuncia en texto con live regions; el silencio del dispositivo no oculta nada.
- [x] Contraste 4.5:1 texto / 3:1 UI y foco, usando pares `on*`/`*Container`.
- [x] Touch ≥ 44 y targets no solapados (el `+` móvil usa `touchTarget.min`).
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
  inmediato del borrador local fue aprobado en la clarificación 2026-12-18.
- [ ] Rechazado: falta ___ (no pasar a `tasks`)
