# SPEC-016 — El motor de generación ignora los turnos marcados manualmente al calcular cobertura y cuotas

## Metadatos

| Campo | Valor |
|-------|-------|
| ID | SPEC-016 |
| Tipo | bug |
| Estado | done — desplegado a producción |
| Prioridad | alta |
| Agentes asignados | @orchestrator, @qa, @devlead, @backend |
| Fecha de creación | 2026-12-01 |
| Sprint | Sprint-08 |

---

## Descripción

Cuando el ADMIN marca manualmente varios turnos de Mañana (M), Tarde (T) o Noche (N) antes
de pulsar "Generar cuadrante", el motor respeta esas celdas (no las sobreescribe), pero
**no las tiene en cuenta** al calcular la cobertura del día ni las cuotas del resto del
mes. Resultado observado por el DM:

- El motor cree que un día ya tiene M/T cubierto manualmente sigue "sin cubrir", y asigna a
  otro empleado el mismo turno ese día → turnos duplicados innecesarios.
- El reparto de M/T del resto del mes no tiene en cuenta que un empleado ya lleva varios
  turnos manuales de un tipo concreto, así que deja de respetar su preferencia real y
  descompensa el balance entre empleados (un empleado acaba con muchos más M que el resto,
  por ejemplo).

Los días libres (D), vacaciones (V) y bajas (B) marcados manualmente **sí** se respetan
correctamente en todo el cálculo — el problema es específico de M/T/N.

---

## Contexto y antecedentes

- Reportado por el DM el 2026-12-01 con capturas de un cuadrante de febrero 2027 generado
  con turnos manuales previos de M/T/N/V/B (`specs/assets/SPEC-016-antes-de-generar.png`,
  estado antes de pulsar "Generar") y el resultado tras generar
  (`specs/assets/SPEC-016-despues-de-generar.png`).
- En la captura "después", la tabla de contadores muestra a Antonio con 13 turnos de M
  frente a 2-3 del resto de empleados — el síntoma visible de que el motor no balanceó
  correctamente alrededor de sus turnos manuales de M ya existentes.
- Causa raíz localizada en `lib/schedules/monthly-schedule-engine.ts`, bucle principal día
  por día (L811-817):
  ```ts
  // Priority 1: existing / locked (manual, V, B) — skip, do not emit
  if (existingDates.has(key)) {
    // Reset consecutive tracking conservatively
    state.consecutiveShift = null;
    state.consecutiveCount = 0;
    continue;
  }
  ```
  Este `continue` salta la celda sin:
  1. Incrementar `cov.M`/`cov.T` (cobertura ya cubierta ese día) — ver `_updateState` en
     L1657-1701, que es la única función que actualiza `cov` y los contadores, y que aquí
     nunca se llama para celdas bloqueadas.
  2. Actualizar `state.mCount`/`state.tCount`/`state.weekShift` del empleado — con lo que
     los repartos y repair phases posteriores (`repairCoverage`, `repairAllDailyCoverage`,
     `trySwap`, etc., que sí leen `cov`/`state` para decidir a quién asignar) trabajan con
     datos incompletos.
- Esto es coherente con por qué V/B no presentan el problema: son ausencias que nunca
  cuentan para cobertura M/T, así que omitir la actualización de `cov`/`mCount`/`tCount` en
  esos casos es inofensivo. El bug es específico de los turnos de trabajo (M/T/N) marcados
  manualmente.
- Esta spec es puramente correctiva: no cambia ninguna regla de negocio de generación ya
  consolidada en sprints anteriores (SPEC-012 punto 3, BUG-30, BUG-36, BUG-44, etc.), solo
  corrige que esas reglas vean el estado real del mes incluyendo lo marcado a mano.

---

## Historia de usuario

Como **ADMIN que marca manualmente algunos turnos antes de generar el resto del mes**,
quiero **que el motor tenga en cuenta esos turnos manuales (M/T/N) al calcular cobertura
diaria y cuotas por empleado**,
para **que el cuadrante generado no duplique cobertura innecesariamente ni rompa el
balance de turnos de los empleados que ya tenían preferencias marcadas a mano**.

---

## Criterios de aceptación

### Cobertura diaria
- [x] AC-01: Si un empleado tiene un turno M marcado manualmente un día laborable, el motor
  no asigna un M "de más" a otro empleado ese mismo día salvo que la cobertura mínima real
  (tras contar el M manual) todavía lo requiera.
- [x] AC-02: Lo mismo para T y para N (bloques de noche) con turnos manuales.
- [x] AC-03: Los `coverageWarnings` emitidos por el motor (p. ej. "cobertura reducida")
  reflejan la cobertura real del día, incluyendo los turnos manuales ya existentes — no
  deben reportar un día como "sin cobertura" si un turno manual ya la cubre (consecuencia
  directa de que `cov.M`/`cov.T` ahora se actualizan también para celdas bloqueadas, que es
  lo que leen los warnings de cobertura).

### Cuotas y balance por empleado
- [x] AC-04: `state.mCount`/`state.tCount` (o el mecanismo que los sustituya) de un empleado
  incluyen sus turnos M/T marcados manualmente al calcular el resto del mes, de forma que
  los repair phases y el reparto general no le asignen turnos adicionales del mismo tipo
  sin tener en cuenta lo ya marcado.
- [x] AC-05: `state.weekShift` (preferencia M/T efectiva de la semana) se actualiza también
  a partir de turnos manuales, no solo de los generados por el motor.
- [x] AC-06: Regenerar un mes con varios turnos manuales de M/T/N ya marcados (reproduciendo
  el escenario de las capturas aportadas por el DM) no produce una desviación de balance
  anómala como la observada (un empleado con muchos más turnos de un tipo que el resto sin
  justificación de preferencia o rotación).

### No regresión
- [x] AC-07: La suite completa (`npm run test:all`) sigue en verde tras el fix, incluyendo
  los tests existentes de BUG-30, BUG-36, BUG-44 y SPEC-012 punto 3 relacionados con el
  motor de generación.
- [x] AC-08: El comportamiento de V/B marcados manualmente no cambia (ya era correcto).

> Cada criterio de aceptación debe poder responderse con SÍ o NO.

---

## Referencias visuales

Captura del cuadrante de febrero 2027 antes de pulsar "Generar cuadrante", con varios
turnos M/T/N/V/B marcados manualmente (resaltados con borde amarillo) en los primeros días
de cada empleado:

![Antes de generar](./assets/SPEC-016-antes-de-generar.png)

Captura tras pulsar "Generar cuadrante": los turnos manuales se respetan tal cual, pero el
resto del mes generado no los tiene en cuenta — nótese el desbalance en la tabla de
contadores (p. ej. Antonio con 13 M frente a 2-3 del resto):

![Después de generar](./assets/SPEC-016-despues-de-generar.png)

---

## Flujo del usuario

1. El ADMIN abre un mes sin generar y marca manualmente varios turnos M/T/N para distintos
   empleados en los primeros días del mes (p. ej. para respetar una preferencia puntual).
2. El ADMIN pulsa "Generar cuadrante".
3. El sistema respeta los turnos marcados manualmente (como ya hace hoy) **y además** los
   tiene en cuenta al decidir la cobertura y el reparto del resto del mes: no duplica
   cobertura en los días con turno manual, y no descompensa el balance de turnos de los
   empleados que ya tenían turnos manuales asignados.

---

## Fuera de scope

- NO cambia las reglas de negocio de generación en sí (transiciones válidas, descansos
  obligatorios, paquetes de fin de semana, rotación de noches) — solo corrige que esas
  reglas operen sobre el estado real del mes.
- NO cambia el comportamiento de V/B, que ya es correcto.
- NO incluye un rediseño de `EmpState` ni refactor más amplio del motor — el fix se limita
  a actualizar correctamente `cov`/`state` cuando se encuentra una celda bloqueada por
  turno manual.

---

## Notas técnicas para los agentes

- Módulo afectado: `lib/schedules/monthly-schedule-engine.ts`, bucle principal (L749-963),
  específicamente la rama "Priority 1" (L811-817) y la función `_updateState` (L1657-1701).
- Aproximación sugerida: cuando `existingDates.has(key)` sea true, en vez de solo `continue`,
  obtener el turno real de `options.existingAssignments` (ya se pasa al motor, ver uso en
  L307 y L975) y llamar a `_updateState` (o la lógica equivalente) con ese turno antes de
  continuar, para que `cov`, `mCount`, `tCount` y `weekShift` queden correctamente
  actualizados. Cuidado con no duplicar el tracking de `consecutiveShift`/`consecutiveCount`
  que ese bloque ya resetea deliberadamente (comentario "Reset consecutive tracking
  conservatively") — revisar si ese reset sigue siendo correcto o si también necesita
  ajustarse una vez que se cuente el turno manual.
- Riesgo de regresión: **medio-alto** — este motor tiene reglas acumuladas de muchos
  sprints (BUG-30, BUG-36, BUG-44, paquetes de fin de semana, rotación de noches, SPEC-012).
  Cualquier cambio en cómo se actualiza el estado por celdas bloqueadas puede interactuar
  con esas reglas de formas no obvias. Imprescindible TDD con los casos de las capturas del
  DM como fixture de regresión, y pasar la suite completa de `tests/unit/scheduler/`
  además de los E2E de generación.
- Dependencias externas involucradas: ninguna.

---

## Casos de test sugeridos

- Unitario: empleado con un M marcado manualmente un lunes laborable → el motor no asigna
  un M adicional a otro empleado ese día si la cobertura mínima ya está cubierta por el
  manual.
- Unitario: empleado con varios T manuales en la primera semana del mes → su `tCount`
  final del mes refleja esos turnos sumados a los generados, y el reparto no le asigna
  tantos T adicionales como si no existieran.
- Unitario: turno N manual dentro de lo que sería un bloque de noche rotativo — verificar
  que no se generan transiciones inválidas alrededor de esa celda.
- Unitario: reproducir el escenario exacto de las capturas del DM (mismos empleados,
  mismos turnos manuales previos) y verificar que el balance final de M/T entre empleados
  queda dentro de rangos razonables, no con un empleado muy por encima del resto.
- Regresión: toda la suite `tests/unit/scheduler/generate.test.ts` sigue en verde.
- E2E: marcar manualmente turnos M/T en varios empleados, generar, y verificar en pantalla
  que no hay cobertura duplicada innecesaria los días con turno manual.

---

## Historial de cambios

| Fecha | Autor | Cambio |
|-------|-------|--------|
| 2026-12-01 | @orchestrator | Creación de la spec a partir de un bug reportado por el DM, con capturas de un cuadrante real. Causa raíz ya localizada en `monthly-schedule-engine.ts` L811-817 (celdas bloqueadas no actualizan `cov`/`state`). Estado → `ready`, candidata a Sprint-08, prioridad alta por impacto funcional directo en la generación automática. |
| 2026-12-02 | @backend + @qa | Todos los AC completados en rama `sprint-8-fixes-y-jornada-noches`. Fix: en la rama "Priority 1" (celda bloqueada por manual/V/B), si `options.existingAssignments` tiene el turno real de esa celda, se llama a `_updateState` con él (actualiza `cov.M`/`cov.T`, `state.mCount`/`tCount`/`weekShift`) antes de continuar — en vez de solo resetear `consecutiveShift`/`consecutiveCount` como antes. V/B no se ven afectados porque `_updateState` únicamente actualiza contadores para M/T. TDD: 5 tests nuevos en `tests/unit/scheduler/generate.test.ts` (describe `SPEC-016`), verificados manualmente contra el código revertido (con `git stash`) para confirmar que 2 de ellos fallan sin el fix (AC-01/02 y AC-04) — usan un caso mínimo de 3 empleados para aislar la señal del ruido natural de la rotación de noches de 7 empleados, que enmascaraba el efecto en un primer intento. Test E2E nuevo `tests/e2e/sprint-8.spec-016-turnos-manuales.spec.ts` (CP-193) como smoke de integración (UI → API → BD), aunque no detecta la regresión con la misma precisión que los unitarios por el no-determinismo del motor con los 7 empleados sembrados. Suite completa en verde: 533 unit (528 + 5 nuevos) + 128 e2e (1 skipped, incluye CP-193), verificado también con `--workers=1` para evitar el flake de concurrencia preexistente documentado en SPEC-015. |
| 2026-12-02 | DM | Validación manual contra una copia aislada de los datos reales de producción: marcó manualmente una semana de M antes de generar y confirmó que el motor ya no duplica cobertura ni descompensa el balance del resto de la plantilla, reproduciendo el escenario exacto de sus capturas originales. Estado → `done`, mergeada a `main` y desplegada a producción como parte del cierre de Sprint-08. |
