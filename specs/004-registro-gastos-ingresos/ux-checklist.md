# UX Gate — Registro de ingresos y gastos por categorías

Copia de la checklist de `.specify/templates/ux-checklist.md` completada para la spec 004.
Referencia: `docs/ux-playbook.md` y `.opencode/skills/kitho-ux/SKILL.md`.

## 1. Objetivo y jerarquía

- [x] Objetivo del usuario en una frase: registrar un gasto o ingreso en segundos y ver cómo va el mes.
- [x] Se cumple en <10 s desde que abre la pantalla: sí (alta con calculadora y resumen en Home).
- [x] Acción primaria (una sola): guardar el movimiento (alta); `+` (historial); abrir Movimientos (Home).
- [x] Acciones secundarias: cambiar tipo (Gastos/Ingresos), cambiar fecha, añadir producto, filtrar, buscar.
- [x] Acciones destructivas (nombre del objeto en la confirmación): eliminar **este movimiento**; archivar
  **esta categoría**; **Cierre de mes** de la familia (confirmación explícita e irreversible).

## 2. Estados

| Estado | Cubierto | Nota |
| --- | --- | --- |
| Carga inicial | ☑ | Lista y resumen con indicador accesible; sin saltos de layout. |
| Carga de acción (control, no pantalla) | ☑ | Guardar, archivar, cerrar mes muestran progreso local y se deshabilitan. |
| Vacío (con CTA) | ☑ | Mes sin movimientos: título, explicación y acción de registrar. |
| Error de carga + reintentar | ☑ | Conserva lo último bueno; botón de reintento. |
| Error de acción local | ☑ | Mensaje junto al control que lo originó (guardar, sincronizar). |
| Sin permiso (explicado) | ☑ | Miembro ante catálogo o movimientos ajenos: explica quién puede. |
| Éxito local | ☑ | Confirmación junto al control, no un banner lejano. |
| Offline / timeout | ☑ | Distinto de "error del servidor"; cola local y pendientes de sincronizar. |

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
  nombre accesible).
- [x] Live region en carga/éxito/error.
- [x] Estado seleccionado expuesto (pestañas Gastos/Ingresos, filtros), no solo por color.
- [x] Contraste 4.5:1 texto / 3:1 UI y foco, usando pares `on*`/`*Container`.
- [x] Touch ≥ 44 y targets no solapados.
- [x] Reduced motion respetado.

## 5. Sistema visual

- [x] Cero colores, spacing o tipografía fuera de tokens.
- [x] Componentes reutilizados de `components/ui` (sin duplicados).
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
- [ ] Aprobado con observaciones (listar)
- [ ] Rechazado: falta ___ (no pasar a `tasks`)
