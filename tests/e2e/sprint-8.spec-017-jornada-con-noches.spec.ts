/**
 * tests/e2e/sprint-8.spec-017-jornada-con-noches.spec.ts
 * Sprint-08 (SPEC-017) — Nueva preferencia de turno "Jornada con noches" (JN):
 * comparte rotación de noches con M/T, y fuera de su bloque de noche trabaja
 * en turno J (jornada normal), nunca M/T.
 *
 * CP-194 — "Jornada con noches" aparece como opción en el selector de
 *          preferencia y se guarda/persiste igual que el resto.
 */

import { test, expect } from "./fixtures/base";
import { createDisposableTecnico, deleteUserByEmail, loginAsAdmin, screenshotOnFail } from "./helpers";

test("CP-194 — 'Jornada con noches' se guarda y persiste al reabrir la edición @smoke", async ({ page }) => {
  test.setTimeout(60_000);
  await loginAsAdmin(page);
  const tech = await createDisposableTecnico(page, { inactive: true });
  try {
    await page.goto("/admin");
    await expect(page.locator("table").first()).toBeVisible({ timeout: 10_000 });
    await page.getByPlaceholder("Buscar por nombre o email…").fill(tech.email);
    const row = page.locator("table tbody tr").filter({ hasText: tech.email });
    await expect(row).toHaveCount(1);
    await row.getByRole("button", { name: /^Editar$/ }).click();

    const prefSelect = page.locator('select:has(option[value="JN"])');
    await expect(prefSelect).toBeVisible({ timeout: 5_000 });
    await expect(prefSelect.locator('option[value="JN"]')).toHaveText("Jornada con noches");
    await prefSelect.selectOption("JN");

    const saveRes = page.waitForResponse(
      (r) => r.url().includes("/api/admin/users/") && r.request().method() === "PATCH"
    );
    await page.getByRole("button", { name: /^Guardar$/ }).click();
    expect((await saveRes).status()).toBe(200);

    await page.goto("/admin");
    await page.getByPlaceholder("Buscar por nombre o email…").fill(tech.email);
    await row.getByRole("button", { name: /^Editar$/ }).click();
    await expect(page.locator('select:has(option[value="JN"])')).toHaveValue("JN");
  } catch (e) {
    await screenshotOnFail(page, "CP-194");
    throw e;
  } finally {
    await deleteUserByEmail(page, tech.email);
  }
});
