# SPEC-015 — El cuadrante abre siempre en mayo 2026 en vez del mes actual

## Metadatos

| Campo | Valor |
|-------|-------|
| ID | SPEC-015 |
| Tipo | bug |
| Estado | done — desplegado a producción |
| Prioridad | media |
| Agentes asignados | @orchestrator, @qa, @frontend |
| Fecha de creación | 2026-12-01 |
| Sprint | Sprint-08 |

---

## Descripción

Al entrar en la pestaña "Cuadrante", la app selecciona siempre **mayo de 2026**, en vez de
abrir en el mes y año actuales. El DM tiene que navegar manualmente mes a mes cada vez que
entra para llegar al mes en curso.

---

## Contexto y antecedentes

- Detectado por el DM el 2026-12-01 durante pruebas manuales en producción.
- Causa raíz ya localizada en el código: `app/page.tsx` L252-253 inicializa el estado con
  valores fijos:
  ```ts
  const [year, setYear] = useState(2026);
  const [month, setMonth] = useState(5);
  ```
  Nunca se calculó a partir de la fecha real del sistema (`new Date()`). Parece un valor de
  desarrollo que quedó fijado y nunca se corrigió para producción.

---

## Historia de usuario

Como **usuario (ADMIN o no) que abre la pestaña Cuadrante**,
quiero **que se muestre por defecto el mes y año actuales**,
para **no tener que navegar manualmente cada vez que entro a la app**.

---

## Criterios de aceptación

- [x] AC-01: Al cargar la pestaña Cuadrante sin haber navegado antes, `year`/`month` se
  inicializan con el año y mes actuales del sistema (p. ej. `new Date()`), no con valores
  fijos.
- [x] AC-02: La navegación manual entre meses (flechas `‹`/`›`) sigue funcionando exactamente
  igual que hoy a partir de ese mes inicial.
- [x] AC-03: Si el mes actual no tiene `Schedule` generado todavía, se muestra el estado
  "No generado" normal (mismo comportamiento que al navegar manualmente a un mes sin datos) —
  no es un caso de error nuevo (comportamiento ya cubierto por la lógica existente, no
  requirió cambios).

---

## Flujo del usuario

1. El usuario inicia sesión y entra en la pestaña "Cuadrante".
2. El sistema muestra directamente el mes y año en curso (p. ej. si hoy es 2026-12-01, abre
   en diciembre de 2026), sin que el usuario tenga que pulsar nada.
3. El usuario puede seguir navegando a meses anteriores o posteriores con los controles
   existentes.

---

## Fuera de scope

- NO cambia el comportamiento de navegación entre meses, solo el valor inicial.
- NO afecta a la vista `/multi-month` ni a otras pantallas que ya calculen el mes de forma
  independiente (revisar si existen antes de implementar, pero no es objeto de esta spec si
  no están afectadas).

---

## Notas técnicas para los agentes

- Módulo afectado: `app/page.tsx` (L252-253).
- Dependencias externas involucradas: ninguna.
- Riesgo de regresión: bajo — es un cambio de 2 líneas en la inicialización de estado, sin
  tocar lógica de navegación ni de generación.
- Cuidado con tests existentes que puedan asumir el valor fijo `2026-05` como mes por
  defecto al montar `HomePage` sin navegar explícitamente — localizarlos y actualizarlos
  (es esperable que alguno exista, dado que el valor llevaba tiempo fijo).
- **Resuelto así**: en vez de reescribir cada spec E2E que asumía implícitamente "Mayo
  2026" (navegación relativa "N meses adelante", índices de columna por día fijos, datos
  sembrados solo para ese mes en `global-setup.ts`), se creó un fixture compartido
  `tests/e2e/fixtures/base.ts` que usa `page.clock.setFixedTime` para fijar la fecha del
  navegador en un instante de mayo de 2026 en (casi) todos los specs — preserva el
  comportamiento exacto que esos tests ya asumían sin tocarlos uno a uno. El único spec
  que NO usa este fixture es `tests/e2e/sprint-8.spec-015-mes-actual.spec.ts`, que importa
  `@playwright/test` directamente y fija su propia fecha simulada para verificar el AC-01
  real (mes inicial = fecha real del sistema, no un valor fijo).

---

## Casos de test sugeridos

- Test unitario/E2E: al montar la página sin interacción previa, el mes/año mostrado
  coincide con la fecha real del sistema en el momento del test (mockear `Date` si es
  necesario para que el test sea determinista).
- Test E2E @smoke: entrar en Cuadrante y verificar que el título del mes no es "Mayo 2026"
  salvo que la fecha de ejecución del test sea realmente mayo de 2026.
- Test E2E: navegar hacia atrás y hacia delante desde el mes inicial sigue funcionando.

---

## Historial de cambios

| Fecha | Autor | Cambio |
|-------|-------|--------|
| 2026-12-01 | @orchestrator | Creación de la spec a partir de un bug reportado por el DM. Causa raíz ya localizada (`app/page.tsx` L252-253). Estado → `ready`, candidata a Sprint-08. |
| 2026-12-01 | @backend + @qa | AC-01/02/03 completados en rama `sprint-8-fixes-y-jornada-noches`: `app/page.tsx` ahora inicializa `year`/`month` con `new Date()`. Nuevo test E2E dedicado `tests/e2e/sprint-8.spec-015-mes-actual.spec.ts` (CP-191/192) con fecha simulada vía `page.clock`. Se creó `tests/e2e/fixtures/base.ts` para fijar el reloj en Mayo 2026 en el resto de la suite E2E existente, que asumía ese mes implícitamente — evita reescribir ~20 specs. Suite completa en verde: 528 unit + 128 e2e (1 skipped), 0 regresiones, verificado también con `--workers=1` para descartar el flake de concurrencia preexistente (ya presente en `main` bajo 2 workers, no introducido por este cambio). Estado → `in-progress` (pendiente validación manual del DM, igual criterio que specs anteriores). |
| 2026-12-02 | DM | Validación manual contra una copia aislada de los datos reales de producción (`docker cp` del volumen, nunca contra el contenedor real): al entrar, el cuadrante abre en el mes actual en vez de mayo 2026, confirmado con los empleados reales. Estado → `done`, mergeada a `main` y desplegada a producción como parte del cierre de Sprint-08. |
