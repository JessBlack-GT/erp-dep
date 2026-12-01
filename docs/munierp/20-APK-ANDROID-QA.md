# APK Android de YJ Nexo QA con MuniERP

Este APK es una **actualización de pruebas para un teléfono autorizado**. Usa el mismo identificador `com.erpsystem` y se verifica contra el certificado del APK anterior. Una vez instalado reemplaza la app anterior en ese teléfono y la app aparece como **YJ Nexo QA**. No cambia el backend ni la web de producción. No usar este binario para cuentas ni datos oficiales. La firma usada reproduce la distribución de pruebas previa, no una firma de distribución productiva.

El destino queda fijo en `https://yj-nexo-munierp-qa.onrender.com/api/v1`. Las tres claves de sesión de AsyncStorage tienen un prefijo independiente para que no se lean ni envíen tokens guardados por la versión normal. No incluye contraseñas ni la URI de Atlas. Conserva sin cambios los archivos de clave de tu equipo.

La franja técnica que indica el entorno queda visible en la web de QA y no se muestra dentro del módulo en Android. El nombre del APK instalado sigue siendo **YJ Nexo QA** y la conexión permanece en el entorno de pruebas.

## Generar desde Windows

Desde la raíz de `integration/munierp-android-qa` con dependencias instaladas y Android SDK disponible:

```powershell
# Carpeta que contiene los repositorios (padre de la raíz actual). Se puede fijar con $env:YJ_RP_ROOT.
$rp = if ($env:YJ_RP_ROOT) { $env:YJ_RP_ROOT } else { Split-Path -Parent (Get-Location).Path }
$apkAnterior = Join-Path $rp "erp-dep\apps\frontend\android\app\build\outputs\apk\release\app-release.apk"
pwsh -NoProfile -File .\apps\frontend\scripts\build-munierp-android-qa.ps1 -OriginalApk $apkAnterior -OutputDirectory (Join-Path $rp "apk-munierp-qa")
```

Gradle se ejecuta en la copia municipal. El APK anterior en `erp-dep` no se modifica. El lanzador usa el `debug.keystore` al que apuntaba la compilación previa. Si ese archivo vive en otro lugar, consulta la línea **Store** del reporte `./gradlew.bat :app:signingReport` en el proyecto anterior y pasa la ruta con `-Keystore`. No compartas ni agregues ese archivo a Git.

El lanzador verifica la firma de ambos APK, el paquete, el nombre QA, el incremento de `versionCode`, el bundle incorporado y el destino fijado. Solo exporta el APK si pasan esos controles. Si ya instalaste un APK de QA, añade `-PreviousQaApk` con la ruta de ese archivo exportado y conserva `-OriginalApk` tal como está. El lanzador toma la versión más alta de las dos referencias y le suma uno. Para volver luego a una versión normal mediante actualización habrá que usar la misma firma y un `versionCode` que no sea menor que el instalado.

El identificador interno del componente es `ERPSystem` tanto en `MainActivity` como en el registro JS. No es la etiqueta pública de la app. La v2 tenía estos nombres desalineados y se debe sustituir mediante actualización, sin desinstalar. La prueba `municipal.android-launch.test.js` comprueba este contrato de arranque.

Al cambiar de sección en MuniERP, Android no debe recibir los roles web `navigation`, `main`, `listitem` ni `group`: el setter nativo de React Native 0.72.17 lanza una excepción para esos valores. Se mantienen en la web, mientras que los botones, listas, encabezados y casillas conservan sus roles válidos en Android. `municipal.android-navigation.test.js` comprueba el árbol renderizado contra los roles que admite la versión nativa instalada. La comprobación en teléfono sigue siendo necesaria.

En el registro de solicitudes, el ciudadano que se acaba de guardar aparece en el selector del mismo formulario sin recarga. El titular u operador solo ve sus dependencias activas para ese registro. Ventanilla puede elegir otras dependencias activas según sus permisos. El backend conserva la autorización definitiva.

Si la respuesta del registro es incierta, `Reintentar registro` conserva la clave y el cuerpo del primer envío mientras ese formulario siga abierto. Si ya se conoce el folio y falla solo la lectura del acuse, se muestra el folio confirmado y no se repite el alta. Si se salió del formulario, consultar el listado antes de capturar la solicitud nuevamente.

## Instalar y probar

Transfiere únicamente el APK que el script confirma como verificado, por un enlace privado o un método de tu preferencia. En Android abre el APK y acepta **Actualizar**, sin desinstalar la app anterior. No se necesita USB, `adb`, Metro ni encender la PC para usar la API remota.

Entra como `obras@demo.test` con la clave de Render QA. En **MuniERP IA → Solicitudes** consulta `SJH-OBP-SOL-2026-000001` y comprueba el asunto **Prueba de persistencia en Atlas** y el evento **Registro**. Si Render estaba inactivo, espera a que `/qa-ready` responda y reintenta una vez. La prueba en Android sigue pendiente hasta instalar y verificar en el teléfono.
