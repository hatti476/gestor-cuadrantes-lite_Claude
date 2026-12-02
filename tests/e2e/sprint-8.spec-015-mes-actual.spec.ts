/**
 * tests/e2e/sprint-8.spec-015-mes-actual.spec.ts
 * Sprint-08 (SPEC-015) — El cuadrante abre en el mes/año actuales, no en un
 * valor fijo (antes: Mayo 2026 hardcodeado en app/page.tsx).
 *
 * CP-191 — Al entrar en Cuadrante sin navegar, se muestra el mes/año reales
 *          del sistema (AC-01).
 * CP-192 — La navegación manual (‹/›) sigue funcionando con normalidad a
 *          partir de ese mes inicial (AC-02).
 */

import { test, expect } from "@playwright/test";
import { USERS } from "./config";
import { login, screenshotOnFail } from "./helpers";

const { admin: ADMIN } = USERS;

const MONTH_NAMES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

test("CP-191 — el cuadrante abre en el mes/año actuales, no en un valor fijo @smoke", async ({ page }) => {
  try {
    // Fecha simulada lejos de Mayo 2026 (el valor antiguo hardcodeado) para
    // que el test falle de forma inequívoca si el default vuelve a fijarse.
    const simulatedNow = new Date("2027-02-10T10:00:00.000Z");
    await page.clock.install({ time: simulatedNow });

    await login(page, ADMIN.email, ADMIN.password);
    await expect(page).toHaveURL("/");

    const expectedTitle = `${MONTH_NAMES[simulatedNow.getUTCMonth()]} ${simulatedNow.getUTCFullYear()}`;
    await expect(page.getByRole("heading", { name: expectedTitle })).toBeVisible({ timeout: 10_000 });
  } catch (e) {
    await screenshotOnFail(page, "CP-191");
    throw e;
  }
});

test("CP-192 — la navegación manual de meses sigue funcionando desde el mes actual", async ({ page }) => {
  try {
    const simulatedNow = new Date("2027-02-10T10:00:00.000Z");
    await page.clock.install({ time: simulatedNow });

    await login(page, ADMIN.email, ADMIN.password);
    await expect(page).toHaveURL("/");

    await expect(page.getByRole("heading", { name: "Febrero 2027" })).toBeVisible({ timeout: 10_000 });

    await page.getByRole("button", { name: "‹" }).click();
    await expect(page.getByRole("heading", { name: "Enero 2027" })).toBeVisible();

    await page.getByRole("button", { name: "›" }).click();
    await expect(page.getByRole("heading", { name: "Febrero 2027" })).toBeVisible();
  } catch (e) {
    await screenshotOnFail(page, "CP-192");
    throw e;
  }
});
