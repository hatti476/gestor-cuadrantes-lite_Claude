# SPEC-018 — La rotación de bloques de noche ignora los turnos N/NF marcados manualmente

## Metadatos

| Campo | Valor |
|-------|-------|
| ID | SPEC-018 |
| Tipo | bug |
| Estado | done — desplegado a producción |
| Prioridad | alta |
| Agentes asignados | @orchestrator, @qa, @devlead, @backend |
| Fecha de creación | 2026-12-02 |
| Sprint | Sprint-08 |

---

## Descripción

Al validar manualmente el fix de SPEC-016, el DM detectó que el mismo problema de
duplicación de cobertura que afectaba a M/T también afecta a las **noches (N/NF)**: si el
ADMIN marca manualmente una semana de N/NF para un empleado antes de generar, el motor no
lo tiene en cuenta al calcular la rotación de bloques de noche del resto de la plantilla, y
acaba asignando el mismo bloque de 7 noches a **otro** empleado en esas mismas fechas —
duplicando cobertura nocturna exactamente como en las capturas originales del DM (Paco con
N/NF manual una semana de febrero 2027, duplicado con otro compañero al generar).

---

## Contexto y antecedentes

- Detectado el 2026-12-02 por el DM, reexaminando sus capturas originales de SPEC-016: en
  ellas, además de M/T manuales, Paco tenía también una semana de N/NF marcada a mano, y el
  bug de duplicación también afectaba a esa semana (otro empleado recibía N ese mismo
  bloque).
- Confirmado con tests dirigidos contra el motor que hay **tres** variantes del mismo
  problema, las tres reproducidas antes del fix:
  1. El empleado marca manualmente N/NF exactamente en los días que le tocarían por
     rotación matemática (`computeNightBlocks`) → `resolveNightBlocks`
     (`lib/schedules/night-blocks.ts`) lo trataba igual que un conflicto real (V/B) y
     transfería el bloque a otro empleado igualmente.
  2. El empleado marca manualmente N/NF una semana **arbitraria**, que no coincide con
     ningún bloque calculado para él → como nunca hay bloque propio bloqueado,
     `resolveNightBlocks` nunca interviene, y el bloque calculado de **otro** empleado cuyo
     turno natural cae esos mismos días se genera igualmente sin que nada lo detecte como
     colisión.
  3. **Encontrada al validar con una copia de los datos reales de producción** (no en los
     tests unitarios iniciales): un empleado que termina el mes anterior a mitad de su
     bloque de noche (p. ej. 5 de 7 noches) arrastra las noches restantes al mes nuevo vía
     `applyCrossMonthNightBlocks` (`lib/schedules/cross-month.ts`) — ese arrastre tampoco
     comprobaba si el día en el que continúa ya estaba reclamado por el N/NF manual de
     **otro** empleado, duplicando cobertura igualmente. Esta tercera variante solo se
     manifiesta cuando hay continuidad entre meses, por lo que no apareció en los primeros
     tests (que generaban un único mes aislado) ni se detectó hasta probar dos meses
     consecutivos reales.
- Causa raíz común a las tres: ningún punto del motor que decide la rotación de noches
  (ni `resolveNightBlocks` ni `applyCrossMonthNightBlocks`) distinguía entre "conflicto
  real" (V/B/D manual, el empleado no puede trabajar) y "confirmación manual de N/NF"
  (justo el turno que la rotación daría, o un reemplazo intencional del ADMIN) — ni
  comprobaba si los días de un bloque/continuación para un empleado chocan con el N/NF
  manual ya confirmado de **otro** empleado distinto.
- Esta spec es la continuación directa de SPEC-016 (misma causa de fondo — el motor no
  reconocía los turnos manuales como "ya resueltos" — pero en el subsistema de rotación de
  noches en vez de en la cobertura M/T) y se trata como bug adicional del mismo sprint,
  en la misma rama (`sprint-8-fixes-y-jornada-noches`).

---

## Historia de usuario

Como **ADMIN que marca manualmente una semana de noches (N/NF) para un empleado antes de
generar el resto del mes**,
quiero **que el motor de generación tenga en cuenta esa semana manual al calcular la
rotación de bloques de noche del resto de la plantilla**,
para **que no se duplique la cobertura nocturna ni se le asigne el mismo bloque a otro
empleado por error**.

---

## Criterios de aceptación

- [x] AC-01: Si un empleado marca manualmente N/NF exactamente en los días de su propio
  bloque de noche calculado por rotación, ese bloque no se transfiere a otro empleado — el
  motor reconoce que no es un conflicto, es una confirmación.
- [x] AC-02: Si un empleado marca manualmente N/NF una semana arbitraria (que no coincide
  con su propio bloque calculado), ningún otro empleado recibe un bloque de noche calculado
  que choque con esos mismos días.
- [x] AC-03: El comportamiento histórico de V/B reales (no N/NF manual) sigue causando la
  transferencia del bloque de noche a otro empleado, sin cambios.
- [x] AC-04: La suite completa (`npm run test:all`) sigue en verde, incluyendo los tests
  existentes de rotación de noches (BUG-39, BUG-43, Sprint 17/18) y de SPEC-016/SPEC-017.
- [x] AC-05: Un empleado que arrastra noches pendientes del mes anterior
  (`applyCrossMonthNightBlocks`) no continúa su bloque en un día ya reclamado por el N/NF
  manual de otro empleado en el mes nuevo.

> Cada criterio de aceptación debe poder responderse con SÍ o NO.

---

## Flujo del usuario

1. El ADMIN marca manualmente una semana de N/NF para un empleado (confirmando su propio
   bloque natural, o asignándole una semana de noche distinta a la que le tocaría).
2. El ADMIN pulsa "Generar cuadrante".
3. El sistema respeta esa semana manual (como ya hacía) **y además** no genera un bloque de
   noche calculado para ningún otro empleado que choque con esos mismos días.

---

## Fuera de scope

- NO cambia el algoritmo de rotación matemática (`computeNightBlocks`) en sí, ni la
  cadencia 2D+7N+3D.
- NO cambia el comportamiento de V/B reales, que ya transferían el bloque correctamente.
- NO incluye un mecanismo para que el ADMIN marque manualmente solo *parte* de un bloque de
  noche (p. ej. 3 de los 7 días) con una semántica especial — eso queda fuera de esta spec.

---

## Notas técnicas para los agentes

- Módulos afectados:
  - `lib/schedules/night-blocks.ts`, función `resolveNightBlocks` (L132-230) — nuevo
    parámetro opcional `manualNightDates: Set<string>` (claves `"empId|YYYY-MM-DD"` con
    turno N/NF manual confirmado). Se usa en dos puntos: (1) al decidir si el bloque del
    empleado original tiene un conflicto real, y (2) al decidir si el bloque calculado
    choca con un día ya reclamado por el N/NF manual de **otro** empleado (comparación por
    fecha, no por empleado).
  - `lib/schedules/monthly-schedule-engine.ts` (L192-209) — se calcula `manualNightDates`
    a partir de `options.existingAssignments` (ya se pasa al motor desde la API, ver
    SPEC-016) filtrando por `normalizeShift(shift) === "N"`, y se pasa tanto a
    `resolveNightBlocks` como a `applyCrossMonthNightBlocks`.
  - `lib/schedules/cross-month.ts`, función `applyCrossMonthNightBlocks` — nuevo parámetro
    opcional `manualNightDates`, usado para detener la continuación de un bloque de noche
    arrastrado del mes anterior si el día ya está reclamado por el N/NF manual de otro
    empleado en el mes nuevo (encontrado al validar con datos reales de producción,
    continuidad entre meses — no reproducible generando un único mes aislado).
- Riesgo de regresión: medio-alto — mismo módulo que tiene varios bugs históricos resueltos
  (BUG-39 máximo 2 fines de semana consecutivos, BUG-43 transferencia en cascada). TDD
  obligatorio con los dos sub-casos reproducidos como fixture de regresión, y pasar toda la
  suite de `resolveNightBlocks`/`computeNightBlocks` existente.
- Dependencias externas involucradas: ninguna.

---

## Casos de test sugeridos

- Unitario: empleado marca N/NF manual exactamente en su propio bloque calculado → el
  bloque resuelto sigue siendo suyo (no se transfiere).
- Unitario: sin el nuevo parámetro `manualNightDates` (compatibilidad), V/B reales siguen
  transfiriendo el bloque como antes.
- Unitario: empleado marca N/NF manual una semana arbitraria que no coincide con ningún
  bloque calculado propio → ningún otro empleado recibe N calculado esos días.
- Unitario: empleado con noches pendientes de arrastre del mes anterior
  (`applyCrossMonthNightBlocks`) → la continuación se detiene si el día ya está reclamado
  por el N/NF manual de otro empleado en el mes nuevo.
- E2E: pintar manualmente una semana de N en un empleado, generar, y verificar por API que
  ningún otro empleado tiene N/NF esos mismos días.

---

## Historial de cambios

| Fecha | Autor | Cambio |
|-------|-------|--------|
| 2026-12-02 | @orchestrator | Creación de la spec a partir de un bug adicional detectado por el DM al validar SPEC-016, sobre las mismas capturas originales (Paco con N/NF manual). Causa raíz localizada en `resolveNightBlocks` (`night-blocks.ts`). Tratado como continuación de SPEC-016 en la misma rama `sprint-8-fixes-y-jornada-noches`. |
| 2026-12-02 | @backend + @qa | AC-01/02/03/04 completados. Fix: `resolveNightBlocks` acepta un 4º parámetro opcional `manualNightDates`, usado para distinguir una confirmación manual de N/NF (no es conflicto) de un conflicto real (V/B/D manual), tanto para el empleado original como para los candidatos de reemplazo, y para detectar colisión por fecha entre el bloque calculado de un empleado y el N/NF manual de otro. TDD: 3 tests unitarios nuevos (describe `SPEC-018`), verificados contra el código revertido (2 de 3 fallan sin el fix). 1 test E2E nuevo (`tests/e2e/sprint-8.spec-018-noches-manuales.spec.ts`, CP-195). Suite completa en verde: 543 unit (540 + 3 nuevos) + 131 e2e (1 skipped). |
| 2026-12-02 | DM | Validación manual contra una copia de los datos reales de producción (no contra producción en sí — copia aislada en `/tmp`): se detecta una **tercera** variante del mismo bug, no cubierta por el fix anterior porque solo se manifiesta con continuidad entre meses (un empleado que termina el mes anterior a mitad de su bloque de noche y arrastra noches pendientes al mes nuevo sobre un día ya reclamado por el N/NF manual de otro empleado). AC-05 añadido. Fix: `applyCrossMonthNightBlocks` (`lib/schedules/cross-month.ts`) acepta también `manualNightDates`, deteniendo la continuación del bloque arrastrado si el día ya está reclamado por el N/NF manual de otro empleado. TDD: 2 tests unitarios nuevos en `cross-month-nights.test.ts`, verificados contra el código revertido. Re-validado en la copia de datos reales tras el fix: sin duplicados. Suite completa en verde: 545 unit (543 + 2 nuevos) + 131 e2e (1 skipped), verificado con `--workers=1`. Re-confirmado por el DM contra la misma copia de datos reales tras el fix final: sin duplicados. Estado → `done`, mergeada a `main` y desplegada a producción como parte del cierre de Sprint-08. |
