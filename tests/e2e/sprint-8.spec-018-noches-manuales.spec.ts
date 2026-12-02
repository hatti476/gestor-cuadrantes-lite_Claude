/**
 * tests/e2e/sprint-8.spec-018-noches-manuales.spec.ts
 * Sprint-08 (SPEC-018) — Una semana de turno N/NF marcada manualmente no se
 * tenía en cuenta por la rotación de bloques de noche: al generar, otro
 * empleado recibía N calculado los mismos días, duplicando cobertura
 * nocturna (bug reportado por el DM sobre las mismas capturas de SPEC-016).
 *
 * CP-195 — Una semana de N marcada manualmente no se duplica con otro
 *          empleado al generar el resto del cuadrante.
 */

import { test, expect } from "./fixtures/base";
import { generateScheduleAndWait, loginAsAdmin, screenshotOnFail } from "./helpers";

test("CP-195 — una semana de N manual no se duplica con otro empleado al generar @smoke", async ({ page }) => {
  test.setTimeout(60_000);
  try {
    await loginAsAdmin(page);
    await expect(page.locator("table").first()).toBeVisible({ timeout: 10_000 });

    const row = page.locator('[data-testid="schedule-grid"] tbody tr').first();

    // Pintar N manualmente en los primeros 7 días editables del primer empleado.
    await page.locator('[data-testid="palette-swatch-N"]').click();
    const cells = row.locator('td[data-testid^="cell-"]:not([data-locked="true"])');
    const total = await cells.count();
    const limit = Math.min(total, 7);
    const paintedDates: string[] = [];
    let employeeId: string | undefined;
    for (let i = 0; i < limit; i++) {
      const cell = cells.nth(i);
      const testId = await cell.getAttribute("data-testid");
      const cellMatch = testId?.match(/^cell-(.+)-(\d{4}-\d{2}-\d{2})$/);
      if (!cellMatch) continue;
      employeeId = cellMatch[1];
      await cell.click();
      await page.waitForTimeout(300);
      paintedDates.push(cellMatch[2]);
    }
    expect(paintedDates.length).toBeGreaterThanOrEqual(5);
    expect(employeeId).toBeTruthy();
    await page.waitForTimeout(500);

    await generateScheduleAndWait(page);

    // Verificar por API que, para cada día pintado manualmente, ningún OTRO
    // empleado recibió un turno N/NF ese mismo día (duplicado de cobertura
    // nocturna — el bug reportado por el DM).
    const [year, month] = paintedDates[0].split("-");
    const scheduleRes = await page.request.get(`/api/schedules?year=${Number(year)}&month=${Number(month)}`);
    expect(scheduleRes.status()).toBe(200);
    const scheduleBody = (await scheduleRes.json()) as {
      assignments?: Array<{ employeeId: string; date: string; shiftType: string }>;
    };
    const assignments = scheduleBody.assignments ?? [];

    for (const date of paintedDates) {
      const sameDayNightOthers = assignments.filter(
        (a) =>
          a.date.slice(0, 10) === date &&
          a.employeeId !== employeeId &&
          (a.shiftType === "N" || a.shiftType === "NF")
      );
      expect(
        sameDayNightOthers,
        `día ${date}: no debería haber otro empleado en N/NF (duplicado de cobertura nocturna)`
      ).toHaveLength(0);
    }
  } catch (e) {
    await screenshotOnFail(page, "CP-195");
    throw e;
  }
});
