# Revisión D-6 y preparación para publicación — YJ Nexo ERP y MuniERP IA

| Campo | Valor |
|---|---|
| Alcance | Decisión D-6 (ERP-PRE-01: 3 pruebas de `m01.frontend.test.js`) y revisión del diff de F0 antes de publicarlo |
| Repositorio / rama | `feature/munierp-standalone` · HEAD `2035e5d` (sin commits nuevos) |
| Fecha | 2026-11-30 |
| Cambios en código | **Ninguno.** Solo análisis; el único archivo nuevo es este reporte |
| Dictamen D-6 | **La interfaz no perdió funcionalidad. Las 3 pruebas conservan una expectativa visual obsoleta** |
| Dictamen GitHub | **LISTO PARA PUBLICAR CON CONDICIONES** (ver §4) |

<!-- pagebreak -->

# 1. Resumen

- **Origen de ERP-PRE-01.** `m01.frontend.test.js` no ha cambiado desde `88249bd` (2026-09-29). El commit `d5b64b0` («publish validated frontend and Android setup», 2026-10-07, ya en `main`) rediseñó las tarjetas de `UserDetail` y `RolesScreen`: el estado y el tipo de rol, que eran texto concatenado, pasaron a ser insignias (`Badge`). Las pruebas no se actualizaron. Los 3 fallos existen igual en `main`; F0 no los causa.
- **Hallazgo.** Las 3 pruebas fallan solo en el **primer texto que buscan** (`Estado: inactive` y `user — Sistema protegido`). Las aserciones de permisos y de confirmación que vienen después no llegan a ejecutarse, pero el comportamiento existe. Lo demostré con una prueba temporal fuera del repositorio (6 de 6 aprobadas, §2.4).
- **Recomendación D-6.** Realinear las 3 pruebas con la interfaz aprobada en `d5b64b0`, cambiando el texto visual por aserciones de comportamiento **más estrictas** que las originales. No se modifica la interfaz. Se hace en un cambio separado de F0 y con el visto bueno del responsable del ERP.
- **Diff de F0.** No contiene secretos, certificados, keystores, APK ni artefactos de compilación. Todo el cambio está dentro del plan. Hay que excluir las cachés `.gradle` versionadas, y se recomienda quitar 5 rutas locales con el nombre de usuario de los informes antes de publicarlos.

# 2. Decisión D-6: análisis de las tres pruebas

## 2.1 `detail confirms status before sending`

| Aspecto | Detalle |
|---|---|
| Requisito original | M01 (`docs/modules/USERS-SECURITY.md`): cambiar el estado de un usuario exige **confirmación previa**; no se envía nada antes de confirmar; tras confirmar se muestra el nuevo estado. El cambio revoca las sesiones del usuario |
| Expectativa de la prueba | Texto exacto `Estado: inactive` (antes de `d5b64b0`, `<Text>Estado: {item.status}</Text>`) |
| Interfaz actual | Insignia con el valor `inactive`, sin el prefijo «Estado:». El botón cambia a «Activar usuario». La tarjeta de confirmación avisa «Confirmar cambio a inactive. Se cerrarán las sesiones del usuario.» y tiene «Cancelar cambio» |
| ¿Funcionalidad perdida? | **No.** `changeStatus` no se llama antes de confirmar, se llama una vez con `('qa-id', 'inactive')` y el estado mostrado se actualiza. La prueba ya pasa por `expect(changeStatus).not.toHaveBeenCalled()` y falla solo en el texto final |
| Diagnóstico | **Expectativa visual obsoleta** |

## 2.2 `roles distinguish protected system and editable custom roles`

| Aspecto | Detalle |
|---|---|
| Requisito original | RolesScreen distingue roles del sistema protegidos y roles personalizados editables; solo los editables tienen acción de edición (`docs/security/RBAC.md`, M01) |
| Expectativa de la prueba | Texto único `user — Sistema protegido` (antes, `{r.name} — {etiqueta}` en un solo `<Text>`) |
| Interfaz actual | Nombre del rol como encabezado e insignia aparte «Sistema protegido» o «Personalizado». «Editar rol …» solo aparece si `r.editable && can('roles.manage')` |
| ¿Funcionalidad perdida? | **No.** `user` y `sales` (sistema) no tienen botón de edición; `qa_custom` sí. La interfaz no habilita la edición de roles del sistema |
| Diagnóstico | **Expectativa visual obsoleta** (el texto se dividió en dos elementos) |

## 2.3 `roles read only hides create/edit`

| Aspecto | Detalle |
|---|---|
| Requisito original | Con solo `roles.read` se pueden consultar los roles, pero no crear ni editar (`roles.manage` es obligatorio para `POST`/`PATCH /roles`) |
| Expectativa de la prueba | Espera al mismo texto `user — Sistema protegido` antes de comprobar los permisos |
| Interfaz actual | «Crear rol» y «Editar rol …» se condicionan a `can('roles.manage')`. Sin `roles.read` muestra «Sin permiso para consultar roles.» y no llama a la API |
| ¿Funcionalidad perdida? | **No.** La restricción de solo lectura se cumple |
| Diagnóstico | **Expectativa visual obsoleta** en la condición de espera; las aserciones de permisos siguen siendo válidas |

## 2.4 Evidencia: prueba temporal fuera del repositorio

Ejecuté una sonda Jest en el directorio temporal de la sesión, con los mismos *mocks* y datos que `m01.frontend.test.js`, contra el código actual y sin tocar el repositorio:

| Caso de la sonda | Resultado |
|---|---|
| P1 — Confirma antes de enviar; `changeStatus` se llama una vez con `('qa-id','inactive')`; se muestra `inactive` y «Activar usuario»; la tarjeta de confirmación se cierra | Aprobada |
| P1b — «Cancelar cambio» no envía nada | Aprobada |
| P1c — Sin `users.status` no aparece el control de estado | Aprobada |
| P2 — 2 insignias «Sistema protegido», 1 «Personalizado»; sin «Editar rol user/sales»; con «Editar rol qa_custom» | Aprobada |
| P3 — Solo `roles.read`: sin «Crear rol» ni «Editar rol qa_custom» | Aprobada |
| P3b — Sin `roles.read`: mensaje de denegación y ninguna llamada a `roleService.getAll` | Aprobada |

**6 de 6 aprobadas.** La sonda no forma parte del repositorio ni del diff.

## 2.5 Corrección mínima recomendada (opción A)

Actualizar **solo** las tres pruebas en `apps/frontend/tests/m01.frontend.test.js`, cambiando el texto visual por aserciones de comportamiento. Cada prueba queda **igual o más estricta** que la original; no se debilita ni se elimina ninguna aserción de seguridad.

| Prueba | Antes (texto visual) | Propuesta (comportamiento) |
|---|---|---|
| 1 | `getByText('Estado: inactive')` | Mantener `not.toHaveBeenCalled()` antes de confirmar. **Añadir:** `changeStatus` llamado 1 vez con `(item._id, 'inactive')`, insignia `inactive` visible y botón «Activar usuario» visible |
| 2 | `waitFor(getByText('user — Sistema protegido'))` | `waitFor(getByText('user'))`; `getAllByText('Sistema protegido')` con longitud 2 y `getAllByText('Personalizado')` con longitud 1. Mantener `Editar rol user` ausente y `Editar rol qa_custom` presente. **Añadir:** `Editar rol sales` ausente |
| 3 | La misma espera visual | La misma espera semántica de la prueba 2, más 2 insignias «Sistema protegido». Mantener «Crear rol» y «Editar rol qa_custom» ausentes |

**Por qué no es «modificar la prueba para que pase».** La expectativa que se retira es la forma de presentar el texto, que cambió en un rediseño publicado en `main`. Los requisitos funcionales (confirmación previa, protección de los roles del sistema, solo lectura) se siguen comprobando, ahora con más precisión: la prueba 1 verifica además los argumentos enviados a la API y la prueba 2 cubre los dos roles del sistema.

**Opción B, descartada como principal.** Restaurar en la interfaz los textos `Estado: …` y `nombre — tipo`. Revierte un diseño ya validado en `main` y no recupera ninguna función. Solo procede si el responsable del ERP considera que esas etiquetas textuales son un requisito.

**Mejora opcional, fuera de D-6.** Las insignias muestran el valor (`inactive`, `user`) sin una etiqueta accesible que diga «Estado» o «Rol». Si se quiere, se puede añadir un `accessibilityLabel` en las insignias de `UserDetail` y `RolesScreen`, **sin cambiar** el componente compartido `Badge`, que también usa MuniERP. Es una mejora de accesibilidad separada, no una corrección de D-6.

## 2.6 Permisos, seguridad e impacto en MuniERP IA

- **Permisos y controles.** La opción A no cambia ningún archivo de `src/`. Los permisos (`users.status`, `users.assignRole`, `roles.read`, `roles.manage`), la protección de superadmin, la confirmación previa y la revocación de sesiones en el backend quedan igual.
- **MuniERP IA.** `UsersScreen`, `UserDetail` y `RolesScreen` solo se importan en `MainNavigator` (ERP). `MunicipalStandaloneNavigator` no los usa (lo confirma la comprobación estática de F0). Cambiar solo `m01.frontend.test.js` no afecta a MuniERP. La opción B tampoco, mientras no se toque `components/common`.
- **Efecto esperado.** Con la opción A aplicada, la suite *frontend* quedaría en 414 aprobadas, 0 fallidas y 9 pendientes, y el job `test` del CI podría terminar en verde. Esto es una estimación: debe confirmarse ejecutando la suite después del cambio.

## 2.7 Decisión recomendada para D-6

| Prueba | Diagnóstico | Decisión recomendada |
|---|---|---|
| `detail confirms status before sending` | Expectativa visual obsoleta | **A** — realinear la prueba con aserciones de comportamiento más estrictas |
| `roles distinguish protected system and editable custom roles` | Expectativa visual obsoleta | **A** |
| `roles read only hides create/edit` | Expectativa visual obsoleta | **A** |

**Condiciones.**

1. Aprobación del responsable del ERP: confirmar que el diseño de `d5b64b0` es el vigente.
2. Commit separado de F0 (por ejemplo «D-6: alinea pruebas M01 con el diseño de d5b64b0»), con el mensaje «Antes/Ahora» en cada aserción cambiada.
3. Ejecutar las suites completas de *frontend* y *backend* tras el cambio.

<!-- pagebreak -->

# 3. Revisión del diff completo de F0

## 3.1 Inventario

| Grupo | Contenido | Dentro del plan |
|---|---|---|
| Archivos versionados modificados | 18 (+516 / −88): workflow CI, `build.gradle`, `AndroidManifest.xml`, `MainApplication.java`, `strings.xml`, `app.json`, `babel.config.js`, `metro.config.js`, 3 scripts de compilación y verificación, `web.cjs`, `App.js`, `api-target.js`, 2 pruebas *standalone*, 2 notas en `21`/`22-STANDALONE*.md` | Sí |
| Archivos nuevos de F0 | `index.munierp.js`, `src/web-munierp.jsx`, `android/app/src/munierp/res/values/strings.xml`, `tests/municipal.variants.test.js`, `docs/munierp/23-VARIANTES-F0.md` | Sí |
| Informes | `docs/munierp/auditorias/`: 4 informes en MD + PDF (≈ 3,0 MB en PDF), contando este | Documentación; publicar es decisión del responsable |
| Cachés `.gradle` | 11 archivos modificados de 18 versionados en `apps/frontend/android/.gradle/` (binarios y *locks*) | **No.** Se versionaron antes de F0 y no están en `.gitignore` |

Fuera del plan no cambia nada. `src/features/users`, `src/features/roles`, `components/common`, el backend y los cinco archivos del logotipo no aparecen en el diff de F0.

## 3.2 Secretos, certificados y artefactos

Busqué en todas las líneas añadidas (diff más archivos nuevos de texto, 2 456 líneas) y en los PDF patrones de cadenas Mongo, claves privadas PEM, tokens JWT, claves AWS, GitHub, OpenAI y Slack, `JWT_SECRET`, `api_key`, contraseñas literales y opciones de keystore:

| Comprobación | Resultado |
|---|---|
| Cadenas de conexión, claves privadas, tokens o claves de API | **Ninguna** |
| Contraseñas | Solo `-storepass android` en el workflow, que genera un keystore **desechable** de 1 día en el *runner* de CI. Es la contraseña pública estándar del keystore de depuración de Android, ya presente en `build.gradle` antes de F0. No es un secreto |
| Keystores, certificados, `.env`, APK o AAB en el diff o como archivos nuevos | **Ninguno.** `debug.keystore` está ignorado (`.gitignore:83`). Los APK están fuera del repositorio |
| Huella SHA-256 del certificado QA (`26c11d59…41a2`) | Aparece en el script de compilación y en las pruebas. Es un dato público (huella de un certificado público), no una clave |
| URL | La API productiva del ERP, la API QA de MuniERP (las dos ya públicas en el repositorio), una URL de ejemplo en las pruebas, `erp-dep.pages.dev` y `localhost` |
| `dist/`, `android/app/build/`, `android/build/` | Ignorados (`.gitignore:42-43`) |

## 3.3 Observaciones de publicación

- **OBS-P1 — cachés `.gradle` (bloqueante si se usa `git add -A`).** Hay que añadir al índice solo las rutas de F0 de forma explícita. Para dejar de versionarlas habría que usar `git rm --cached` y añadir una entrada a `.gitignore`, en un cambio separado y con autorización.
- **OBS-P2 — rutas locales en los informes (recomendado antes de publicar).** Cinco líneas de los informes contienen rutas absolutas con el nombre de usuario de Windows (ruta del *worktree*, enlace de `node_modules` y rutas de exportación de APK). No son secretos, pero revelan detalles del equipo. Conviene sustituirlas por rutas relativas o por un marcador (`<RP>\…`) y regenerar los PDF.
- **OBS-P3 — finales de línea.** El repositorio usa `* text=auto eol=lf`. Git normalizará a LF tres archivos con CRLF en la copia de trabajo al hacer commit. El diff no muestra cambios espurios.
- **OBS-P4 — PDF binarios.** Unos 3 MB. Se puede publicar solo el MD y dejar los PDF como artefactos locales; lo decide el responsable.

<!-- pagebreak -->

# 4. Dictamen de preparación para GitHub

**LISTO PARA PUBLICAR CON CONDICIONES.** El contenido de F0 es seguro y corresponde al plan. No se ha publicado nada: sigue sin autorizarse ningún commit, push ni despliegue.

| # | Condición | Tipo |
|---|---|---|
| 1 | Añadir al índice solo las 18 rutas modificadas y las 5 nuevas de F0 (más los informes si se aprueban), **nunca** `apps/frontend/android/.gradle/` ni `git add -A` | Obligatoria |
| 2 | Sustituir las 5 rutas locales con nombre de usuario en los informes y regenerar los PDF (OBS-P2) | Recomendada |
| 3 | Decidir D-6. Si se aprueba la opción A, aplicarla en un commit propio antes del primer push para que el CI pueda terminar en verde. Si no, se puede publicar F0 sabiendo que el job `test` saldrá en rojo solo por ERP-PRE-01 | Decisión del responsable |
| 4 | Primer push a `feature/munierp-standalone` (nunca a `main`) y revisión del primer resultado de los 3 jobs del workflow | Tras autorización |
| 5 | Mantener la rama `backup/pre-f0-2035e5d` hasta que el CI y la revisión estén aprobados | Obligatoria |

**Secuencia propuesta, no ejecutada:**

1. Corregir OBS-P2.
2. Commit F0 con las rutas explícitas.
3. Commit D-6, si se aprueba.
4. Suites completas en local.
5. Push a la rama de trabajo.
6. Revisar el CI.
7. PR hacia `main`, sin merge hasta que se apruebe la revisión.

**Restricciones respetadas en esta revisión.** No modifiqué código ni pruebas. No hice commits, push, merge ni despliegues. No toqué Render, Atlas, secretos, keystores ni el logotipo. No borré archivos. La sonda de §2.4 está en el directorio temporal de la sesión, fuera del repositorio.
