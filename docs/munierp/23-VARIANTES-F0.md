# MuniERP IA — 23 ADR de variantes de compilación (Fase F0)

**Estado:** implementado en local en `feature/munierp-standalone` (F0); pendiente de commit autorizado.
**Sustituye** a `21-STANDALONE.md` y `22-STANDALONE-FASE1.md` en todo lo relativo al punto de entrada, al destino de API y a la identidad Android. Esos documentos se conservan como historial.

## Decisión

YJ Nexo ERP es la plataforma principal y MuniERP IA es su extensión municipal. Ambas se compilan desde **el mismo código** como dos variantes:

| | YJ Nexo ERP (`yjnexo`, por defecto) | MuniERP IA (`munierp`) |
|---|---|---|
| Entrada nativa | `index.js` → `src/app/App.js` (ERP + entrada Municipal) | `index.munierp.js` → `MunicipalStandaloneApp` |
| Entrada web | `src/web.jsx` | `src/web-munierp.jsx` |
| Android | flavor `yjnexo`, `com.erpsystem`, «YJ Nexo», `@mipmap/ic_launcher` | flavor `munierp`, `com.munierp.ia.qa`, «MuniERP IA», `@drawable/munierp_brand` (logotipo aprobado, sin modificar) |
| API por defecto | `https://yj-nexo-api.onrender.com/api/v1` (o el modo QA heredado) | Web: `/api/v1` del mismo origen. Android: `MUNIERP_STANDALONE_API_BASE_URL` (obligatoria) |

Se comparten `AuthContext`, `services/api.js`, `features/municipal/**`, componentes, tema y backend. La autenticación, los permisos y el módulo municipal no cambian.

## Cómo compilar

**Web:**

```
npm run build:web --workspace apps/frontend
APP_VARIANT=munierp EXPO_PUBLIC_API_BASE_URL=/api/v1 npm run build:web --workspace apps/frontend
```

Una `APP_VARIANT` distinta de `yjnexo` o `munierp` falla antes de escribir archivos. Cualquier servicio que despliegue la web municipal desde esta rama debe definir `APP_VARIANT=munierp`.

**Android (una variante por invocación de Gradle):**

```
cd apps/frontend/android
.\gradlew.bat :app:assembleYjnexoRelease
pwsh -NoProfile -File apps/frontend/scripts/build-munierp-standalone-qa.ps1 -ApiBaseUrl https://<servicio-qa>.onrender.com/api/v1
```

El script de MuniERP:

- Calcula `MUNIERP_QA_VERSION_CODE` como el máximo de los APK de `apk-munierp-standalone` más 1.
- Comprueba paquete, certificado (huella `26c11d59…41a2`), `versionCode`, nombre, icono (píxel a píxel con el logotipo aprobado) y URL de API.
- Exporta `MuniERP-IA-QA-v<N>-<fecha>.apk` sin sobrescribir.

El APK QA heredado de YJ Nexo (`com.erpsystem`) se genera con `build-munierp-android-qa.ps1`, que ahora usa `:app:assembleYjnexoRelease`.

**Android en desarrollo (debug, P0-2):** con los *flavors*, `installDebug` es ambiguo y `assembleDebug` compila las dos variantes, así que la guardia lo rechaza. Use los scripts del paquete. Funcionan igual en Windows PowerShell y en Linux porque el entorno lo fija `scripts/android-variant.cjs`, no la sintaxis del intérprete de comandos:

```
npm run android --workspace apps/frontend                    # yjnexoDebug, com.erpsystem
npm run android:munierp --workspace apps/frontend            # munierpDebug, com.munierp.ia.qa, YJ_APP_VARIANT=munierp
npm run android --workspace apps/frontend -- --dry-run       # muestra el plan sin ejecutar
npm run android:munierp --workspace apps/frontend -- --assemble   # solo compila el APK debug
```

- `android:munierp` usa `MUNIERP_STANDALONE_API_BASE_URL` si está definida y, si no, la API QA `https://yj-nexo-munierp-qa.onrender.com/api/v1`. Rechaza la API productiva del ERP.
- Los demás argumentos (`--deviceId`, `--port`…) se pasan a `react-native run-android`.
- La CLI es la de React Native 0.72 (`@react-native-community/cli`); Expo no es dependencia del proyecto.
- Al cambiar de variante, cierre Metro si ya estaba abierto.

## Guardias

`android/app/build.gradle` (en `gradle.taskGraph.whenReady`) rechaza:

- Dos variantes en una invocación (`assembleRelease`).
- Tareas `Munierp` sin `YJ_APP_VARIANT=munierp`, sin URL HTTPS de QA, con la API productiva del ERP o, en *release*, sin `versionCode` ≥ 2.
- Tareas `Yjnexo` con variables de MuniERP.
- El modo QA heredado con la variante `munierp`.

`babel.config.js` rechaza una URL municipal fuera de la variante `munierp`.

## `app.json`

Se codifica en UTF-8 **sin BOM**. Motivos:

- RFC 8259 prohíbe el BOM en JSON intercambiado.
- `JSON.parse` falla con BOM.
- Metro, Jest y la CLI de React Native leen el archivo igual sin BOM.

Contenido: `name` «ERPSystem» (lo exige `MainActivity`) y `displayName` «YJ Nexo».

## Pruebas preexistentes

Tres pruebas de `tests/m01.frontend.test.js` (ERP-PRE-01) fallan también en `main` desde el commit `d5b64b0`. No se modifican ni se excluyen. Ver `docs/munierp/auditorias/Plan_F0_Restitucion_YJ_Nexo_Variantes_MuniERP_IA.md` §3.3.
