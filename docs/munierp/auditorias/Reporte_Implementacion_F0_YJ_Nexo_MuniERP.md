# Reporte de implementación F0 — YJ Nexo ERP y MuniERP IA

| Campo | Valor |
|---|---|
| Plan ejecutado | `docs/munierp/auditorias/Plan_F0_Restitucion_YJ_Nexo_Variantes_MuniERP_IA.md` (revisión 2: D-1 a D-5 y C-1 a C-5 aprobadas) |
| Repositorio / rama | `JessBlack-GT/erp-dep` · `feature/munierp-standalone` |
| Commit base | `2035e5d21cc4aac73258c8925713ad51a88ddf00` (HEAD sin cambios; no se hizo ningún commit) |
| Rama de respaldo | `backup/pre-f0-2035e5d` → `2035e5d` (local, no publicada) |
| Fecha | 2026-11-30 |
| Resultado | **F0 IMPLEMENTADA EN LOCAL — CONFORME, CON UNA CONDICIÓN PENDIENTE (ERP-PRE-01)** |

<!-- pagebreak -->

## Índice

1. Resumen ejecutivo
2. Autorizaciones y restricciones
3. Secuencia ejecutada (S-0 a S-9)
4. Archivos modificados y creados
5. Decisiones tomadas durante la implementación
6. Pruebas automatizadas
7. Compilaciones web
8. Compilaciones Android
9. Certificados de firma
10. Huellas SHA-256
11. GitHub Actions
12. Estado de Git
13. Regresiones pendientes y observaciones
14. Rollback disponible
15. Estado final y próximos pasos

<!-- pagebreak -->

# 1. Resumen ejecutivo

La Fase F0 se implementó completa en el *worktree* local, en el orden S-0 a S-9 y con los 27 cambios planificados. YJ Nexo ERP vuelve a compilarse desde la rama, en web y en Android, como variante por defecto. MuniERP IA queda como segunda variante del mismo código, con su entrada, nombre, icono (logotipo aprobado, sin modificar) e identificador `com.munierp.ia.qa`. La autenticación, los permisos, el backend y el módulo municipal no cambiaron.

| Indicador | Resultado |
|---|---|
| Regresiones del ERP recuperadas | **42 de 45** (incluidas las 3 regresiones Android, sin modificar) |
| Frontend (suite completa, como en CI) | **411 aprobadas · 3 fallidas · 9 pendientes (*todo*)** de 423 |
| Backend (suite completa) | **1 244 aprobadas · 0 fallidas · 22 pendientes** |
| Fallos restantes | Solo los 3 de ERP-PRE-01, preexistentes en `main` desde `d5b64b0`. No se modificaron ni se excluyeron |
| Compilación web | **YJ Nexo: correcta · MuniERP IA: correcta** (títulos e identificadores verificados) |
| Compilación Android | **YJ Nexo (`com.erpsystem`): correcta · MuniERP IA (`com.munierp.ia.qa`, `versionCode 2`): correcta y exportada** |
| Guardias de configuración Gradle | 11 de 11 conformes (9 negativas y 2 positivas) |
| Logotipo aprobado | **5 de 5 archivos con SHA-256 idéntico** antes y después |
| Render, Atlas, secretos, keystores | Sin cambios |
| Commits, push, merge, despliegues | Ninguno |

**Condición pendiente.** El CI ampliado ejecutará la suite completa sin exclusiones y, mientras ERP-PRE-01 siga abierto, el job `test` terminará en rojo por esas 3 pruebas. **No se declara el pipeline completamente aprobado.** Además, el workflow todavía no se ha ejecutado en GitHub, porque eso requiere un push que no está autorizado.

# 2. Autorizaciones y restricciones

| Restricción | Cumplimiento |
|---|---|
| No modificar `main` | Cumplida: `main` = `d5b64b0`, sin cambios |
| No hacer merge, commits ni push | Cumplida: HEAD = `2035e5d`; solo cambios sin confirmar |
| No modificar Render ni Atlas; no desplegar | Cumplida: ninguna conexión ni cambio |
| No instalar dependencias sobre el `node_modules` compartido | Cumplida: no se ejecutó `npm ci` ni `npm install`. `package-lock.json` idéntico en ambos *worktrees* (`0d2e8d9b…`) |
| No modificar secretos ni keystores | Cumplida: `debug.keystore` solo se leyó (firma de APK) |
| No eliminar archivos ni artefactos | Cumplida: ningún archivo ni artefacto eliminado. El APK anterior se conserva |
| No usar `git reset --hard` | Cumplida |
| No modificar el logotipo | Cumplida (§10) |
| No cambiar funcionalidades fuera de F0 | Cumplida: `apps/backend/**` sin diferencias; solo los archivos del plan |

<!-- pagebreak -->

# 3. Secuencia ejecutada (S-0 a S-9)

| Paso | Acción | Resultado |
|---|---|---|
| S-0 | SHA-256 del logotipo y `git status` inicial | Coinciden con el plan §2.4; solo cachés `.gradle` modificadas previamente |
| S-1 | `git branch backup/pre-f0-2035e5d 2035e5d` | Creada (local) |
| S-2 | Restitución selectiva de `App.js`, `strings.xml`, `app.json` y `api-target.js` (+ bloque de variante) y `babel.config.js` | 42 de 45 pruebas recuperadas; restan 3 de ERP-PRE-01 y 2 pruebas standalone (adaptadas en S-6) |
| S-3 | `index.munierp.js`, `src/web-munierp.jsx`, `web.cjs` con `APP_VARIANT`, `metro.config.js` | Dos *bundles* web distinguibles; variante desconocida rechazada |
| S-4 | *Flavors*, manifiesto con *placeholders*, `strings.xml` del *flavor*, `MainApplication.java`, guardias | 11 de 11 guardias conformes |
| S-5 | Scripts PowerShell (heredado y MuniERP), con `versionCode` incremental y huella de firma | Script MuniERP ejecutado: APK v2 exportado tras todas las comprobaciones |
| S-6 | Comprobación estática, pruebas adaptadas y pruebas nuevas | Correcto |
| S-7 | Workflow de CI de variantes | YAML válido (3 jobs); no ejecutado en GitHub (requiere push) |
| S-8 | `23-VARIANTES-F0.md` y notas en los documentos 21 y 22 | Correcto, sin borrar contenido |
| S-9 | Verificación final (V-01 a V-12) y este reporte | §6 a §12 |

# 4. Archivos modificados y creados

Se tocaron exactamente los archivos del plan (§6). Las líneas se cuentan con `git diff --stat` contra `2035e5d`.

| N.º | Archivo | Tipo | Cambio | +/− |
|---|---|---|---|---|
| 1 | `apps/frontend/src/app/App.js` | R* | Idéntico a `49d6e59` (ERP + `linking` + entrada Municipal) | +58/−3 |
| 3 | `apps/frontend/index.munierp.js` | N | Registra `MunicipalStandaloneApp` como «ERPSystem» | nuevo |
| 5 | `apps/frontend/src/web-munierp.jsx` | N | Entrada web MuniERP | nuevo |
| 7 | `apps/frontend/src/constants/api-target.js` | R* + M | Versión `49d6e59` + `munierpUrl` solo con `YJ_APP_VARIANT === 'munierp'` | +10/−6 |
| 9 | `apps/frontend/babel.config.js` | M | Inyección de `YJ_APP_VARIANT`; rechaza URL municipal fuera de `munierp` y variantes desconocidas | +11/−0 |
| 10 | `apps/frontend/metro.config.js` | M | `realpath` conservado; `cacheVersion` con variante, modo QA, QA local y *hash* de la URL | +10/−1 |
| 11 | `apps/frontend/scripts/web.cjs` | M | `APP_VARIANT` (`yjnexo` por defecto, `munierp`); título, *favicon* y API por variante; validación previa | +41/−6 |
| 12 | `apps/frontend/app.json` | R* | `displayName` «YJ Nexo»; `name` «ERPSystem»; UTF-8 sin BOM (§5.1) | +1/−1 |
| 13 | `apps/frontend/android/app/build.gradle` | M | `applicationId` base `com.erpsystem`; *flavors* `yjnexo`/`munierp`; `entryFile` por variante; `debuggableVariants`; guardias; `versionCode` MuniERP | +78/−4 |
| 14 | `android/app/src/main/AndroidManifest.xml` | M | `android:icon="${appIcon}"`, `android:roundIcon="${appRoundIcon}"` | +2/−2 |
| 15 | `android/app/src/main/res/values/strings.xml` | R* | Idéntico a `49d6e59` («YJ Nexo» / «YJ Nexo QA») | +2/−2 |
| 16 | `android/app/src/munierp/res/values/strings.xml` | N | «MuniERP IA» / «MuniERP IA QA» | nuevo |
| 18 | `android/app/src/main/java/com/erpsystem/MainApplication.java` | M | `getJSMainModuleName()` → `BuildConfig.JS_MAIN_MODULE` | +1/−1 |
| 19 | `apps/frontend/scripts/build-munierp-android-qa.ps1` | M | `:app:assembleYjnexoRelease`, nueva ruta de APK, `YJ_APP_VARIANT=yjnexo` y limpieza de variables MuniERP | +8/−3 |
| 20 | `apps/frontend/scripts/build-munierp-standalone-qa.ps1` | M | `:app:assembleMunierpRelease`; `versionCode` = máximo + 1; comprobaciones de paquete, certificado, versión, nombre, icono (píxel a píxel) y URL; exportación sin sobrescribir | +99/−28 |
| 21 | `apps/frontend/scripts/check-munierp-standalone.cjs` | M | Verifica ambas variantes, huellas del logotipo y ausencia de valores MuniERP por defecto | +67/−17 |
| 22 | `apps/frontend/tests/municipal.standalone.test.js` | M | Adaptación declarada (plan §7.2); comentarios «Antes/Ahora» en cada afirmación | +18/−5 |
| 23 | `apps/frontend/tests/municipal.standalone-phase1.test.js` | M | Solo se **añade** una prueba; las existentes no cambian | +10 |
| 24 | `apps/frontend/tests/municipal.variants.test.js` | N | 10 pruebas nuevas (plan §7.3) | nuevo |
| 25 | `.github/workflows/munierp-standalone-qa.yml` | M | 3 jobs: suites completas, web de ambas variantes y Android de ambas variantes | +96/−9 |
| 26 | `docs/munierp/23-VARIANTES-F0.md` | N | ADR de variantes | nuevo |
| 27 | `docs/munierp/21-STANDALONE.md`, `22-STANDALONE-FASE1.md` | M | Nota de sustitución al inicio (+2 cada uno) | +2/+2 |

**Sin cambios, como estaba previsto:** #2 `index.js`, #4 `src/web.jsx`, #6 `MunicipalStandalone*`, #8 `constants/index.js` y `services/api.js`, #17 `munierp_brand.png`, `MainActivity.java`, `apps/backend/**` y `features/**`.

**Totales en archivos rastreados** (sin cachés `.gradle`): 18 archivos, +516/−88.

**Nuevos sin seguimiento:** `apps/frontend/android/app/src/munierp/`, `index.munierp.js`, `src/web-munierp.jsx`, `tests/municipal.variants.test.js`, `docs/munierp/23-VARIANTES-F0.md` y `docs/munierp/auditorias/` (informes).

<!-- pagebreak -->

# 5. Decisiones tomadas durante la implementación

## 5.1 Codificación de `app.json`: UTF-8 sin BOM

**Contradicción detectada.** `main` y `49d6e59` tenían BOM; la fase standalone lo eliminó; el plan (R-07, §3.2) proponía restituirlo.

**Decisión: UTF-8 sin BOM.** El contenido funcional es idéntico al original (`name` «ERPSystem», `displayName` «YJ Nexo»).

**Motivos:**

1. RFC 8259 prohíbe añadir BOM en JSON intercambiado.
2. `JSON.parse` falla con BOM. La comprobación estática y las pruebas nuevas leen el archivo directamente.
3. Jest (`require`), Metro y la CLI de React Native lo leen igual sin BOM. Verificado: `municipal.android-launch.test.js` pasa y el APK de cada variante arranca su componente.
4. Los APK QA de la Fase 1 ya se compilaron sin BOM y funcionaron.

`check-munierp-standalone.cjs` falla si el BOM vuelve a aparecer. La única diferencia con `49d6e59` es esa línea (`+1/−1`).

## 5.2 Riesgo R-02 materializado: entrada JS por variante en Android

**[HECHO]** La primera compilación MuniERP configuraba `entryFile` por tarea (`createBundleMunierpReleaseJsAndAssets`). Generó un APK con la URL QA correcta, pero con el *bundle* del ERP: el *plugin* de React Native 0.72 no respeta ese ajuste por tarea.

El script de exportación detectó la falta de `munierp-standalone-shell` y **se detuvo sin exportar nada**. Ese es el comportamiento seguro previsto.

**Corrección** (alternativa ya prevista en el plan, R-02): `react { entryFile = file(appVariant == "munierp" ? "../../index.munierp.js" : "../../index.js") }`. Es válida porque la guardia de `taskGraph` impone una variante por invocación. La segunda compilación superó todas las comprobaciones (§8). La comprobación estática y la prueba nueva se ajustaron a este mecanismo.

## 5.3 Verificación del icono

Al empaquetar, el PNG del icono se recomprime y se renombra (`res/hf.png`), así que su SHA-256 dentro del APK no coincide con el archivo fuente. El script compara el icono **píxel a píxel** (768×768, ARGB) con `munierp_brand.png`.

Se validó primero con el APK QA ya distribuido (resultado: iguales) y después con el APK v2 (iguales). El archivo del logotipo no se modifica.

## 5.4 Seguridad de las guardias del CI

Con `bash -e`, una negación `! grep …` que falla no detiene el paso. Las 4 comprobaciones negativas del workflow se escribieron como `if grep …; then exit 1; fi`, para que realmente fallen si aparece contenido indebido.

<!-- pagebreak -->

# 6. Pruebas automatizadas

## 6.1 Resumen

| Suite | Línea base (`2035e5d`) | Tras F0 | Comando |
|---|---|---|---|
| Frontend completo | 358 aprobadas · 45 fallidas · 9 *todo* (412) | **411 aprobadas · 3 fallidas · 9 *todo* (423)** | `npm test --workspace apps/frontend` (2 ejecuciones idénticas) |
| Backend completo | 1 244 aprobadas · 0 fallidas · 22 pendientes | **1 244 aprobadas · 0 fallidas · 22 pendientes** | `npm test --workspace apps/backend` (sin `MONGODB_URI` ni `MUNICIPAL_QA_URI`) |
| Comprobación estática | Correcta (verificaba la sustitución) | **Correcta** (verifica las variantes) | `node apps/frontend/scripts/check-munierp-standalone.cjs` |
| Guardias Gradle | — | **11 de 11 conformes** | `gradlew … -m` (§8.3) |

El total del frontend pasa de 412 a 423 por las 11 pruebas nuevas (10 en `municipal.variants.test.js` y 1 añadida en `municipal.standalone-phase1.test.js`). Las 22 pendientes del backend son las pruebas de contrato contra Mongo real, que se omiten solas sin credenciales.

## 6.2 Regresiones recuperadas

| Grupo | Pruebas | Estado tras F0 |
|---|---|---|
| Clientes HTTP M03 a M06 y contrato de ventas | 29 | Aprobadas |
| Sesión y navegación (`login`, `m01.sessions`, `auth-navigation`, `m01.frontend` de sesión) | 9 | Aprobadas |
| `password-recovery` (`linking`) | 1 | Aprobada |
| `municipal.android-launch.test.js:21` | 1 | **Aprobada, archivo sin modificar** |
| `municipal.android-target.test.js:9`, `:18` | 2 | **Aprobadas, archivo sin modificar** |

**V-01:** `git diff --exit-code 2035e5d` sobre los dos archivos de regresión no muestra cambios.

## 6.3 Fallos restantes: ERP-PRE-01 (preexistentes, sin tocar)

| Prueba | Mensaje | Origen |
|---|---|---|
| `m01.frontend` «detail confirms status before sending» | Unable to find an element with text: Estado: inactive | `d5b64b0` (`main`, 2026-10-07) |
| `m01.frontend` «roles distinguish protected system and editable custom roles» | Unable to find an element with text: user — Sistema protegido | `d5b64b0` |
| `m01.frontend` «roles read only hides create/edit» | Igual | `d5b64b0` |

No se usó `skip`, `failing`, `--testPathPattern` ni `continue-on-error`. Su corrección corresponde a la decisión D-6 del responsable del ERP.

## 6.4 Observación: `sales.test.js` sensible a la carga

**[HECHO]** La prueba «list loading, real fields, detail and create navigation, refresh» superó su límite de 5 s en dos ejecuciones con `--no-cache` mientras Gradle compilaba o su *daemon* seguía activo. Pasó 3 de 3 veces en solitario y en las 2 ejecuciones finales de la suite completa (suite en 7,6 s y 5,2 s).

No es una regresión de F0: no se tocó `features/sales`. Pero es una prueba sensible a la carga del equipo. Se registra para vigilarla en CI, sin modificarla.

## 6.5 Pruebas nuevas y adaptadas

- **`municipal.variants.test.js` (10):**
  - Registro de `index.munierp.js`.
  - Inyección de Babel por variante (4 casos, incluido el rechazo de mezclas y de variantes desconocidas).
  - Rechazo de `APP_VARIANT` desconocida en `web.cjs`.
  - Textos Android por variante.
  - SHA-256 del logotipo.
  - Guardias de Gradle y `entryFile`.
  - `versionCode` y firma.
- **`municipal.standalone.test.js`:** 4 pruebas adaptadas de «sustitución» a «variante», con comentario «Antes/Ahora» en cada afirmación cambiada (plan §7.2).
- **`municipal.standalone-phase1.test.js`:** +1 prueba (flavor, `versionCode`, huella, sin sobrescritura); las 3 existentes no cambian.

<!-- pagebreak -->

# 7. Compilaciones web

Comando: `node apps/frontend/scripts/web.cjs --build` (equivalente a `npm run build:web`). Las comprobaciones se hicieron sobre `dist/index.html` (título) y `dist/app.js` (identificadores), como se pidió.

| Comprobación | YJ Nexo (`APP_VARIANT` sin definir) | MuniERP IA (`APP_VARIANT=munierp`, `EXPO_PUBLIC_API_BASE_URL=/api/v1`) |
|---|---|---|
| Resultado | **SUCCESS** | **SUCCESS** |
| `dist/index.html` `<title>` | `ERP · Clientes` (idéntico a `49d6e59`) | `MuniERP IA · Gestión municipal` |
| `<link rel="icon">` en `index.html` | 0 (como en `49d6e59`) | 1 (`favicon.svg` copiado de `assets/munierp-favicon.svg`) |
| `app.js`: `yj-nexo-api.onrender.com/api/v1` | 2 (destino activo) | 1 (solo el literal por defecto de `getApiTarget`; destino activo `/api/v1`) |
| `app.js`: `munierp-standalone-shell` | 0 | 1 |
| `app.js`: `munierp-login` | 0 | 3 |
| `app.js`: `Cargando ventas` (pantalla comercial) | 1 | 0 |
| `app.js`: `MuniERP IA` | 5 (entrada municipal integrada en el ERP) | 6 |
| `APP_VARIANT=bogus` | Falla con «APP_VARIANT desconocida», código 1, sin escribir archivos | — |

**Nota.** `dist/` está ignorado por Git y se compila en el mismo directorio para las dos variantes. Tras la última compilación (YJ Nexo) sigue en `dist/` el `favicon.svg` que dejó la compilación MuniERP. No se borró, porque no estaba autorizado eliminar artefactos, y el HTML de YJ Nexo no lo referencia. En CI cada job parte de un *checkout* limpio y compila YJ Nexo primero.

<!-- pagebreak -->

# 8. Compilaciones Android

Entorno: Gradle 8.0.1 (*wrapper*), JDK 17 (Temurin 17.0.20), Android SDK local (build-tools 36.1.0), React Native 0.72.17, `newArchEnabled=false`.

## 8.1 YJ Nexo ERP — `:app:assembleYjnexoRelease`

| Campo | Valor |
|---|---|
| Resultado | **BUILD SUCCESSFUL** (1 min 10 s; recompilación final 49 s con APK idéntico byte a byte) |
| APK | `apps/frontend/android/app/build/outputs/apk/yjnexo/release/app-yjnexo-release.apk` (no exportado) |
| SHA-256 del APK | `17290b52667a30d779bab79da54f43101594df9584cac0f8684aa8b9510a9acb` (26 211 151 bytes) |
| `applicationId` / versión | `com.erpsystem` · `versionCode 1` · `versionName 1.0` |
| Nombre | `YJ Nexo` |
| Icono | `res/u3.png` (48×48, `@mipmap/ic_launcher` del ERP); distinto del logotipo MuniERP |
| *Bundle* | `yj-nexo-api.onrender.com/api/v1` presente; `yj-nexo-munierp-qa` ausente; `munierp-standalone-shell` ausente; pantallas comerciales presentes; entrada «MuniERP IA» integrada presente |

## 8.2 MuniERP IA — `build-munierp-standalone-qa.ps1` → `:app:assembleMunierpRelease`

| Campo | Valor |
|---|---|
| Resultado | **BUILD SUCCESSFUL** (1 min 16 s) y **todas las comprobaciones previas a exportar superadas** |
| APK exportado | `..\apk-munierp-standalone\MuniERP-IA-QA-v2-20261130-153834.apk` |
| SHA-256 del APK | `52c0f62916750860714866898aec9d5ccd3717b8657983794e3dea1f7d76f76e` (26 183 935 bytes) |
| `applicationId` | `com.munierp.ia.qa` (D-1) |
| `versionCode` / `versionName` | `2` / `1.0-munierp-qa.2` (calculado: máximo existente 1 + 1) |
| Nombre | `MuniERP IA` |
| Icono | `res/hf.png` 768×768, **igual píxel a píxel** al logotipo aprobado |
| URL de API | `https://yj-nexo-munierp-qa.onrender.com/api/v1` presente en el *bundle* |
| *Bundle* | `munierp-standalone-shell` y `munierp-login` presentes; pantallas comerciales ausentes |
| APK anterior | `MuniERP-IA-Standalone-QA-20261123-161534.apk` intacto (26 175 356 bytes, 23/11/2026, SHA-256 `e5b6090f…01fe`) |

**Primer intento (R-02, §5.2):** compiló, pero la comprobación del *bundle* lo rechazó y no exportó nada. El APK rechazado solo existió en `android/app/build` y fue sustituido por la compilación correcta.

## 8.3 Pruebas negativas y positivas de configuración (dry-run `-m`)

| Id | Caso | Esperado | Obtenido | Mensaje |
|---|---|---|---|---|
| N-1 | MuniERP sin variables | Falla | Falla | Las tareas Munierp requieren `YJ_APP_VARIANT=munierp` |
| N-2 | `assembleRelease` (dos variantes) | Falla | Falla | Compile una sola variante por invocación |
| N-3 | MuniERP con la API productiva del ERP | Falla | Falla | Requiere URL HTTPS de un servicio QA |
| N-4 | MuniERP *release* sin `versionCode` | Falla | Falla | Requiere `MUNIERP_QA_VERSION_CODE` entre 2 y 2 100 000 000 |
| N-5 | MuniERP *release* con `versionCode` 1 | Falla | Falla | Igual |
| N-6 | Variante desconocida | Falla | Falla | `YJ_APP_VARIANT` debe ser `yjnexo` o `munierp` |
| N-7 | YJ Nexo con URL municipal | Falla | Falla | No se admite al compilar YJ Nexo |
| N-8 | Tareas Yjnexo con variante `munierp` | Falla | Falla | Requieren variante vacía o `yjnexo` |
| N-9 | Modo QA heredado con `munierp` | Falla | Falla | Solo se admite con `yjnexo` |
| P-1 | YJ Nexo *release* | Correcto | Correcto | — |
| P-2 | MuniERP *release* válido | Correcto | Correcto | — |

Se ejecutaron dos veces, antes y después de la corrección R-02: 11 de 11 conformes en ambas.

**No ejecutado:** el APK QA heredado de YJ Nexo (`build-munierp-android-qa.ps1`) requiere el keystore QA original de YJ Nexo y el APK de referencia. Solo se actualizó de forma estática (tarea y ruta del *flavor*). Su lógica de firma y versión no cambió.

<!-- pagebreak -->

# 9. Certificados de firma

| APK | Certificado (DN) | SHA-256 del certificado |
|---|---|---|
| MuniERP IA v1 (referencia, 2026-11-23) | `CN=MuniERP IA QA, OU=Development, O=MuniERP IA, C=MX` | `26c11d59f1bfadceeefd97264b0cff1b7f7533eead2d7bb4026b5d7f9a0241a2` |
| **MuniERP IA v2 (F0)** | Igual | **`26c11d59…41a2`, idéntico: actualiza a v1 sin desinstalar** |
| YJ Nexo (`app-yjnexo-release.apk`, local) | Igual | `26c11d59…41a2` |
| Keystore `apps/frontend/android/app/debug.keystore` (solo lectura) | Igual | Igual |

**Observación sobre el APK de YJ Nexo local.** La compilación *release* normal de cualquier variante se firma con `signingConfigs.debug`, es decir, el `debug.keystore` de este *worktree*, cuyo certificado es «MuniERP IA QA». Esto ya ocurría antes de F0 y no cambió. Ese APK de YJ Nexo sirve para verificación, **no para distribución**. La distribución QA de YJ Nexo (`com.erpsystem`) sigue usando el keystore QA original de YJ Nexo con `build-munierp-android-qa.ps1`. La firma productiva corresponde a F5.

**Recordatorio R-13.** `debug.keystore` solo existe en este *worktree* y no está en Git. Se recomienda una copia cifrada fuera del repositorio, a cargo del responsable. F0 no la hizo, porque no estaba autorizado modificar ni copiar keystores.

# 10. Huellas SHA-256

## 10.1 Logotipo aprobado (antes = después)

| Archivo | SHA-256 (S-0 y S-9) | Estado |
|---|---|---|
| `apps/frontend/src/assets/munierp-horizontal-approved.png` | `1e3ccb45e3d4ea8b22db071f374fe8c66075742debdd7e62b7e4a31170bda23c` | Idéntico |
| `apps/frontend/src/assets/munierp-isotipo-approved.png` | `ba356afb54e49c3018f2b906bc1811af5e377641025b30a09225f50fff102225` | Idéntico |
| `apps/frontend/assets/munierp-horizontal-approved.svg` | `241623b2785148bf835fa803f9993e3cb87b46cc492e17b2e8aeb6aa02e3d67b` | Idéntico |
| `apps/frontend/assets/munierp-favicon.svg` | `897b3e7ab92e880cf0d9b311c6e2ceecae823e59dc0bec3644c7f65bf026e8e2` | Idéntico |
| `apps/frontend/android/app/src/main/res/drawable-nodpi/munierp_brand.png` | `ba356afb54e49c3018f2b906bc1811af5e377641025b30a09225f50fff102225` | Idéntico |

`diff` de las huellas S-0 / S-9: sin diferencias. `git diff 2035e5d` sobre las carpetas del logotipo: sin cambios.

## 10.2 Artefactos

| Artefacto | SHA-256 |
|---|---|
| APK MuniERP IA v2 exportado | `52c0f62916750860714866898aec9d5ccd3717b8657983794e3dea1f7d76f76e` |
| APK YJ Nexo (local) | `17290b52667a30d779bab79da54f43101594df9584cac0f8684aa8b9510a9acb` |
| APK MuniERP IA v1 (referencia, intacto) | `e5b6090fec69b2e979fbd82f618d6f6d2f7aff244069b1ae6a8d9009ae6701fe` |
| `dist/index.html` YJ Nexo | `990a3d386d88a7cfe7b6e487084e5c50df1556df48e654e5951eefad6510d445` |
| `dist/index.html` MuniERP IA | `a4423a1418755ea087d22fca5cbbf20c1297833051c8a55d1740c94642b347fe` |

<!-- pagebreak -->

# 11. GitHub Actions

Archivo: `.github/workflows/munierp-standalone-qa.yml`. Nombre: «YJ Nexo + MuniERP IA — CI de variantes (sin secretos)». `permissions: contents: read`. Disparadores: `push`, `pull_request` (rama `feature/munierp-standalone`) y `workflow_dispatch`.

| Job | Contenido |
|---|---|
| `test` | `npm ci`; comprobación estática; suite completa del backend; suite completa del frontend **sin `--testPathPattern`** |
| `web-variants` | Compila YJ Nexo y comprueba título, ausencia de *favicon*, API y ausencia de identificadores MuniERP. Compila MuniERP y comprueba título, *favicon* e identificadores. Variante desconocida → debe fallar |
| `android-variants` | JDK 17; keystore desechable generado en el runner; 5 pruebas negativas de Gradle; `assembleYjnexoRelease` y `assembleMunierpRelease` (`versionCode 2`); `aapt` comprueba paquete, nombre y `versionCode`; `unzip` comprueba los *bundles* |

**Estado:**

- **[HECHO]** YAML válido (`js-yaml`: jobs `test`, `web-variants`, `android-variants`).
- **[PENDIENTE]** No se ha ejecutado en GitHub: requiere push, no autorizado.
- **[RIESGO esperado]** El job `test` terminará en **rojo** por ERP-PRE-01 (3 pruebas) hasta la decisión D-6. **No se declara el pipeline aprobado.**
- **[PENDIENTE]** El job Android no se ha probado en el runner (tiempos, SDK preinstalado).

# 12. Estado de Git

| Elemento | Estado |
|---|---|
| Rama actual | `feature/munierp-standalone` |
| HEAD | `2035e5d21cc4aac73258c8925713ad51a88ddf00` (sin commits nuevos) |
| `main` | `d5b64b07ca1ff389837e5ac20373d8f453c218e8` (sin cambios; = `origin/main`) |
| Rama de respaldo | `backup/pre-f0-2035e5d` → `2035e5d` (local) |
| Commits / push / merge / stash | Ninguno / ninguno / ninguno / ninguna entrada |
| Archivos rastreados modificados | 18 (+516/−88), todos del plan |
| Archivos nuevos sin seguimiento | 5 rutas de F0 + `docs/munierp/auditorias/` |
| Cachés `.gradle` rastreadas | 11 archivos `apps/frontend/android/.gradle/**` modificados. Ya lo estaban antes de F0 y Gradle los vuelve a actualizar al compilar. **No deben incluirse en un futuro commit** |

**Avisos de Git.** `CRLF will be replaced by LF` en el workflow y en los documentos 21 y 22. Los archivos del repositorio ya se guardan en CRLF y los editados siguen esa convención; el aviso procede de la normalización configurada y no afecta al contenido.

<!-- pagebreak -->

# 13. Regresiones pendientes y observaciones

| N.º | Tema | Clasificación | Acción propuesta |
|---|---|---|---|
| ERP-PRE-01 | 3 pruebas de `m01.frontend` desalineadas con la interfaz desde `d5b64b0` | [HECHO] preexistente en `main` | Decisión D-6 del responsable del ERP (actualizar pruebas o interfaz), en un cambio separado |
| OBS-01 | `sales.test.js` excede 5 s bajo carga | [HECHO] intermitente; ajeno a F0 | Vigilar en CI; si se repite, revisar el límite de esa prueba en un cambio del ERP |
| OBS-02 | APK de YJ Nexo local firmado con el certificado «MuniERP IA QA» | [HECHO] configuración previa | No distribuir; F5 (keystores propios por variante) |
| OBS-03 | `debug.keystore` único y no versionado | [RIESGO] R-13 | Copia cifrada fuera del repositorio |
| OBS-04 | Cachés `.gradle` rastreadas por Git | [HECHO] previo | Excluirlas de cualquier commit; valorar `.gitignore` en un cambio aparte |
| OBS-05 | `dist/favicon.svg` residual tras compilar MuniERP y luego YJ Nexo | [HECHO] artefacto ignorado | Ninguna (no referenciado); limpieza solo con autorización |
| OBS-06 | Workflow sin ejecutar en GitHub | [PENDIENTE] | Primera ejecución tras el push autorizado |
| OBS-07 | `node_modules` enlazado a `erp-dep-munierp` | [HECHO] | Sin instalaciones; *lockfiles* idénticos; no se detectaron escrituras nuevas de Gradle en `node_modules` compartido |
| OBS-08 | Mensajes de Gradle con acentos mal representados en consola | [HECHO] cosmético | Ninguna (codificación de consola de Windows) |

# 14. Rollback disponible

Sin `git reset --hard` y sin eliminar nada salvo autorización expresa:

1. Archivos rastreados: `git restore --source=2035e5d -- <archivo>` (18 archivos de §4).
2. Archivos nuevos (5 rutas): se conservan hasta autorizar su eliminación. Sin ellos referenciados, la compilación de YJ Nexo de `2035e5d` no se ve afectada.
3. Tras un futuro commit: `git revert <commit F0>`.
4. Referencia de comparación permanente: rama `backup/pre-f0-2035e5d`.
5. APK v2 exportado: se conserva. Si no se distribuye, el siguiente `versionCode` será 3, lo que es seguro porque los códigos solo crecen.

# 15. Estado final y próximos pasos

**Resultado de F0: IMPLEMENTADA Y VERIFICADA EN LOCAL, CONFORME CON EL PLAN; CONDICIÓN PENDIENTE: ERP-PRE-01.**

**Criterios de aceptación (plan §13):**

| N.º | Criterio | Estado |
|---|---|---|
| 1 | 42 regresiones recuperadas; solo quedan las 3 de ERP-PRE-01, sin modificar | Cumplido |
| 2 | Backend idéntico a la línea base; `apps/backend/**` sin diferencias | Cumplido |
| 3 | Web: YJ Nexo por defecto y MuniERP con `APP_VARIANT=munierp`, verificados por contenido | Cumplido |
| 4 | Android: `com.erpsystem` «YJ Nexo» y `com.munierp.ia.qa` «MuniERP IA»; guardias efectivas | Cumplido |
| 5 | Logotipo con los SHA-256 de referencia | Cumplido |
| 6 | Ningún archivo compartido con valores MuniERP por defecto | Cumplido (comprobación estática) |
| 7 | CI con suites completas y las dos variantes, sin `--testPathPattern` | Implementado; **pendiente de ejecución y en rojo esperado por ERP-PRE-01** |
| 8 | Autenticación, permisos y módulo municipal sin cambios funcionales | Cumplido |
| 9 | Nada de `main` ni de las mejoras posteriores a `49d6e59` se pierde | Cumplido (V-04) |
| 10 | APK MuniERP: `com.munierp.ia.qa`, `versionCode` > anterior, huella `26c11d59…41a2` | Cumplido |
| 11 | Render, Atlas, secretos, keystores y APK previos intactos; nada eliminado | Cumplido |

**Próximos pasos, que requieren autorización:**

1. Revisar el *diff* y autorizar el commit en `feature/munierp-standalone`, excluyendo `apps/frontend/android/.gradle/**`.
2. Autorizar el push para la primera ejecución del CI.
3. Decidir D-6 (ERP-PRE-01) con el responsable del ERP.
4. Distribuir el APK MuniERP v2 solo tras validarlo en un dispositivo autorizado (opcional: V-13).
5. Hacer la copia cifrada del `debug.keystore`.
