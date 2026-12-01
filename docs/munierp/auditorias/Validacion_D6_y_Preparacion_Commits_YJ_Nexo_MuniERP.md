# Validación D-6 y preparación de commits — YJ Nexo ERP y MuniERP IA

| Campo | Valor |
|---|---|
| Autorización | Opción A de D-6, solo en local. El diseño vigente es el de `main@d5b64b0` |
| Repositorio / rama | `feature/munierp-standalone` · HEAD `2035e5d` (sin commits nuevos) · `main` `d5b64b0` (sin cambios) |
| Fecha | 2026-11-30 |
| Resultado D-6 | **IMPLEMENTADA Y VALIDADA EN LOCAL.** *Frontend* 414 / 0 / 9, *backend* 1 244 / 0 / 22 |
| Publicación | **Preparada, no ejecutada.** Sin commits, push, PR, merge ni despliegues |

<!-- pagebreak -->

# 1. Resumen

- **D-6 implementada.** Solo cambian las tres pruebas de `apps/frontend/tests/m01.frontend.test.js` (+29 / −3), cada una con comentarios «Antes/Ahora». No se modificó la interfaz, el backend ni MuniERP IA. No se usó `skip`, `only`, `failing` ni ningún filtro de rutas.
- **ERP-PRE-01 cerrado.** La suite *frontend* completa da **414 aprobadas, 0 fallidas y 9 pendientes**, igual en dos ejecuciones, como se había previsto. El *backend* da 1 244 aprobadas, 0 fallidas y 22 pendientes. La comprobación estática de F0 es correcta.
- **Sin regresiones nuevas.** Las 48 suites del *frontend* pasan. OBS-01 (`sales.test.js` con tiempo límite de 5 s bajo carga) no apareció.
- **Publicación preparada.** Hay dos listas exactas de rutas (§5), comprobadas con `git add --dry-run`. Excluyen `apps/frontend/android/.gradle/**` y todos los PDF. Las rutas absolutas personales de los informes MD se cambiaron por rutas relativas, y los originales se conservan fuera del repositorio.

# 2. Cambios D-6

## 2.1 Qué verifica ahora cada prueba

| Prueba | Requisito | Antes | Ahora |
|---|---|---|---|
| `detail confirms status before sending` | Confirmación previa y cancelación sin efectos | Esperaba el texto `Estado: inactive`; no comprobaba la cancelación | **Cancelar:** la confirmación se cierra y `changeStatus` no se llama. **Confirmar:** antes de confirmar no se llama; después se llama **exactamente 1 vez** con `(item._id, 'inactive')`, se muestra la insignia `inactive`, el botón pasa a «Activar usuario» y la confirmación se cierra |
| `roles distinguish protected system and editable custom roles` | Los roles del sistema no se pueden editar | Esperaba `user — Sistema protegido`; solo comprobaba «user» | Exactamente 2 insignias «Sistema protegido» y 1 «Personalizado». Sin «Editar rol user» **ni «Editar rol sales»**. Con «Editar rol qa_custom» |
| `roles read only hides create/edit` | `roles.read` no permite crear ni editar | Esperaba el mismo texto visual | El listado carga (se consulta la API y aparecen 2 insignias de sistema). Sin «Crear rol», sin «Editar rol qa_custom» **ni «Editar rol sales»** |

Se mantienen todas las aserciones funcionales y de seguridad que ya existían. Solo se quitaron las tres búsquedas de texto del diseño anterior.

## 2.2 Diff D-6

```diff
@@ test('detail confirms status before sending')
   await waitFor(() => expect(ui.getByText('Desactivar usuario')).toBeTruthy());
+  // D-6 · Antes: no se comprobaba la cancelación.
+  // Ahora: cancelar cierra la confirmación sin enviar ningún cambio.
+  fireEvent.press(ui.getByText('Desactivar usuario'));
+  fireEvent.press(ui.getByText('Cancelar cambio'));
+  expect(ui.queryByText('Confirmar cambio')).toBeNull();
+  expect(userService.changeStatus).not.toHaveBeenCalled();
   fireEvent.press(ui.getByText('Desactivar usuario'));
   expect(userService.changeStatus).not.toHaveBeenCalled();
   fireEvent.press(ui.getByText('Confirmar cambio'));
-  await waitFor(() => expect(ui.getByText('Estado: inactive')).toBeTruthy());
+  // D-6 · Antes: getByText('Estado: inactive') (texto previo al diseño de d5b64b0).
+  // Ahora: se envía exactamente un cambio con el estado correcto, la insignia muestra «inactive»
+  // y la acción disponible pasa a «Activar usuario».
+  await waitFor(() => expect(ui.getByText('Activar usuario')).toBeTruthy());
+  expect(userService.changeStatus).toHaveBeenCalledTimes(1);
+  expect(userService.changeStatus).toHaveBeenCalledWith(item._id, 'inactive');
+  expect(ui.getByText('inactive')).toBeTruthy();
+  expect(ui.queryByText('Confirmar cambio')).toBeNull();

@@ test('roles distinguish protected system and editable custom roles')
-  await waitFor(() => expect(ui.getByText('user — Sistema protegido')).toBeTruthy());
+  // D-6 · Antes: getByText('user — Sistema protegido') (nombre y tipo en un solo texto).
+  // Ahora: con el diseño de d5b64b0 el nombre y el tipo son elementos separados; se comprueba
+  // el número exacto de roles protegidos (user, sales) y personalizados (qa_custom).
+  await waitFor(() => expect(ui.getByText('user')).toBeTruthy());
+  expect(ui.getAllByText('Sistema protegido')).toHaveLength(2);
+  expect(ui.getAllByText('Personalizado')).toHaveLength(1);
   expect(ui.queryByText('Editar rol user')).toBeNull();
+  // D-6 · Antes: solo se comprobaba el rol del sistema «user». Ahora: también «sales».
+  expect(ui.queryByText('Editar rol sales')).toBeNull();
   expect(ui.getByText('Editar rol qa_custom')).toBeTruthy();

@@ test('roles read only hides create/edit')
-  await waitFor(() => expect(ui.getByText('user — Sistema protegido')).toBeTruthy());
+  // D-6 · Antes: esperaba el texto 'user — Sistema protegido'.
+  // Ahora: espera a que el listado cargue (rol «user» y sus 2 insignias de sistema protegido)
+  // y mantiene las aserciones de solo lectura.
+  await waitFor(() => expect(ui.getByText('user')).toBeTruthy());
+  expect(ui.getAllByText('Sistema protegido')).toHaveLength(2);
+  expect(roleService.getAll).toHaveBeenCalled();
   expect(ui.queryByText('Crear rol')).toBeNull();
+  expect(ui.queryByText('Editar rol sales')).toBeNull();
   expect(ui.queryByText('Editar rol qa_custom')).toBeNull();
```

## 2.3 Alcance respetado

- `git diff --name-only -- apps/frontend/src apps/backend` solo muestra `App.js` y `api-target.js`, ambos de F0 y sin cambios desde su validación. D-6 no tocó ningún archivo de `src/` ni del backend.
- `UserDetail` y `RolesScreen` solo se usan en `MainNavigator` (ERP). MuniERP IA no se ve afectado, y su comprobación estática y sus pruebas siguen aprobando.

# 3. Resultados reales de las pruebas

| Ejecución | Comando | Resultado |
|---|---|---|
| `m01.frontend.test.js` | `npx jest tests/m01.frontend.test.js` | **21 de 21 aprobadas** (antes de D-6: 18 aprobadas, 3 fallidas) |
| *Frontend* completo, 1.ª ejecución | `npm test` (`jest --runInBand`) | **48 de 48 suites; 414 aprobadas, 0 fallidas, 9 pendientes** (423); código de salida 0 |
| *Frontend* completo, 2.ª ejecución | `npm test` | **48 de 48 suites; 414 / 0 / 9**; código de salida 0 |
| *Backend* completo | `npm test` (mocha) | **1 244 aprobadas, 0 fallidas, 22 pendientes**; código de salida 0. Las pendientes requieren Mongo real, como antes |
| Comprobación estática F0 | `node scripts/check-munierp-standalone.cjs` | «comprobaciones estáticas correctas»; código de salida 0 |

**Evolución del *frontend*:**

| Momento | Aprobadas | Fallidas | Pendientes |
|---|---|---|---|
| Línea base `2035e5d` | 358 | 45 | 9 |
| Tras F0 | 411 | 3 | 9 |
| **Tras D-6** | **414** | **0** | **9** |

Las 9 pendientes son `test.todo` que ya existían y no se tocaron. Ninguna prueba se omitió ni se desactivó, y no hay `.skip`, `.only`, `xit`, `xtest` ni `xdescribe` en `m01.frontend.test.js`.

# 4. Revisión de los cambios locales

## 4.1 Rutas personales en los informes

| Informe MD | Rutas sustituidas | Sustitución |
|---|---|---|
| `Auditoria_Maestra_Integracion_YJ_Nexo_MuniERP_IA.md` | 2 | Prefijo absoluto del directorio de trabajo → `..\` (relativo a la raíz del repositorio) |
| `Plan_F0_Restitucion_YJ_Nexo_Variantes_MuniERP_IA.md` | 2 | Igual |
| `Reporte_Implementacion_F0_YJ_Nexo_MuniERP.md` | 1 | Igual |

- **Originales conservados**, byte a byte, en `..\evidencias-munierp-f0\md-originales-20261130\`, fuera del repositorio. No se eliminó ningún archivo.
- **PDF sin cambios.** Siguen conteniendo las rutas originales como evidencia local y **no** forman parte de ningún commit.
- **Comprobación final.** Ningún archivo de las dos listas contiene ya rutas absolutas de usuario ni direcciones de correo. La única coincidencia es el nombre público del repositorio (`JessBlack-GT/erp-dep`).

## 4.2 Secretos, certificados y artefactos

Revisé las 2 649 líneas añadidas en las rutas de los dos commits:

| Comprobación | Resultado |
|---|---|
| Cadenas Mongo, claves privadas PEM, JWT, claves AWS, GitHub, OpenAI o Slack, `JWT_SECRET`, `api_key` | **Ninguna** |
| Contraseñas | Solo `-storepass android` del keystore desechable de CI. Es la contraseña pública estándar de depuración de Android; ya estaba documentada |
| Keystores, certificados privados, `.env`, APK o AAB | **Ninguno** en las listas. `debug.keystore` sigue ignorado y sin cambios. Los APK están fuera del repositorio |
| Cachés `.gradle` | 11 archivos modificados, **excluidos** de ambas listas |
| PDF | 5 archivos, **excluidos** de ambas listas |

## 4.3 Logotipo aprobado

Las cinco huellas SHA-256 coinciden con las de referencia y no hay cambios en Git en sus carpetas:

| Archivo | SHA-256 |
|---|---|
| `src/assets/munierp-horizontal-approved.png` | `1e3ccb45e3d4…` |
| `src/assets/munierp-isotipo-approved.png` | `ba356afb54e4…` |
| `assets/munierp-horizontal-approved.svg` | `241623b27851…` |
| `assets/munierp-favicon.svg` | `897b3e7ab92e…` |
| `android/app/src/main/res/drawable-nodpi/munierp_brand.png` | `ba356afb54e4…` |

<!-- pagebreak -->

# 5. Commits propuestos (no ejecutados)

## 5.1 Commit 1 — `F0: restituye YJ Nexo y habilita variantes MuniERP IA`

26 rutas: 18 modificadas, 5 nuevas de F0 y 3 informes MD.

| Grupo | Rutas |
|---|---|
| Configuración y entradas | `apps/frontend/app.json` · `apps/frontend/babel.config.js` · `apps/frontend/metro.config.js` · `apps/frontend/index.munierp.js` (nuevo) · `apps/frontend/src/web-munierp.jsx` (nuevo) |
| Código de la app | `apps/frontend/src/app/App.js` · `apps/frontend/src/constants/api-target.js` |
| Scripts | `apps/frontend/scripts/web.cjs` · `apps/frontend/scripts/check-munierp-standalone.cjs` · `apps/frontend/scripts/build-munierp-android-qa.ps1` · `apps/frontend/scripts/build-munierp-standalone-qa.ps1` |
| Android | `apps/frontend/android/app/build.gradle` · `apps/frontend/android/app/src/main/AndroidManifest.xml` · `apps/frontend/android/app/src/main/java/com/erpsystem/MainApplication.java` · `apps/frontend/android/app/src/main/res/values/strings.xml` · `apps/frontend/android/app/src/munierp/res/values/strings.xml` (nuevo) |
| Pruebas | `apps/frontend/tests/municipal.standalone.test.js` · `apps/frontend/tests/municipal.standalone-phase1.test.js` · `apps/frontend/tests/municipal.variants.test.js` (nuevo) |
| CI | `.github/workflows/munierp-standalone-qa.yml` |
| Documentación | `docs/munierp/21-STANDALONE.md` · `docs/munierp/22-STANDALONE-FASE1.md` · `docs/munierp/23-VARIANTES-F0.md` (nuevo) |
| Informes | `docs/munierp/auditorias/Auditoria_Maestra_Integracion_YJ_Nexo_MuniERP_IA.md` · `docs/munierp/auditorias/Plan_F0_Restitucion_YJ_Nexo_Variantes_MuniERP_IA.md` · `docs/munierp/auditorias/Reporte_Implementacion_F0_YJ_Nexo_MuniERP.md` |

Diff de código: 18 archivos, +516 / −88, más los 5 nuevos. `git add --dry-run` con esta lista devuelve exactamente 26 rutas y ninguna de `.gradle`.

## 5.2 Commit 2 — `D-6: actualiza pruebas M01 al diseño vigente del ERP`

3 rutas:

- `apps/frontend/tests/m01.frontend.test.js` (+29 / −3)
- `docs/munierp/auditorias/Revision_D6_y_Preparacion_GitHub_YJ_Nexo_MuniERP.md`
- `docs/munierp/auditorias/Validacion_D6_y_Preparacion_Commits_YJ_Nexo_MuniERP.md` (este informe)

## 5.3 Cobertura y exclusiones

- Las dos listas cubren **todos** los cambios locales, salvo las exclusiones deliberadas. La comparación entre los archivos cambiados y las listas no deja ninguna ruta fuera.
- **Excluidos:** `apps/frontend/android/.gradle/**` (11 archivos) y los 5 PDF de `docs/munierp/auditorias/`.

## 5.4 Secuencia propuesta (pendiente de autorización)

```powershell
# Commit 1: rutas explícitas, nunca git add -A ni git add .
git add -- <26 rutas del apartado 5.1>
git diff --cached --name-only    # comprobar: 26 rutas, ninguna .gradle ni .pdf
git commit -m "F0: restituye YJ Nexo y habilita variantes MuniERP IA"
# Commit 2
git add -- <3 rutas del apartado 5.2>
git diff --cached --name-only    # comprobar: 3 rutas
git commit -m "D-6: actualiza pruebas M01 al diseño vigente del ERP"
```

**Después:**

1. Ejecutar de nuevo las suites completas sobre el HEAD resultante.
2. Push solo a `feature/munierp-standalone`.
3. Revisar el primer resultado de los 3 jobs del workflow.
4. Abrir el PR hacia `main` sin hacer merge.

**Nota:** con solo el commit 1 aplicado, el árbol vuelve a tener los 3 fallos de ERP-PRE-01. La rama queda en verde con el commit 2. Por eso los dos commits deben publicarse juntos en el mismo push.

# 6. Riesgos pendientes

| ID | Riesgo | Estado | Acción |
|---|---|---|---|
| R-CI | El workflow nunca se ha ejecutado en GitHub. En local el equivalente pasa, pero el *runner* Linux, el keystore desechable y el SDK son distintos | Abierto | Revisar el primer resultado tras el push autorizado |
| OBS-01 | `sales.test.js` superó su límite de 5 s bajo carga de CPU durante F0 | No reapareció en las 2 ejecuciones | Vigilar en CI |
| R-GRADLE | 18 archivos de caché `.gradle` versionados (11 modificados) en el repositorio | Excluidos de los commits | Cambio separado y autorizado: `git rm --cached` y entrada en `.gitignore` |
| R-RUTAS | Archivos ya versionados en `main` contienen rutas personales: `docs/munierp/20-APK-ANDROID-QA.md`, `docs/qa/M03-VALIDATION.md`, `docs/qa/history/M03-phase8.md`, `android/local.properties`, `.gradle/config.properties` | Fuera del alcance de F0 y D-6 | Limpieza separada si se desea |
| R-KEY | El keystore QA de MuniERP existe solo en este *worktree* (ignorado por Git) | Abierto | Copia de seguridad cifrada fuera del repositorio, autorizada por el responsable |
| R-APK | El APK v2 de MuniERP no se ha validado en un dispositivo | Abierto | Instalarlo como actualización sobre el v1 y hacer una prueba de humo |
| A11Y | Las insignias de estado y rol no tienen una etiqueta accesible con contexto («Estado», «Rol») | Mejora opcional | Fuera de D-6 |

# 7. Estado final de Git

| Elemento | Estado |
|---|---|
| Rama actual | `feature/munierp-standalone` |
| HEAD | `2035e5d` (sin commits nuevos) |
| `main` y `origin/main` | `d5b64b0` (sin cambios) |
| Rama de respaldo | `backup/pre-f0-2035e5d` → `2035e5d` (conservada) |
| Índice (*staging*) | Vacío; no se añadió nada |
| Modificados (versionados) | 19 de F0 y D-6, más 11 cachés `.gradle` excluidas |
| Nuevos sin versionar | 5 rutas de F0 y `docs/munierp/auditorias/` (5 MD y 5 PDF, contando el de este informe) |
| *Stash* | Vacío |
| Commits, push, PR, merge, despliegues | **Ninguno** |
| Render, Atlas, keystores, certificados, logotipo | Sin cambios |
| Archivos eliminados | Ninguno |
| Archivo creado fuera del repositorio | `..\evidencias-munierp-f0\md-originales-20261130\` (3 MD originales) |
