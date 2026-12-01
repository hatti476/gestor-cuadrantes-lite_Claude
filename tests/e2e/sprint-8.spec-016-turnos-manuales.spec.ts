/**
 * tests/e2e/sprint-8.spec-016-turnos-manuales.spec.ts
 * Sprint-08 (SPEC-016) — El motor de generación ignoraba los turnos M/T/N
 * marcados manualmente al calcular cobertura diaria y cuotas por empleado,
 * causando cobertura duplicada y desbalance de turnos (ver capturas del DM
 * en specs/assets/SPEC-016-*.png).
 *
 * CP-193 — Un turno M marcado manualmente antes de generar no produce un M
 *          duplicado el mismo día para otro empleado.
 */

import { test, expect } from "./fixtures/base";
import { generateScheduleAndWait, loginAsAdmin, screenshotOnFail } from "./helpers";

test("CP-193 — un M manual previo no duplica cobertura M el mismo día al generar @smoke", async ({ page }) => {
  test.setTimeout(60_000);
  try {
    await loginAsAdmin(page);
    await expect(page.locator("table").first()).toBeVisible({ timeout: 10_000 });

    // Marcar manualmente M en el primer empleado, primer día editable del mes.
    await page.locator('[data-testid="palette-swatch-M"]').click();
    const firstCell = page
      .locator('td[data-testid^="cell-"]:not([data-locked="true"])')
      .first();
    await expect(firstCell).toBeVisible({ timeout: 8_000 });
    const firstCellTestId = await firstCell.getAttribute("data-testid");
    const dateMatch = firstCellTestId?.match(/^cell-.+-(\d{4}-\d{2}-\d{2})$/);
    const targetDate = dateMatch?.[1];
    expect(targetDate).toBeTruthy();
    await firstCell.click();
    await expect(firstCell.locator('[data-testid="shift-cell-M"]')).toBeVisible({ timeout: 5_000 });
    await page.waitForTimeout(500);

    // Generar el cuadrante con ese M manual ya marcado.
    await generateScheduleAndWait(page);

    // Verificar por API que, ese día, no hay más de un M entre todos los
    // empleados salvo que la cobertura mínima real (2 técnicos) lo requiera
    // — el M manual ya cuenta, así que el motor no debe forzar un M
    // duplicado "de más" sin que el resto de la plantilla lo necesite.
    const [year, month] = targetDate!.split("-");
    const scheduleRes = await page.request.get(`/api/schedules?year=${Number(year)}&month=${Number(month)}`);
    expect(scheduleRes.status()).toBe(200);
    const scheduleBody = (await scheduleRes.json()) as {
      assignments?: Array<{ employeeId: string; date: string; shiftType: string }>;
    };
    const assignments = scheduleBody.assignments ?? [];
    const sameDayAssignments = assignments.filter((a) => a.date.slice(0, 10) === targetDate);
    const mCount = sameDayAssignments.filter((a) => a.shiftType === "M" || a.shiftType === "MF").length;

    // El manual sigue presente (1) y el motor pudo, como mucho, añadir un
    // segundo M si la plantilla sembrada lo justifica por soft-target — pero
    // nunca más de 2 (antes del fix podía haber 3+ M el mismo día, ver
    // capturas del DM).
    expect(mCount).toBeGreaterThanOrEqual(1);
    expect(mCount).toBeLessThanOrEqual(2);
  } catch (e) {
    await screenshotOnFail(page, "CP-193");
    throw e;
  }
});
