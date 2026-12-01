/**
 * Fixture base compartido por (casi) todos los specs E2E.
 *
 * SPEC-015: el mes por defecto del cuadrante (`app/page.tsx`) pasó de un
 * valor fijo ("Mayo 2026") a la fecha real del sistema. La mayoría de los
 * specs existentes fueron escritos asumiendo implícitamente ese valor fijo
 * (navegación relativa "N meses adelante/atrás desde el inicial", índices de
 * columna de día fijos, datos sembrados solo para mayo de 2026 en
 * `global-setup.ts`). Reescribirlos uno a uno para navegar explícitamente es
 * frágil y mucho más invasivo que fijar el reloj del navegador: este fixture
 * usa `page.clock.setFixedTime` (NO `page.clock.install`) para que `new
 * Date()`/`Date.now()` devuelvan siempre un instante dentro de Mayo 2026,
 * sin tocar `setTimeout`/`setInterval` — los timers reales (toasts,
 * debounces, animaciones, `page.waitForTimeout`) siguen funcionando con
 * normalidad.
 *
 * `tests/e2e/sprint-8.spec-015-mes-actual.spec.ts` (el test dedicado a
 * SPEC-015) NO usa este fixture — importa `test`/`expect` directamente de
 * `@playwright/test` y fija su propia fecha simulada, precisamente para
 * verificar que el mes inicial sigue la fecha real del sistema.
 */

import { test as base, expect } from "@playwright/test";

const FIXED_TEST_TIME = new Date("2026-05-15T10:00:00.000Z");

export const test = base.extend({
  page: async ({ page }, use) => {
    await page.clock.setFixedTime(FIXED_TEST_TIME);
    await use(page);
  },
});

export { expect };
export type { Page } from "@playwright/test";
