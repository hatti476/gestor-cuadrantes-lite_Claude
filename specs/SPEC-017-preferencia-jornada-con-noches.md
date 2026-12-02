# SPEC-017 — Nueva preferencia de turno "Jornada con noches" (JN)

## Metadatos

| Campo | Valor |
|-------|-------|
| ID | SPEC-017 |
| Tipo | feature |
| Estado | done — desplegado a producción |
| Prioridad | media |
| Agentes asignados | @orchestrator, @qa, @devlead, @backend, @frontend |
| Fecha de creación | 2026-12-01 |
| Sprint | Sprint-08 |

---

## Descripción

Hoy la preferencia de turno "Jornada" (`J`) hace que un empleado trabaje siempre en
horario de jornada normal de lunes a viernes, descansando fines de semana y festivos, y
**queda excluido de la rotación de noches** por definición (ver `lib/schedules/
monthly-schedule-engine.ts` L180, `eligibleForNights`).

El DM necesita una variante: empleados de "Jornada" que **sí** entren en la rotación de
bloques de noche (7N) como cualquier empleado de M/T, pero que el resto de días (cuando no
están en su bloque de noche ni en el descanso pre/post-bloque) trabajen en horario de
Jornada normal (turno `J`), no en M o T.

---

## Contexto y antecedentes

- Petición del DM el 2026-12-01, junto con dos bugs reportados en la misma conversación
  (ver SPEC-015 y SPEC-016, sin relación funcional entre ambos y esta feature).
- Confirmado por el DM (2026-12-01):
  - Los empleados con esta nueva preferencia entran en la **misma rotación de noches** que
    los empleados de M/T (no una rotación separada solo entre ellos) — simplemente dejan
    de estar excluidos, igual que ya pueden caer en noches los que no tienen preferencia
    `J`.
  - El resto de días que no son su bloque de noche (ni el descanso pre/post-bloque ya
    existente de 2D+7N+3D) deben tener **horario de Jornada normal** (turno `J`),
    respetando los descansos antes y después de la semana de noches tal cual ya funciona
    hoy para el ciclo de bloques nocturnos.
- Hoy `shiftPreference` admite únicamente `"M" | "T" | "J" | null`
  (`lib/employees/business-logic.ts` L14, `VALID_SHIFT_PREFERENCES`). Esta spec añade un
  cuarto valor de trabajo, `"JN"`.
- El ciclo de bloque de noche (2D pre-rest + 7N + 3D post-rest) ya existe y es reutilizable
  tal cual (`lib/schedules/night-blocks.ts`, `nightBlockDays`) — esta spec no lo modifica,
  solo cambia quién es elegible para entrar en él y qué turno recibe un empleado JN los
  días que no son de su bloque.

---

## Historia de usuario

Como **ADMIN que configura la preferencia de turno de un empleado**,
quiero **poder marcar a un empleado de Jornada como "Jornada con noches"**,
para **que ese empleado entre en la rotación de bloques de noche como el resto de la
plantilla, mientras que el resto del mes sigue trabajando en horario de Jornada normal en
vez de Mañana/Tarde**.

---

## Criterios de aceptación

### Modelo y validación
- [x] AC-01: `VALID_SHIFT_PREFERENCES` admite un nuevo valor `"JN"` además de los
  existentes (`"M" | "T" | "J" | null`).
- [x] AC-02: El formulario de alta/edición de empleado permite seleccionar "Jornada con
  noches" como preferencia de turno, junto a las opciones existentes.
- [x] AC-03: Un empleado existente con preferencia `"J"` puede cambiarse a `"JN"` (y
  viceversa) desde la administración, sin perder otros datos.

### Motor de generación — elegibilidad de noches
- [x] AC-04: Un empleado con preferencia `"JN"` **es elegible** para la rotación de bloques
  de noche (7N), al mismo nivel que un empleado con preferencia `"M"`, `"T"` o sin
  preferencia — es decir, deja de estar excluido como hoy lo está `"J"`.
- [x] AC-05: Un empleado con preferencia `"J"` (sin noches) sigue completamente excluido de
  la rotación de noches, sin cambios respecto al comportamiento actual.

### Motor de generación — días fuera del bloque de noche
- [x] AC-06: Para un empleado `"JN"`, cualquier día que no forme parte de su bloque de
  noche activo (ni del descanso pre/post-bloque de 2D+7N+3D ya existente) recibe el turno
  `J` (Jornada normal), no `M` ni `T`.
- [x] AC-07: Un empleado `"JN"` no cuenta para la cobertura mínima de M/T en los días que
  trabaja en `J` (mismo comportamiento que hoy tiene `"J"` respecto a `cov.M`/`cov.T`).
- [x] AC-08: Los días de descanso pre/post bloque de noche (2D antes, 3D después) se
  respetan igual que para cualquier otro empleado en rotación de noches — esta spec no
  cambia esa estructura.
- [x] AC-09: Un empleado `"JN"` nunca trabaja fin de semana ni festivo salvo que coincida
  con su bloque de noche activo (igual criterio que `"J"` para jornada normal).

### No regresión
- [x] AC-10: La suite completa (`npm run test:all`) sigue en verde, incluyendo los tests
  existentes de rotación de noches y de la preferencia `"J"`.
- [x] AC-11: El comportamiento de empleados con preferencia `"M"`, `"T"`, `"J"` o `null`
  no cambia.

> Cada criterio de aceptación debe poder responderse con SÍ o NO.

---

## Flujo del usuario

1. El ADMIN edita un empleado que hoy tiene preferencia "Jornada" y la cambia a "Jornada
   con noches".
2. Al generar el cuadrante del mes siguiente, ese empleado entra en el reparto normal de
   bloques de noche (puede tocarle un bloque de 7N según la rotación).
3. Los días que no son su bloque de noche (ni el descanso asociado), el empleado trabaja en
   turno `J`, igual que cualquier otro empleado de Jornada — nunca se le asigna M o T.
4. El resto de empleados (M, T, J sin noches) no se ven afectados por este cambio salvo por
   la redistribución natural de la rotación de noches al incorporar un nuevo elegible.

---

## Fuera de scope

- NO cambia la estructura del bloque de noche en sí (2D+7N+3D) ni sus reglas de
  transferencia por conflicto (`resolveNightBlocks`) — se reutiliza tal cual.
- NO crea una rotación de noches separada exclusiva para empleados `JN` — comparten la
  misma rotación que M/T.
- NO afecta a los contadores de balance jornadas/laborables de SPEC-014 — un turno `J` ya
  cuenta como "ocupado" en ese cálculo, igual que hoy, y `N` también; no requiere cambios
  ahí.
- NO incluye una migración automática de empleados `J` existentes a `JN` — el cambio es
  manual, por empleado, decidido por el ADMIN.

---

## Notas técnicas para los agentes

- Módulos afectados:
  - `lib/employees/business-logic.ts` L14-20 (`VALID_SHIFT_PREFERENCES`,
    `isValidShiftPreference`).
  - `prisma/schema.prisma` L76 (comentario de `shiftPreference`, no requiere migración de
    esquema porque el campo ya es `String?` libre — solo documentación/validación a nivel
    de aplicación).
  - `lib/schedules/monthly-schedule-engine.ts`: línea 180 (`eligibleForNights`, debe incluir
    `"JN"` además de excluir solo `"J"`), y los ~7 puntos que hoy comprueban
    `shiftPreference === "J"` para excluir de M/T (L498, 662, 1024, 1169, 1244, 1373, 1620)
    — revisar cada uno: para un empleado `JN`, fuera de su bloque de noche, el
    comportamiento esperado respecto a M/T es el mismo que el de `J` (excluido de M/T,
    recibe `J`), así que en la mayoría de esos puntos probablemente baste con tratar
    `"JN"` igual que `"J"` salvo en la elegibilidad de noches (L180, que es la excepción
    inversa).
  - `lib/schedules/workday-shifts.ts` L36-55 (`pickWorkdayShift`): el `if (pref === "J")
    return "J"` debe extenderse para que `"JN"` también devuelva `"J"` cuando el empleado
    no está en su bloque de noche activo ese día (la comprobación de si está en bloque de
    noche activo ya ocurre antes, en el motor principal — ver "Priority 3: night block" en
    `monthly-schedule-engine.ts` L868-876 — por lo que `pickWorkdayShift` solo se alcanza
    para días fuera del bloque).
  - UI: selector de preferencia de turno en el formulario de empleado (buscar en
    `app/admin/` o `components/` el combo que lista M/T/J hoy) y leyenda de turnos si
    aplica.
- Riesgo de regresión: medio — toca el mismo motor que SPEC-016, por lo que conviene
  secuenciar esta spec **después** de que SPEC-016 esté cerrada y su suite de regresión
  esté verde, para no mezclar dos cambios distintos en la misma zona de código a la vez.
- Dependencias externas involucradas: ninguna.

---

## Casos de test sugeridos

- Unitario: `isValidShiftPreference("JN")` → `true`.
- Unitario: empleado `JN` incluido en `eligibleForNights` junto a M/T.
- Unitario: empleado `JN` fuera de su bloque de noche activo recibe turno `J` un día
  laborable (lunes-viernes) y no cuenta para `cov.M`/`cov.T`.
- Unitario: empleado `JN` en fin de semana sin bloque de noche activo descansa (no recibe
  M/T/MF/TF), igual que un empleado `J`.
- Unitario: empleado `JN` dentro de su bloque de noche recibe `N` los 7 días y `D` en los
  2 pre-rest + 3 post-rest, igual que cualquier otro empleado en rotación de noches.
- Regresión: empleado `J` (sin noches) sigue sin aparecer nunca en `nightOrder`/
  `eligibleForNights`.
- E2E: cambiar la preferencia de un empleado a "Jornada con noches" desde el formulario de
  administración, generar un mes, y verificar en pantalla que el empleado aparece en algún
  bloque de noche a lo largo de varios meses de rotación y en `J` el resto de días
  laborables.

---

## Historial de cambios

| Fecha | Autor | Cambio |
|-------|-------|--------|
| 2026-12-01 | @orchestrator | Creación de la spec a partir de una petición del DM. DM confirma que JN comparte rotación de noches con M/T (no separada) y que fuera del bloque de noche el empleado trabaja en turno J, no M/T. Estado → `ready`, candidata a Sprint-08, a secuenciar después de SPEC-016 por tocar el mismo módulo. |
| 2026-12-02 | @backend + @frontend + @qa | Todos los AC completados en rama `sprint-8-fixes-y-jornada-noches`, secuenciada después de SPEC-016 como estaba previsto. Cambios: `VALID_SHIFT_PREFERENCES` añade `"JN"` (`lib/employees/business-logic.ts`); selector de preferencia en `app/admin/page.tsx` añade la opción "Jornada con noches"; `eligibleForNights` en `monthly-schedule-engine.ts` ya incluía `JN` sin cambios (solo excluye `"J"` explícitamente); `pickWorkdayShift` (`workday-shifts.ts`) y `pickWeekendShift` (`weekend-packs.ts`) tratan `JN` igual que `J` fuera de su bloque de noche (devuelven `J`/`D`); los 6 puntos restantes del motor que excluían `shiftPreference === "J"` de M/T (paquetes de fin de semana, reparación de cobertura, swap M↔T) se extendieron a excluir también `"JN"`, porque esas rutas son específicas de M/T y JN nunca debe recibir esos turnos fuera de su bloque nocturno. TDD: 6 tests unitarios nuevos en `generate.test.ts` (describe `SPEC-017`), verificados contra el código revertido para confirmar que detectan la regresión (JN recibía M/T en 17 de 30 días sin el fix). 1 test E2E nuevo (`tests/e2e/sprint-8.spec-017-jornada-con-noches.spec.ts`, CP-194) verifica que la opción aparece en el selector y persiste. Suite completa en verde: 540 unit (534 + 6 nuevos) + 130 e2e (1 skipped), verificado con `--workers=1`. |
| 2026-12-02 | DM | Validación manual contra una copia aislada de los datos reales de producción: Paco cambiado a JN, generado el mes y confirmado que entra en rotación de noches y trabaja en jornada normal el resto de días, nunca M/T. Durante esta validación se detectó el bug adicional de rotación de noches con manuales (ver SPEC-018). Estado → `done`, mergeada a `main` y desplegada a producción como parte del cierre de Sprint-08. |
