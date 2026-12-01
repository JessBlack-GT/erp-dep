# Plan de implementación F0 — Restitución de YJ Nexo ERP y variantes MuniERP IA

| Campo | Valor |
|---|---|
| Documento base | `docs/munierp/auditorias/Auditoria_Maestra_Integracion_YJ_Nexo_MuniERP_IA.md` (sección 12, fase F0) |
| Repositorio / rama | `JessBlack-GT/erp-dep` · `feature/munierp-standalone` |
| Commit de partida | `2035e5d21cc4aac73258c8925713ad51a88ddf00` |
| Línea base de restitución | `49d6e59`: último commit con el ERP y la entrada municipal integrada funcionando |
| Fecha | 2026-11-30 |
| Estado | **Revisión 2.** Decisiones D-1 a D-5 aprobadas; incorpora las condiciones C-1 a C-5. **Pendiente de autorización para implementar.** No se ha modificado código. |
| Hallazgos que cierra | P0-02, P0-03, P0-04 y P2-01; parcialmente P2-05. Incluye la regresión ampliada del ERP (45 pruebas, §3.1) |

<!-- pagebreak -->

## Índice

1. Objetivo y alcance de F0
2. Restricciones, decisiones aprobadas y condiciones de aprobación (C-1 a C-5)
3. Línea base comprobada (pruebas antes de cambiar nada)
4. Mapa de dependencias entre archivos
5. Diseño de la solución: dos variantes, un código
6. Lista exacta de cambios por archivo
7. Tratamiento de las pruebas
8. GitHub Actions ampliado
9. Riesgos y mitigaciones
10. Plan de verificación
11. Plan de rollback
12. Secuencia de ejecución propuesta
13. Criterios de aceptación de F0
14. Fuera de alcance
15. Estado de preparación

<!-- pagebreak -->

# 1. Objetivo y alcance de F0

Recuperar la compilación de **YJ Nexo ERP** (web y Android) en la rama `feature/munierp-standalone` sin eliminar **MuniERP IA**. Cada aplicación pasa a ser una variante de compilación sobre el mismo código compartido.

**Objetivos autorizados:**

1. Recuperar la compilación de YJ Nexo ERP sin eliminar MuniERP IA.
2. Mantener dos variantes, web y Android, con el mismo código compartido.
3. Conservar intacto el logotipo aprobado de MuniERP IA.
4. Resolver las tres pruebas de regresión sin modificar sus expectativas.
5. Ampliar GitHub Actions para verificar ambas variantes.
6. Mantener sin cambios la autenticación, los permisos y la arquitectura municipal.
7. No sobrescribir archivos, recursos ni funcionalidades del ERP principal.

**Principio rector.** Los archivos compartidos vuelven al estado del ERP. Todo lo específico de MuniERP se **añade** en archivos o recursos propios de la variante `munierp`. Ningún archivo del ERP debe contener valores exclusivos de MuniERP como valor por defecto.

# 2. Restricciones, decisiones aprobadas y condiciones de aprobación

## 2.1 Restricciones que se respetan

- No se modifica `main`, Atlas, Render ni ningún secreto.
- No se hacen commits, push ni despliegues sin autorización expresa.
- No se modifican los archivos del logotipo aprobado (bytes idénticos; se verificará con SHA-256).
- No cambia nada en `apps/backend/src/**` (autenticación, permisos, módulo municipal).
- **No se ejecuta `npm ci` ni `npm install` en este *worktree*.** Motivo: `node_modules` es un enlace (*junction*) a `..\erp-dep-munierp\node_modules`. Una instalación borraría o reescribiría las dependencias de **otro** *worktree* (rama `integration/munierp-android-qa`). F0 no añade ninguna dependencia.
- Se comprobó que `package-lock.json` es idéntico en ambos *worktrees* (SHA-256 `0d2e8d9b…bdf0d`). Las dependencias enlazadas corresponden exactamente a las de esta rama, así que las pruebas locales son válidas sin reinstalar.

## 2.2 Decisiones (aprobadas en la revisión del plan)

| N.º | Decisión | Opción aprobada | Alternativa descartada |
|---|---|---|---|
| D-1 ✔ | `applicationId` de la variante Android `munierp` | **`com.munierp.ia.qa`** durante F0. Así los APK QA ya instalados se siguen actualizando. `com.munierp.ia` se reserva para producción (F5). | `com.munierp.ia` ahora (obliga a desinstalar el APK QA actual) |
| D-2 ✔ | Mecanismo Android | **`productFlavors` `yjnexo` / `munierp`**, con una variante por invocación de Gradle y guardia que lo exige | Variable de entorno sin *flavors* (menos estándar) |
| D-3 ✔ | Ubicación del icono `munierp_brand.png` | **Dejarlo donde está** (`src/main/res/drawable-nodpi`), sin mover ni tocar el archivo. Solo la variante `munierp` lo referencia. | Moverlo a `src/munierp/res` con `git mv`; los bytes no cambian, pero hay más superficie de cambio |
| D-4 ✔ | Nombre del workflow | **Mantener** `.github/workflows/munierp-standalone-qa.yml` y ampliarlo; cambiar el nombre visible a «YJ Nexo + MuniERP IA — CI de variantes» | Crear un archivo nuevo y retirar el actual |
| D-5 ✔ | Job Android en CI | **Incluirlo**, con un keystore de depuración desechable generado en el propio job (sin secretos) | Dejar Android solo como verificación local |

## 2.3 Condiciones de aprobación

| N.º | Condición | Cómo la cumple el plan | Estado |
|---|---|---|---|
| C-1 | Comparar `49d6e59` con el `main` actual; no restaurar archivos antiguos a ciegas ni perder funcionalidades posteriores | Comparación archivo por archivo de `main` → `49d6e59` → `2035e5d` (§3.2). Cada archivo se integra de forma **selectiva**: se conserva todo lo de `main`, lo correcto de `49d6e59` y las mejoras posteriores a `49d6e59` | **[HECHO]** comparación completada |
| C-2 | Comprobar los tres fallos de `m01.frontend` contra `main` y documentar su origen, sin modificar ni desactivar pruebas | Se ejecutaron contra `main`, `49d6e59` y `2035e5d`. Fallan en los tres. Origen: commit `d5b64b0` de `main` (§3.3). Se registran como hallazgo ERP-PRE-01, fuera de F0 | **[HECHO]** origen documentado |
| C-3 | Conservar `com.munierp.ia.qa`, verificar la compatibilidad del certificado y definir un `versionCode` incremental | Certificado del APK QA instalado = certificado del `debug.keystore` local (§5.5). La variante `munierp` conserva esa firma. Nuevo `versionCode` obligatorio y estrictamente creciente con guardia | **[HECHO]** verificado; estrategia definida |
| C-4 | No usar `git reset --hard` ni eliminar recursos sin autorización explícita | Rollback reescrito (§11): solo `git restore` sobre cambios propios no confirmados, `git revert` para commits y ninguna eliminación sin autorización expresa | Incorporado |
| C-5 | Logotipo aprobado exactamente igual; Render y Atlas intactos | SHA-256 de referencia registrados (§2.4) y verificados antes y después (V-03). F0 no toca Render, Atlas, variables ni secretos | Incorporado |

## 2.4 Huella de referencia del logotipo aprobado (C-5)

Valores calculados el 2026-11-30 sobre el commit `2035e5d`. Tras la implementación deben ser **idénticos**.

| Archivo | SHA-256 |
|---|---|
| `apps/frontend/src/assets/munierp-horizontal-approved.png` | `1e3ccb45e3d4ea8b22db071f374fe8c66075742debdd7e62b7e4a31170bda23c` |
| `apps/frontend/src/assets/munierp-isotipo-approved.png` | `ba356afb54e49c3018f2b906bc1811af5e377641025b30a09225f50fff102225` |
| `apps/frontend/assets/munierp-horizontal-approved.svg` | `241623b2785148bf835fa803f9993e3cb87b46cc492e17b2e8aeb6aa02e3d67b` |
| `apps/frontend/assets/munierp-favicon.svg` | `897b3e7ab92e880cf0d9b311c6e2ceecae823e59dc0bec3644c7f65bf026e8e2` |
| `apps/frontend/android/app/src/main/res/drawable-nodpi/munierp_brand.png` | `ba356afb54e49c3018f2b906bc1811af5e377641025b30a09225f50fff102225` (mismo contenido que el isotipo) |

**Servicios externos (C-5).** `yj-nexo-api` despliega desde `main` y `yj-nexo-munierp-qa` desde `integration/munierp-atlas-qa`; ninguno despliega desde esta rama. F0 no modifica ni crea servicios de Render, no cambia variables ni secretos y no se conecta a Atlas. Ninguna prueba de F0 requiere red ni credenciales.

<!-- pagebreak -->

# 3. Línea base comprobada (pruebas antes de cambiar nada)

Todas las ejecuciones son locales, sin credenciales, sin Atlas y sin red.

| Prueba | Resultado en `2035e5d` | Lectura |
|---|---|---|
| Backend: `tests/municipal/**` + `src/tests/app.test.js` | 295 aprobadas, 22 pendientes, 0 fallidas | Las pendientes requieren Mongo real; F0 no toca el backend |
| Backend: suite completa (`npm test --workspace apps/backend`) | **1 244 aprobadas, 22 pendientes, 0 fallidas** | Referencia para «sin regresión» |
| Frontend: suite completa (`npm test --workspace apps/frontend`, sin filtros) | **47 suites: 35 aprobadas, 12 fallidas. 412 pruebas: 358 aprobadas, 45 fallidas, 9 pendientes (*todo*)** | Referencia para «sin regresión» |
| Frontend: subconjunto `municipal*` | 102 aprobadas, 3 fallidas (`municipal.android-launch.test.js:21`; `municipal.android-target.test.js:9,18`) | Las tres regresiones P0-03 |
| `check-munierp-standalone.cjs` | Correcto | Verifica la sustitución; se adaptará (§7) |
| `build:web` | Correcto; *bundle* solo MuniERP | Confirma P0-02 |

## 3.1 Hallazgo nuevo: la regresión del ERP es mayor que la detectada en la auditoría

**[HECHO]** La suite completa del frontend tiene **45 pruebas fallidas en 12 suites**, no solo las 3 municipales. La auditoría solo había ejecutado las pruebas `municipal*`. El CI actual no ejecuta ninguna de estas pruebas (P0-04).

| Grupo | Pruebas | Causa comprobada (mensaje de error) |
|---|---|---|
| Clientes HTTP del ERP: M03 `customers.api`, M04 `suppliers.api`, M05 `products.api`, M06 `inventory.api`, `sales.api` (contrato de cliente real) | 29 | `Authorization` llega `undefined`. El token se guarda con la clave `accessToken`, pero `api.js` lo busca con el prefijo `munierp-atlas-qa:`, que `api-target.js:16-22` impone siempre |
| Sesión y navegación: `login.test.js`, `m01.sessions.test.js`, `auth-navigation.test.js`, `m01.frontend` (invalidación de API, UI-04, permisos, cierre y renovación de sesión) | 9 | Igual: sesión persistida o leída con claves prefijadas |
| `password-recovery.test.js` | 1 | `linking` es `undefined`: `App.js` ya no lo exporta (`tests/password-recovery.test.js:9`, `:81`) |
| Regresiones Android: `municipal.android-launch`, `municipal.android-target` | 3 | P0-03 (nombre y prefijo) |
| `m01.frontend`: «detail confirms status before sending», «roles distinguish protected system…», «roles read only hides create/edit» | 3 | «Unable to find an element with text…». **No** está relacionado con MuniERP. **[HECHO]** Preexistentes en `main` (§3.3, hallazgo ERP-PRE-01) |

**Consecuencia:** al restituir `api-target.js` y `App.js` (paso S-2) deben volver a pasar **42 de las 45**. Las 3 restantes son preexistentes en `main` (§3.3) y no se modifican ni se desactivan.

**Nota de método.** Las comparaciones con `main` y `49d6e59` se hicieron en copias temporales fuera del repositorio: `git archive` en el *scratchpad* con enlaces de solo uso a las mismas dependencias. Al terminar se retiraron primero los enlaces y después las copias, comprobando que las dependencias compartidas seguían intactas. No se creó ningún *worktree* ni rama, y no se instaló nada.

## 3.2 Comparación `main` → `49d6e59` → `2035e5d` (C-1)

**[HECHO]** `main` local = `origin/main` = `d5b64b0`, comprobado con `git ls-remote` (solo lectura). `main` es antecesor directo de `49d6e59` (base común `d5b64b0`). Hay 20 commits de `main` a `49d6e59` y **0 commits nuevos en `main`** desde entonces. Por tanto, `49d6e59` ya contiene todo lo de `main`, y ninguna funcionalidad de `main` se pierde por tomar `49d6e59` como referencia. **Sí** hay mejoras posteriores a `49d6e59`, en la fase standalone, que deben conservarse: por eso la restitución es **selectiva**, no una copia del archivo antiguo.

| Archivo | `main` → `49d6e59` (se conserva) | `49d6e59` → `2035e5d` | Resultado F0 |
|---|---|---|---|
| `src/app/App.js` | Añade `MunicipalAccessProvider` y la ruta `municipal` (+5/−1) | Sustituido por la reexportación de MuniERP (+3/−58) | Contenido de `49d6e59` = `main` + entrada Municipal. Nada de `main` se pierde |
| `src/constants/api-target.js` | Archivo nuevo (no existe en `main`): destinos QA y prefijo de sesión | Fuerza el modo QA y `Platform` | `49d6e59` + bloque `munierpUrl` (§5.4) |
| `src/constants/index.js`, `src/services/api.js` | Claves de sesión según `API_TARGET`; 403 municipal aislado | Sin cambios | Sin cambios |
| `app.json` | **Corrige un fallo de arranque de `main`:** `name` pasa de «YJ Nexo» a «ERPSystem», el nombre que pide `MainActivity` (commit `6be0204`) | `displayName` → «MuniERP IA»; se quita el BOM | `name` «ERPSystem» (se mantiene la corrección) y `displayName` «YJ Nexo». Se restituye **también el BOM** que tenía `main` y `49d6e59` |
| `res/values/strings.xml` | Añade `qa_app_name` «YJ Nexo QA» | Textos de MuniERP | Contenido de `49d6e59`; los textos de MuniERP pasan al *flavor* |
| `AndroidManifest.xml` | Etiqueta por *placeholder* `${yjNexoAppLabel}` (modo QA heredado) | Icono MuniERP; nombres de clase totalmente cualificados | *Placeholder* de etiqueta (de `49d6e59`) + **nombres cualificados (mejora posterior, se conserva)** + icono por *placeholder* |
| `scripts/web.cjs` | `define` de las variables QA; `fallback` del servidor de desarrollo | Título y *favicon* de MuniERP para todos | Todo lo de `49d6e59` + título y *favicon* de MuniERP **solo** en `APP_VARIANT=munierp` |
| `metro.config.js` | `cacheVersion` según el entorno QA | Resolución `realpath` (mejora, se conserva) y `cacheVersion` fijo | `realpath` (posterior) + `cacheVersion` según entorno (de `49d6e59`), ampliado con variante y URL |
| `babel.config.js` | Inyección de las variables QA en `api-target.js` | Añade `MUNIERP_STANDALONE_API_BASE_URL` | Se conservan ambas y se añade `YJ_APP_VARIANT` |
| `android/app/build.gradle` | Modo QA heredado (firma `municipalQa`, `versionCode` QA, input de caché) | `applicationId` MuniERP fijo; input `munierpStandaloneApiBaseUrl` | Todo lo de `49d6e59` + input posterior + *flavors* + `versionCode` MuniERP (§5.5) |
| `index.js`, `src/web.jsx`, `MainApplication.java` | Sin cambios | Sin cambios | Sin cambios, salvo `getJSMainModuleName()` (#18) |
| Archivos fuera de la lista (`Input.js`, `features/**`, logotipo, `MunicipalStandalone*`) | — | Mejoras posteriores | Se conservan íntegros |

**Procedimiento seguro (C-1).** Ningún archivo se sobrescribe con `git checkout 49d6e59 -- archivo`. Cada archivo se edita sobre su versión actual, aplicando solo las líneas de la tabla. Tras cada paso, `git diff main -- <archivo>` y `git diff 49d6e59 -- <archivo>` deben mostrar únicamente las diferencias esperadas.

## 3.3 Origen de los tres fallos de `m01.frontend` (C-2)

**[HECHO]** Ejecución aislada de `tests/m01.frontend.test.js`:

| Revisión | Resultado | Fallos |
|---|---|---|
| `main` (`d5b64b0`) | 17 aprobadas, 4 fallidas | Los 3 de abajo + «users loading and list» |
| `49d6e59` | 17 aprobadas, 4 fallidas | Igual que `main` |
| `2035e5d` (en el *worktree*) | 18 aprobadas, 3 fallidas | Los 3 de abajo |

| Prueba | Expectativa | Interfaz actual | Origen |
|---|---|---|---|
| `tests/m01.frontend.test.js:193-200` «detail confirms status before sending» | Texto «Estado: inactive» | `features/users/index.js` dejó de mostrar `Estado: {item.status}` | Commit `d5b64b0` (2026-10-07, «publish validated frontend and Android setup»), en `main` |
| `tests/m01.frontend.test.js:215-220` «roles distinguish protected system…» | Texto «user — Sistema protegido» | `features/roles/index.js:172` muestra «Sistema protegido» como insignia separada (`label=…`) | Mismo commit `d5b64b0` |
| `m01.frontend` «roles read only hides create/edit» | Mismo texto | Misma insignia | Mismo commit `d5b64b0` |

**Conclusión.** Las pruebas son de `88249bd` (2026-09-29). El rediseño de `d5b64b0` cambió los textos sin actualizarlas. Es una **divergencia preexistente entre la interfaz del ERP y sus pruebas**, presente en `main` y ajena a MuniERP y a la fase standalone. Se registra como hallazgo **ERP-PRE-01**.

**«users loading and list».** Falla en las copias de `main` y `49d6e59`, pero pasa en el *worktree* y pasa en la copia si se ejecuta sola. **[PENDIENTE]** Parece una prueba sensible al tiempo o al orden de ejecución; se vigilará en CI, sin modificarla.

**Tratamiento en F0.** No se modifican ni se desactivan (ni `skip`, ni `test.failing`, ni exclusión en CI). El CI las ejecutará y las mostrará en rojo mientras ERP-PRE-01 siga abierto. Corregirlas exige decidir si la interfaz nueva es la correcta, lo que corresponde al responsable del ERP (decisión **D-6**, fuera de F0 y no bloqueante para implementarla).

# 4. Mapa de dependencias entre archivos

## 4.1 Cadena de arranque actual

```
Android release:  Gradle react{} (entryFile por defecto: index.js)
                    └─ index.js ── AppRegistry.registerComponent(app.json.name="ERPSystem", App)
                         └─ src/app/App.js ──► MunicipalStandaloneApp   ← SUSTITUIDO
Android nativo:   MainActivity.getMainComponentName() = "ERPSystem"
                  MainApplication.getJSMainModuleName() = "index"   (solo debug / Metro)
Web:              scripts/web.cjs ── esbuild entry src/web.jsx
                    └─ src/web.jsx ── App ──► MunicipalStandaloneApp   ← SUSTITUIDO
Destino de API:   src/constants/api-target.js  (Babel inyecta process.env.* en Android;
                                                esbuild 'define' en web)
                    ├─ src/constants/index.js  → STORAGE_KEYS (prefijo de sesión)
                    └─ src/services/api.js     → apiClient.baseURL
                         └─ features/municipal/municipalApi.js (deriva /api/municipal/v1)
```

## 4.2 Quién depende de cada archivo afectado

| Archivo | Lo consumen | Efecto de restituirlo |
|---|---|---|
| `src/app/App.js` | `index.js`, `src/web.jsx`, `tests/password-recovery.test.js` (importa `linking`), `scripts/check-munierp-standalone.cjs`, `tests/municipal.standalone.test.js` | Vuelve el ERP con la entrada Municipal integrada (versión `49d6e59`). `linking` vuelve a exportarse. |
| `src/constants/api-target.js` | `src/constants/index.js`, `src/services/api.js`, `babel.config.js` (por ruta), `tests/municipal.android-target.test.js`, `tests/municipal.android-session.test.js` (mock), `check-munierp-standalone.cjs`, `tests/municipal.standalone*.test.js` | El ERP recupera `__DEV__`, QA local y URL configurable. MuniERP recibe su URL solo cuando la variante es `munierp`. |
| `app.json` | `index.js` (`name`), `tests/municipal.android-launch.test.js` (`displayName`), check | `displayName` vuelve a «YJ Nexo»; `name` «ERPSystem» no cambia (lo exige `MainActivity`) |
| `android/app/build.gradle` | `scripts/build-munierp-android-qa.ps1` (`:app:assembleRelease`, `apk/release/app-release.apk`, paquete `com.erpsystem`), `scripts/build-munierp-standalone-qa.ps1` (`assembleRelease`, `com.munierp.ia.qa`), check, pruebas standalone | Con *flavors* cambian los nombres de tarea y las rutas de salida. **Ambos scripts PowerShell deben actualizarse.** |
| `res/values/strings.xml`, `AndroidManifest.xml` | Etiqueta e icono de cualquier compilación | Vuelven al ERP; MuniERP usa recursos del *flavor* |
| `scripts/web.cjs` | `npm run build:web` / `web`, CI, comando de compilación documentado para Render QA, `municipal-local-qa.cjs:14` (sirve `apps/frontend/dist`) | Por defecto compila el ERP; `APP_VARIANT=munierp` compila MuniERP en el mismo `dist/` |
| `metro.config.js` | Metro (desarrollo y *bundle* Android) | Se conserva `realpath` y se restituye una clave de caché dependiente del entorno |
| `babel.config.js` | Jest, Metro y *bundle* Android | Se añade la inyección de `YJ_APP_VARIANT` en `api-target.js` |
| `MainApplication.java` | Arranque nativo (debug con Metro) | Módulo JS por *flavor* vía `BuildConfig` |

## 4.3 Hallazgo adicional durante el análisis

**[HECHO]** `tests/password-recovery.test.js:9` importa `linking` desde `src/app/App.js`. La versión actual de `App.js` ya no lo exporta, así que esa prueba del ERP depende de la restitución.

**[HECHO]** `src/constants/index.js:12-16` y `src/services/api.js` construyen las claves de sesión con `API_TARGET.sessionPrefix`. Como `api-target.js` fuerza hoy el modo QA, todo el cliente del ERP usa claves prefijadas. Esa es la causa de la mayoría de los 45 fallos de §3.1.

<!-- pagebreak -->

# 5. Diseño de la solución: dos variantes, un código

## 5.1 Variantes

| Variante | Web | Android | Entrada JS | Destino de API por defecto |
|---|---|---|---|---|
| `yjnexo` (por defecto) | `APP_VARIANT` sin definir o `yjnexo` | *flavor* `yjnexo`, `com.erpsystem`, «YJ Nexo», `@mipmap/ic_launcher` | `index.js` / `src/web.jsx` → `App.js` (ERP + entrada Municipal) | `https://yj-nexo-api.onrender.com/api/v1`, o el modo QA heredado |
| `munierp` | `APP_VARIANT=munierp` | *flavor* `munierp`, `com.munierp.ia.qa` (D-1), «MuniERP IA», `@drawable/munierp_brand` | `index.munierp.js` / `src/web-munierp.jsx` → `MunicipalStandaloneApp` | Web: `/api/v1` del mismo origen. Android: `MUNIERP_STANDALONE_API_BASE_URL`, **obligatoria** |

**Lo que comparten** (sin duplicar): `AuthContext`, `services/api.js`, `features/municipal/**`, `components/common`, `theme`, navegación municipal y backend.

## 5.2 Selección de variante en Android

- **Recursos e identificador:** `productFlavors` con `flavorDimensions "app"`.
- **Entrada JS en *release*:** se configura por tarea. `createBundleMunierpReleaseJsAndAssets` recibe `entryFile = index.munierp.js`, y la de `yjnexo` conserva `index.js`.
- **Entrada JS en *debug*:** `buildConfigField "String", "JS_MAIN_MODULE"` (`"index"` / `"index.munierp"`), que lee `MainApplication.getJSMainModuleName()`.
- **Destino de API:** se inyecta con Babel en el momento del *bundle* y depende de variables de entorno del proceso. Por eso **una invocación de Gradle compila una sola variante**. Una guardia en `gradle.taskGraph.whenReady` lo impone:
  - Tareas `munierp` exigen `YJ_APP_VARIANT=munierp` y una `MUNIERP_STANDALONE_API_BASE_URL` HTTPS válida.
  - Tareas `yjnexo` exigen que `YJ_APP_VARIANT` esté vacío o valga `yjnexo`, y que `MUNIERP_STANDALONE_API_BASE_URL` no esté definida.
  - El modo QA heredado (`YJ_NEXO_ATLAS_QA_ANDROID_RELEASE=1`, firma `municipalQa`) solo se admite con `yjnexo`.
- `react { debuggableVariants = ["yjnexoDebug", "munierpDebug"] }`. Sin esto, el *plugin* de React Native empaquetaría JS también en *debug* al haber *flavors*.

## 5.3 Selección de variante en web

`scripts/web.cjs` lee `APP_VARIANT`:

| Variante | Entrada | Título | Favicon | API por defecto |
|---|---|---|---|---|
| `yjnexo` | `src/web.jsx` | «ERP · Clientes» (idéntico a `49d6e59`) | Sin *favicon* (idéntico a `49d6e59`) | `https://yj-nexo-api.onrender.com/api/v1` |
| `munierp` | `src/web-munierp.jsx` | «MuniERP IA · Gestión municipal» | `assets/munierp-favicon.svg` | `/api/v1` |

Para cualquier otro valor de `APP_VARIANT`, el script falla con un error explícito.

## 5.4 Destino de API (`api-target.js`)

Se restituye la versión `49d6e59` (configurable, sin `Platform`) con un único añadido:

```
const munierpUrl = process.env.YJ_APP_VARIANT === 'munierp'
  ? process.env.MUNIERP_STANDALONE_API_BASE_URL : '';
API_TARGET = getApiTarget({
  dev: typeof __DEV__ === 'undefined' || __DEV__,
  atlasQaUrl: process.env.YJ_NEXO_BUNDLED_ANDROID_QA_URL || munierpUrl,
  localQa: process.env.YJ_NEXO_LOCAL_QA === '1',
  configuredUrl: process.env.EXPO_PUBLIC_API_BASE_URL || process.env.PUBLIC_API_BASE_URL,
});
```

- La función `getApiTarget` no cambia, así que se conservan sus contratos probados.
- Babel inyecta `YJ_APP_VARIANT` y `MUNIERP_STANDALONE_API_BASE_URL` (cadena vacía si faltan). `web.cjs` los define en esbuild.
- En la variante `yjnexo`, ninguna URL de MuniERP puede filtrarse aunque la variable exista en el entorno.

## 5.5 Firma y `versionCode` de la variante `munierp` (C-3)

**[HECHO] Compatibilidad de la firma.** Se compararon el APK QA ya distribuido y el keystore local:

| Elemento | Valor |
|---|---|
| APK de referencia | `..\apk-munierp-standalone\MuniERP-IA-Standalone-QA-20261123-161534.apk` |
| Paquete / versión | `com.munierp.ia.qa` · `versionCode 1` · `versionName 1.0` · etiqueta «MuniERP IA» |
| Certificado del APK (`apksigner verify --print-certs`) | DN `CN=MuniERP IA QA, OU=Development, O=MuniERP IA, C=MX` · SHA-256 `26c11d59f1bfadceeefd97264b0cff1b7f7533eead2d7bb4026b5d7f9a0241a2` |
| Keystore local (`keytool -list -v`, solo lectura) | `apps/frontend/android/app/debug.keystore`, alias `androiddebugkey`, mismo DN y **mismo SHA-256** |
| Control de versiones | Ignorado por Git (`.gitignore`); **solo existe en este *worktree*** (no está en `erp-dep-munierp`) |

La huella SHA-256 de un certificado es pública: identifica la firma, pero no permite firmar. No es una credencial.

**Diseño:**

1. La variante `munierp` conserva `signingConfigs.debug`, es decir, el mismo `android/app/debug.keystore`. Los APK nuevos se pueden instalar como actualización sobre los existentes.
2. `build-munierp-standalone-qa.ps1` compara la huella del APK generado con `26c11d59…41a2`. Si no coincide, se detiene antes de exportarlo. Esto evita distribuir un APK que no podría actualizar a los instalados.
3. El modo QA heredado de YJ Nexo (`com.erpsystem`, `YJ_NEXO_QA_KEYSTORE`, último `v6` en `apk-munierp-qa`) no cambia y solo se admite con la variante `yjnexo`.
4. Los APK del CI se firman con un keystore desechable. **No** son compatibles con los instalados ni se distribuyen.

**[RIESGO] R-13.** Si se pierde `debug.keystore`, ningún APK futuro podrá actualizar los instalados y habría que desinstalar. **Recomendación** (acción del responsable, fuera de F0): guardar una copia cifrada del keystore fuera del repositorio. F0 no copia, mueve ni modifica el keystore.

**Estrategia de `versionCode` incremental:**

| Regla | Detalle |
|---|---|
| Variable | `MUNIERP_QA_VERSION_CODE`, **obligatoria** en tareas `munierp…Release` (guardia Gradle). Debe ser un entero de 2 a 2 100 000 000 |
| Cálculo automático | El script lee con `aapt dump badging` el `versionCode` de todos los APK de `apk-munierp-standalone` y usa **máximo + 1**. Hoy el máximo es 1, así que la primera versión F0 será **2** |
| Validación | Rechaza un valor menor o igual al máximo existente. Comprueba en el APK final que `versionCode` coincide |
| `versionName` | `1.0-munierp-qa.<N>` |
| Nombre de archivo | `MuniERP-IA-QA-v<N>-<fecha>.apk`. Los APK anteriores **no se borran ni se sobrescriben** |
| Variante `yjnexo` | Sin cambios: `versionCode 1` normal, o `YJ_NEXO_QA_VERSION_CODE` en el modo QA heredado |
| Producción (F5) | Esquema independiente con su propio keystore; fuera de F0 |

<!-- pagebreak -->

# 6. Lista exacta de cambios por archivo

**Leyenda:** **R\*** restitución **selectiva** según §3.2 (nunca copia del archivo antiguo), **M** modificar, **N** nuevo, **=** sin cambios.

## 6.1 Frontend: entradas y configuración

| # | Archivo | Tipo | Cambio |
|---|---|---|---|
| 1 | `apps/frontend/src/app/App.js` | R\* | Contenido equivalente a `49d6e59` (= `main` + entrada Municipal, §3.2): proveedores, *linking* con `Municipal: 'municipal'`, `MunicipalAccessProvider` y `MainNavigator` |
| 2 | `apps/frontend/index.js` | = | Sin cambios; sigue registrando `App` como «ERPSystem» |
| 3 | `apps/frontend/index.munierp.js` | N | `import 'react-native-gesture-handler'`; registra `MunicipalStandaloneApp` con `app.json.name` («ERPSystem», el nombre que pide `MainActivity`) |
| 4 | `apps/frontend/src/web.jsx` | = | Sin cambios (importa `App`, que vuelve a ser el ERP) |
| 5 | `apps/frontend/src/web-munierp.jsx` | N | Igual que `web.jsx`, pero renderiza `MunicipalStandaloneApp` |
| 6 | `apps/frontend/src/app/MunicipalStandaloneApp.js` y `src/app/municipal/*`, `src/app/navigation/MunicipalStandaloneNavigator.js` | = | Se conservan íntegros |
| 7 | `apps/frontend/src/constants/api-target.js` | R\* + M | Versión `49d6e59` más el bloque `munierpUrl` (§5.4) |
| 8 | `apps/frontend/src/constants/index.js`, `src/services/api.js` | = | Sin cambios (ya consumen `API_TARGET`) |
| 9 | `apps/frontend/babel.config.js` | M | Añadir la inyección de `process.env.YJ_APP_VARIANT`; conservar las existentes. Lanzar un error si `MUNIERP_STANDALONE_API_BASE_URL` está definida y la variante no es `munierp`. |
| 10 | `apps/frontend/metro.config.js` | M | Conservar `realpath`. `cacheVersion = 'yj-nexo-' + variante + '-' + atlas/standard + '-' + local-qa + '-' + hash corto de la URL MuniERP` |
| 11 | `apps/frontend/scripts/web.cjs` | M | `APP_VARIANT` (§5.3); `define` de `YJ_APP_VARIANT` y `MUNIERP_STANDALONE_API_BASE_URL` (''); HTML y *favicon* por variante; error ante una variante desconocida |
| 12 | `apps/frontend/app.json` | R\* | `"displayName": "YJ Nexo"`; se mantiene `"name": "ERPSystem"` (corrección de arranque posterior a `main`) y se restituye el BOM original |

## 6.2 Android

| # | Archivo | Tipo | Cambio |
|---|---|---|---|
| 13 | `android/app/build.gradle` | M | `defaultConfig.applicationId "com.erpsystem"`. `flavorDimensions "app"`; `productFlavors { yjnexo { dimension "app"; applicationId "com.erpsystem"; buildConfigField JS_MAIN_MODULE "index"; manifestPlaceholders appIcon "@mipmap/ic_launcher", appRoundIcon "@mipmap/ic_launcher_round" } munierp { dimension "app"; applicationId "com.munierp.ia.qa"; buildConfigField JS_MAIN_MODULE "index.munierp"; appIcon/appRoundIcon "@drawable/munierp_brand" } }`. `entryFile` por tarea de *bundle*; `debuggableVariants`; guardia de variante (§5.2); inputs de caché con variante y URL. Se conservan `namespace`, firmas y el modo QA heredado (solo `yjnexo`). `munierp`: `versionCode`/`versionName` desde `MUNIERP_QA_VERSION_CODE`, obligatorio en *release* (§5.5); firma `signingConfigs.debug` sin cambios. |
| 14 | `android/app/src/main/AndroidManifest.xml` | M | `android:icon="${appIcon}"` y `android:roundIcon="${appRoundIcon}"`. Se conservan `com.erpsystem.MainApplication`/`MainActivity` totalmente cualificados (necesarios con `applicationId` distinto del `namespace`) y `${yjNexoAppLabel}` |
| 15 | `android/app/src/main/res/values/strings.xml` | R\* | «YJ Nexo» / «YJ Nexo QA» |
| 16 | `android/app/src/munierp/res/values/strings.xml` | N | «MuniERP IA» / «MuniERP IA QA» (los recursos del *flavor* prevalecen sobre `main`) |
| 17 | `android/app/src/main/res/drawable-nodpi/munierp_brand.png` | = | **Intacto** (D-3). Solo lo referencia la variante `munierp` |
| 18 | `android/app/src/main/java/com/erpsystem/MainApplication.java` | M | `getJSMainModuleName()` devuelve `BuildConfig.JS_MAIN_MODULE` (antes `"index"`). `MainActivity.java` no cambia |

## 6.3 Scripts de compilación Android

| # | Archivo | Tipo | Cambio |
|---|---|---|---|
| 19 | `apps/frontend/scripts/build-munierp-android-qa.ps1` (QA heredado del ERP) | M | `:app:assembleYjnexoRelease`; ruta `apk\yjnexo\release\app-yjnexo-release.apk`; fija `YJ_APP_VARIANT=yjnexo` y limpia `MUNIERP_STANDALONE_API_BASE_URL`. Las comprobaciones de paquete `com.erpsystem` y etiqueta «YJ Nexo QA» no cambian. |
| 20 | `apps/frontend/scripts/build-munierp-standalone-qa.ps1` | M | `:app:assembleMunierpRelease`; ruta `apk\munierp\release\app-munierp-release.apk`; fija `YJ_APP_VARIANT=munierp`. Se conservan la validación de la URL y las comprobaciones de paquete, etiqueta, firma y *bundle*. **Nuevo:** cálculo y validación de `versionCode` (máximo + 1), comprobación de la huella `26c11d59…41a2` y nombre `MuniERP-IA-QA-v<N>-<fecha>.apk`, sin borrar APK previos. El valor por defecto de `-ApiBaseUrl` no cambia en F0 (su retirada es F3). |

## 6.4 Comprobaciones, pruebas y CI

| # | Archivo | Tipo | Cambio |
|---|---|---|---|
| 21 | `apps/frontend/scripts/check-munierp-standalone.cjs` | M | Ver §7.2: verifica las dos variantes y la ausencia de valores MuniERP en archivos del ERP |
| 22 | `apps/frontend/tests/municipal.standalone.test.js` | M | Ver §7.2 |
| 23 | `apps/frontend/tests/municipal.standalone-phase1.test.js` | M | Ver §7.2 |
| 24 | `apps/frontend/tests/municipal.variants.test.js` | N | Ver §7.3 |
| 25 | `.github/workflows/munierp-standalone-qa.yml` | M | Ver §8 |

## 6.5 Documentación

| # | Archivo | Tipo | Cambio |
|---|---|---|---|
| 26 | `docs/munierp/23-VARIANTES-F0.md` | N | ADR de variantes: cómo compilar cada una, guardias y comandos |
| 27 | `docs/munierp/21-STANDALONE.md`, `22-STANDALONE-FASE1.md` | M | Nota al inicio: «sustituido por 23-VARIANTES-F0 en lo relativo al punto de entrada». No se borra nada. |

**Sin cambios garantizados:** `apps/backend/**`, `apps/frontend/src/features/**`, `src/context/**`, `src/services/**`, `src/components/**` (salvo lo ya existente), todos los archivos del logotipo, `MainActivity.java`, `index.js`, `src/web.jsx`, `qa/**`.

<!-- pagebreak -->

# 7. Tratamiento de las pruebas

## 7.1 Las tres pruebas de regresión: sin modificar

| Prueba | Expectativa (se mantiene literal) | Por qué pasará |
|---|---|---|
| `municipal.android-launch.test.js:21` | `displayName === 'YJ Nexo'`; `index.js` registra una vez el componente de `MainActivity` | Se restituyen `app.json` y `index.js`; `index.munierp.js` es un archivo aparte que esta prueba no carga |
| `municipal.android-target.test.js:9` | Las claves de sesión QA difieren de `STORAGE_KEYS` por defecto | `API_TARGET` por defecto vuelve a tener prefijo vacío, así que `STORAGE_KEYS` vuelve a `accessToken`… |
| `municipal.android-target.test.js:18` | `API_TARGET.sessionPrefix === ''` y `STORAGE_KEYS` sin prefijo | Igual: `__DEV__` vuelve a contar y no hay URL QA por defecto |

**Compromiso:** ninguna línea de estos dos archivos se modifica. Se verificará con `git diff --exit-code` sobre ambos archivos.

## 7.1b Pruebas preexistentes de `m01.frontend` (ERP-PRE-01)

No se tocan, no se marcan como `skip` ni `failing` y no se excluyen del CI (§3.3). Su corrección es la decisión D-6 del responsable del ERP, en un cambio separado y posterior a F0.

## 7.2 Pruebas de la Fase 1 standalone: adaptación declarada

Estas pruebas verificaban la **sustitución**, que es justamente el defecto P0-02. Se adaptan para verificar la **variante**, conservando su intención:

| Prueba actual | Afirmación que deja de ser válida | Afirmación nueva equivalente |
|---|---|---|
| `municipal.standalone.test.js` «navegador exclusivo» | `App.js` contiene `MunicipalStandaloneApp` | `index.munierp.js` y `src/web-munierp.jsx` usan `MunicipalStandaloneApp`; el navegador MuniERP sigue sin pantallas comerciales (sin cambios) |
| `municipal.standalone.test.js` «otra aplicación Android» | `applicationId "com.munierp.ia.qa"` en `defaultConfig` | El *flavor* `munierp` declara `com.munierp.ia.qa` y el `yjnexo` declara `com.erpsystem`; `app.json.name` sigue siendo «ERPSystem» |
| `municipal.standalone.test.js` «API QA y sin banda» | `api-target.js` contiene `Platform.OS === 'web'` y la URL QA | La URL MuniERP solo se usa con `YJ_APP_VARIANT === 'munierp'`; `MunicipalScreen` sigue sin `modeLabel` (sin cambios) |
| `municipal.standalone.test.js` «branding» | El manifiesto contiene `munierp_brand` | El *flavor* `munierp` usa `@drawable/munierp_brand`; los PNG aprobados existen (sin cambios) |
| `municipal.standalone-phase1.test.js` | Las cadenas del script, Babel y Gradle | Se mantienen y se añaden `assembleMunierpRelease` y la guardia de variante |

Cada adaptación se listará en la descripción del cambio para su revisión.

## 7.3 Pruebas nuevas (`municipal.variants.test.js`)

1. `index.munierp.js` registra exactamente una vez `MunicipalStandaloneApp` con el nombre de `MainActivity`.
2. `getApiTarget` con la variante `yjnexo` ignora `MUNIERP_STANDALONE_API_BASE_URL`.
3. `web.cjs` rechaza un `APP_VARIANT` desconocido (prueba del módulo de opciones extraído o del proceso hijo).
4. `strings.xml` de `main` = «YJ Nexo»; `strings.xml` de `munierp` = «MuniERP IA».
5. SHA-256 de los cinco archivos del logotipo igual a los valores de §2.4, para detectar cualquier alteración.
6. `build.gradle` contiene la guardia de variante y `debuggableVariants`.
7. El *flavor* `munierp` exige `MUNIERP_QA_VERSION_CODE` en *release* y mantiene `signingConfigs.debug`.

<!-- pagebreak -->

# 8. GitHub Actions ampliado

Archivo: `.github/workflows/munierp-standalone-qa.yml` (D-4). Sin secretos y con `permissions: contents: read`.

| Job | Pasos | Criterio |
|---|---|---|
| `test` | `npm ci --include=dev` (en el runner limpio de CI no hay *junction*); `npm test --workspace apps/backend`; `npm test --workspace apps/frontend` **sin `--testPathPattern`**; `node apps/frontend/scripts/check-munierp-standalone.cjs` | 0 fallos |
| `web-variants` | `npm run build:web` (ERP) → comprobar que `dist/app.js` contiene `yj-nexo-api.onrender.com` y el título «ERP · Clientes», y no contiene `munierp-standalone-shell`. Después `APP_VARIANT=munierp EXPO_PUBLIC_API_BASE_URL=/api/v1 npm run build:web` → comprobar `munierp-standalone-shell`, el título MuniERP y `favicon.svg` | Ambos *bundles* correctos y distinguibles |
| `android-variants` (D-5) | JDK 17 + Android SDK del runner. Generar `debug.keystore` desechable con `keytool`. `./gradlew :app:assembleYjnexoRelease` y después `YJ_APP_VARIANT=munierp MUNIERP_STANDALONE_API_BASE_URL=https://yj-nexo-munierp-qa.onrender.com/api/v1 ./gradlew :app:assembleMunierpRelease`. `aapt dump badging` comprueba paquete y etiqueta de cada APK; `unzip -p … index.android.bundle` comprueba el contenido. Prueba negativa: `assembleMunierpRelease` sin variante debe **fallar**. | Paquetes `com.erpsystem` / `com.munierp.ia.qa`; etiquetas «YJ Nexo» / «MuniERP IA»; guardia efectiva |

**Notas:**

- La URL QA usada en CI es pública (no es un secreto) y no se contacta durante la compilación.
- Los APK de CI se firman con un keystore desechable: **no** son distribuibles y no se publican como artefactos.
- Disparadores: se mantienen `push` y `pull_request` sobre `feature/munierp-standalone`, y se añade `workflow_dispatch`. El job Android puede tardar entre 15 y 25 minutos; se fija un `timeout-minutes: 45`.
- **[HECHO]** La suite completa del backend pasa localmente sin servicios externos (1 244 aprobadas, 22 pendientes que se omiten solas sin credenciales). No hace falta excluir nada.
- **[RIESGO]** Mientras ERP-PRE-01 siga abierto, el job `test` terminará en rojo por esas 3 pruebas. Es el comportamiento honesto. El informe del job las identificará por nombre. No se usará `continue-on-error` para ocultarlas.
- El job `android-variants` usa `MUNIERP_QA_VERSION_CODE=2` fijo (APK no distribuible).

<!-- pagebreak -->

# 9. Riesgos y mitigaciones

| N.º | Riesgo | Probabilidad / impacto | Mitigación |
|---|---|---|---|
| R-01 | El cambio a *flavors* rompe los comandos existentes `assembleRelease` y la ruta `app-release.apk` | Alta / medio | Se actualizan los dos scripts PowerShell (#19, #20). `assembleRelease` sin *flavor* compilaría ambas variantes, pero la guardia lo rechaza con un mensaje que indica el comando correcto |
| R-02 | La configuración de `entryFile` por tarea no prevalece sobre la del *plugin* de React Native 0.72 | Media / alto | Verificación obligatoria: extraer `index.android.bundle` de cada APK y comprobar `munierp-standalone-shell` y su ausencia. Si falla, se usa la alternativa: `react { entryFile }` según `YJ_APP_VARIANT`, válida porque ya existe la regla de una variante por invocación |
| R-03 | La compilación MuniERP Android sin URL apunta a la API productiva del ERP | Media / alto | La guardia Gradle exige la URL HTTPS en tareas `munierp`, y el script ya la valida |
| R-04 | Caché de Metro o Gradle con un *bundle* de otra variante | Media / medio | `cacheVersion` y `inputs.property` incluyen la variante y la URL; el CI compila desde cero |
| R-05 | El servicio Render QA existente se ve afectado | Muy baja / alto | `yj-nexo-munierp-qa` despliega desde `integration/munierp-atlas-qa`, no desde esta rama. No se toca Render. Cualquier servicio futuro desde esta rama deberá definir `APP_VARIANT=munierp` (documentado en #26) |
| R-06 | `node_modules` enlazado a otro *worktree* | Media / medio | No se instala nada localmente; los *lockfiles* son idénticos. La compilación Android local escribe en `android/app/build` y `android/.gradle` de **este** *worktree* (ya ocurre hoy) |
| R-07 | Codificación de `app.json` (BOM): la versión de `main` tenía BOM y la rama la quitó | Baja / bajo | Se restituye sin BOM. Las pruebas lo leen con `replace(/^\uFEFF/, '')` o con `require`; se verificará `react-native` CLI |
| R-08 | `MainApplication.java` con `BuildConfig.JS_MAIN_MODULE` inexistente si falta el campo en un *flavor* | Baja / alto | El campo se define en ambos *flavors*; la compilación de los dos en CI lo detecta |
| R-09 | La variante `yjnexo` deja de mostrar la entrada Municipal | Baja / medio | `App.js` de `49d6e59` incluye `MunicipalAccessProvider` y la ruta `municipal`; `municipal.integration.test.js` lo cubre |
| R-10 | Los APK QA ya instalados no se actualizan | Baja / medio | D-1 conserva `com.munierp.ia.qa`. Firma verificada idéntica (§5.5) y comprobada por el script. `versionCode` estrictamente creciente desde 2 |
| R-13 | Pérdida del `debug.keystore` local (único y no versionado) | Baja / alto | Copia cifrada fuera del repositorio, a cargo del responsable. F0 no lo toca |
| R-14 | CI en rojo por ERP-PRE-01 | Alta / bajo | Esperado y documentado. Los nombres de las 3 pruebas quedan listados; decisión D-6 |
| R-15 | Pérdida de mejoras posteriores a `49d6e59` o de partes de `main` | Baja / alto | Restitución selectiva con la tabla de §3.2 y verificación `git diff` contra `main` y `49d6e59` por archivo (V-04) |
| R-12 | Las 3 pruebas de `m01.frontend` siguen fallando tras F0 | Cierta / bajo | **Comprobado:** son preexistentes en `main` (§3.3). No se adaptan ni se desactivan; quedan registradas como ERP-PRE-01 |
| R-11 | Las pruebas adaptadas (§7.2) ocultan errores | Baja / alto | Adaptación declarada fila por fila. Las tres regresiones quedan literales. Se añaden pruebas negativas (variante errónea, URL ausente, logotipo intacto) |

<!-- pagebreak -->

# 10. Plan de verificación

Todas las comprobaciones son locales y sin credenciales.

| Paso | Comando o acción | Resultado esperado |
|---|---|---|
| V-01 | `git diff --exit-code 2035e5d -- apps/frontend/tests/municipal.android-launch.test.js apps/frontend/tests/municipal.android-target.test.js` | Sin diferencias (regresiones intactas) |
| V-02 | `git diff --exit-code 2035e5d -- apps/backend` | Sin diferencias |
| V-03 | SHA-256 de los cinco archivos del logotipo, antes y después | Idénticos a §2.4 |
| V-04 | Por cada archivo R\*: `git diff main -- <archivo>` y `git diff 49d6e59 -- <archivo>` | Solo las diferencias previstas en §3.2. `App.js`, `app.json` y `strings.xml` sin diferencias respecto a `49d6e59` |
| V-05 | `npm test --workspace apps/frontend` (completo) | Exactamente 3 fallos, los de ERP-PRE-01 (§3.3); las tres regresiones aprobadas |
| V-05b | (Completado en esta revisión) Origen de los 3 fallos de `m01.frontend` contra `main` | **Hecho**: preexistentes desde `d5b64b0` (§3.3) |
| V-06 | `npm test --workspace apps/backend` | Mismo resultado que la línea base |
| V-07 | `node apps/frontend/scripts/check-munierp-standalone.cjs` | Correcto |
| V-08 | `npm run build:web` y `APP_VARIANT=munierp EXPO_PUBLIC_API_BASE_URL=/api/v1 npm run build:web` | Dos *bundles* distinguibles (ver job `web-variants`) |
| V-09 | `gradlew :app:assembleYjnexoRelease` (local, solo si se autoriza el uso del SDK local) | APK `com.erpsystem`, «YJ Nexo», `@mipmap/ic_launcher`, *bundle* con `MainNavigator` |
| V-10 | `build-munierp-standalone-qa.ps1 -ApiBaseUrl <URL QA existente>` | APK `com.munierp.ia.qa`, «MuniERP IA», `versionCode 2`, huella `26c11d59…41a2`, *bundle* con `munierp-standalone-shell` y la URL indicada; APK anteriores intactos |
| V-10b | `apksigner verify --print-certs` sobre el APK nuevo y sobre el de referencia | Misma huella SHA-256 |
| V-11 | Prueba negativa: `gradlew :app:assembleMunierpRelease` sin variables | Falla con un mensaje claro |
| V-12 | `git status` | Solo los archivos listados en §6 (y las cachés `.gradle` ya modificadas antes) |
| V-13 | Instalación en dispositivo (opcional, autorizado): ambos APK conviven | Dos iconos y dos sesiones independientes |

# 11. Plan de rollback

Prohibiciones (C-4): **no se usa `git reset --hard`**, no se reescribe la historia y **no se elimina ningún recurso** (archivo, rama, artefacto, APK o keystore) sin una autorización explícita para esa eliminación concreta.

1. **Antes de empezar** (incluido en la autorización de F0): crear la rama local `backup/pre-f0-2035e5d` apuntando a `2035e5d`. No se publica ni se borra al terminar.
2. **Durante la implementación, sin commit:**
   - Archivos modificados: `git restore --source=2035e5d -- <archivos de §6>`. Solo actúa sobre los cambios propios no confirmados de F0 y devuelve cada archivo a su estado auditado.
   - Archivos nuevos (#3, #5, #16, #24, #26): **no se borran automáticamente.** Se informa de la lista y se pide autorización expresa para eliminarlos. Mientras tanto quedan sin seguimiento y no afectan a la compilación del ERP restituido.
3. **Tras un commit local no publicado:** `git revert <commit F0>`, que crea un commit inverso sin reescribir historia. Nunca `reset --hard`.
4. **Tras un push autorizado:** `git revert <commit F0>` en la rama.
5. **Artefactos de compilación** (`apps/frontend/dist/`, `android/app/build/`): ignorados por Git y reproducibles. No se borran salvo autorización. Los APK de `apk-munierp-standalone` y `apk-munierp-qa` **nunca** se borran ni se sobrescriben.
6. **Servicios:** no hay rollback de infraestructura porque F0 no toca Render, Atlas, variables ni secretos (C-5).
7. **Comprobación del rollback:** `git diff 2035e5d --stat` vacío para los archivos de §6 y SHA-256 del logotipo idénticos a §2.4.

<!-- pagebreak -->

# 12. Secuencia de ejecución propuesta

Cada paso termina con sus pruebas; si alguno falla, se detiene y se informa.

| Paso | Contenido | Verificación al terminar |
|---|---|---|
| S-0 | Registrar los SHA-256 del logotipo y `git status` inicial | Coinciden con §2.4 |
| S-1 | Rama de respaldo local (incluida en la autorización de F0) | `git branch --list backup/*` |
| S-2 | Restitución **selectiva** (§3.2) de `App.js`, `app.json`, `strings.xml` y `api-target.js` (+ bloque `munierpUrl`) y adaptación de `babel.config.js` | V-01, V-04, V-05 (42 de 45 en verde, incluidas las tres regresiones; quedan solo las 3 de ERP-PRE-01) |
| S-3 | `index.munierp.js`, `src/web-munierp.jsx`, `web.cjs` con `APP_VARIANT`, `metro.config.js` | V-08 |
| S-4 | Android: *flavors*, manifiesto con *placeholders*, `strings.xml` del *flavor*, `MainApplication.java`, guardias | Pruebas estáticas; V-09 a V-11 si se autoriza la compilación local |
| S-5 | Scripts PowerShell (#19, #20), con `versionCode` y huella de firma | Revisión estática; V-10 y V-10b si se autoriza la compilación local |
| S-6 | Comprobación estática, pruebas adaptadas y nuevas | V-05, V-07 |
| S-7 | Workflow de CI | Validación de sintaxis YAML (local); su ejecución real ocurrirá solo tras un push autorizado |
| S-8 | Documentación #26 y #27 | Revisión |
| S-9 | Informe final con `git diff --stat`, resultados, SHA-256 del logotipo y huella del APK | V-02, V-03, V-12 |

El commit y el push quedan **fuera** de esta secuencia y requieren otra autorización.

# 13. Criterios de aceptación de F0

1. `npm test --workspace apps/frontend` completo: las 42 pruebas que fallan por la sustitución vuelven a pasar, incluidas `municipal.android-launch` y `municipal.android-target` sin modificar. Solo quedan los 3 fallos de ERP-PRE-01, preexistentes en `main` (§3.3), sin modificar ni desactivar.
2. Backend: resultado idéntico a la línea base; `apps/backend/**` sin diferencias.
3. `npm run build:web` produce YJ Nexo; con `APP_VARIANT=munierp` produce MuniERP. Ambos se verifican por contenido.
4. Android: `assembleYjnexoRelease` produce `com.erpsystem` «YJ Nexo»; `assembleMunierpRelease` produce `com.munierp.ia.qa` «MuniERP IA». La guardia rechaza las combinaciones inválidas.
5. Los cinco archivos del logotipo aprobado tienen los SHA-256 de §2.4.
6. Ningún archivo compartido contiene una URL, nombre o icono de MuniERP como valor por defecto.
7. El CI ejecuta las suites completas y las dos variantes, sin `--testPathPattern`.
8. La autenticación, los permisos y el módulo municipal siguen sin cambios funcionales: las pruebas `tests/municipal/**` del backend y las `municipal.*` del frontend aprueban.
9. Ninguna funcionalidad de `main` ni mejora posterior a `49d6e59` se pierde: V-04 conforme a §3.2.
10. El APK `munierp` tiene `com.munierp.ia.qa`, `versionCode` mayor que el último distribuido y la huella `26c11d59…41a2`.
11. Render, Atlas, variables, secretos, keystores y APK previos sin cambios; ningún recurso eliminado sin autorización.

# 14. Fuera de alcance

- F1 y siguientes: *staging* con identidad real, contrato X-01, retirada del modo `standalone` de Render, montaje en `yj-nexo-api`, keystores productivos, lector nativo de documentos e IA.
- Cambiar el valor por defecto de `-ApiBaseUrl` del script MuniERP (F3).
- Mover o renombrar recursos del logotipo (D-3).
- Commits, push, despliegues, Render, Atlas y secretos.
- Corrección de ERP-PRE-01 (decisión D-6 del responsable del ERP).
- Copia de seguridad del `debug.keystore` (recomendada, a cargo del responsable).

# 15. Estado de preparación

| Requisito para autorizar F0 | Estado |
|---|---|
| Decisiones D-1 a D-5 | Aprobadas |
| C-1 Comparación `main` / `49d6e59` | Completada (§3.2) |
| C-2 Origen de los fallos de `m01.frontend` | Documentado (§3.3, ERP-PRE-01) |
| C-3 Firma, `com.munierp.ia.qa` y `versionCode` | Verificado y definido (§5.5) |
| C-4 Rollback sin `reset --hard` ni eliminaciones | Incorporado (§11) |
| C-5 Logotipo, Render y Atlas | Huellas registradas (§2.4); sin interacción con servicios |
| Pendiente no bloqueante | D-6 (ERP-PRE-01): el CI mostrará esas 3 pruebas en rojo hasta que se decida |
| Autorizaciones que incluye la aprobación de F0 | Rama local de respaldo; edición de los archivos de §6; ejecución de pruebas y compilaciones locales (web y, opcionalmente, Android con el SDK local) |
| Sigue requiriendo autorización aparte | Commit, push, despliegue y cualquier eliminación de recursos |

**Conclusión:** el plan está preparado para autorizar la implementación de F0.
