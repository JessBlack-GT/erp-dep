param(
    [string]$OutputDirectory = '',
    [string]$ApiBaseUrl = 'https://yj-nexo-munierp-qa.onrender.com/api/v1',
    # Huella del certificado de los APK QA ya instalados (pública; identifica la firma, no permite firmar).
    [string]$ExpectedCertSha256 = '26c11d59f1bfadceeefd97264b0cff1b7f7533eead2d7bb4026b5d7f9a0241a2',
    [switch]$SkipChecks
)
# F0: compila el flavor Android `munierp` (com.munierp.ia.qa) del mismo código que YJ Nexo ERP.
$ErrorActionPreference = 'Stop'
$package = 'com.munierp.ia.qa'
if ($ApiBaseUrl -cnotmatch '^https://[a-z0-9-]+\.onrender\.com/api/v1$' -or
    $ApiBaseUrl -eq 'https://yj-nexo-api.onrender.com/api/v1') {
    throw 'Destino Android inválido. Solo se admite una API QA HTTPS de Render bajo /api/v1.'
}
if ($ExpectedCertSha256 -cnotmatch '^[a-f0-9]{64}$') { throw 'Huella de certificado esperada no válida.' }
$frontend = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$android = Join-Path $frontend 'android'
if (-not $OutputDirectory) { $OutputDirectory = Join-Path (Split-Path $frontend -Parent) '..\..\apk-munierp-standalone' }
if (-not $SkipChecks) {
    & node (Join-Path $PSScriptRoot 'check-munierp-standalone.cjs')
    if ($LASTEXITCODE -ne 0) { throw 'Falló la comprobación de variantes.' }
}

# Herramientas del SDK antes de compilar.
$sdkRoots = @($env:ANDROID_HOME, $env:ANDROID_SDK_ROOT, "$env:LOCALAPPDATA\Android\Sdk") | Where-Object { $_ } | Select-Object -Unique
$tools = foreach ($sdk in $sdkRoots) {
    Get-ChildItem -LiteralPath (Join-Path $sdk 'build-tools') -Directory -ErrorAction SilentlyContinue |
        Where-Object { (Test-Path (Join-Path $_.FullName 'aapt.exe')) -and (Test-Path (Join-Path $_.FullName 'apksigner.bat')) }
}
$latest = $tools | Sort-Object Name -Descending | Select-Object -First 1
if (-not $latest) { throw 'Faltan Android SDK Build-Tools (aapt y apksigner).' }
$aapt = Join-Path $latest.FullName 'aapt.exe'
$signer = Join-Path $latest.FullName 'apksigner.bat'

function Read-ApkInfo([string]$file) {
    $badging = (& $aapt dump badging $file) -join "`n"
    if ($LASTEXITCODE -ne 0) { throw "No se pudo leer el APK: $file" }
    $pkg = [regex]::Match($badging, "(?m)^package:\s+name='(?<name>[^']+)'\s+versionCode='(?<code>[0-9]+)'\s+versionName='(?<vname>[^']*)'")
    if (-not $pkg.Success) { throw "APK sin package/versionCode: $file" }
    $label = [regex]::Match($badging, "(?m)^application-label:'(?<l>[^']*)'").Groups['l'].Value
    $icon = [regex]::Match($badging, "(?m)^application:\s+label='[^']*'\s+icon='(?<i>[^']+)'").Groups['i'].Value
    $printed = (& $signer verify --print-certs $file) -join "`n"
    if ($LASTEXITCODE -ne 0) { throw "La firma del APK no pasó la verificación: $file" }
    $certs = [regex]::Matches($printed, '(?im)^Signer #\d+ certificate SHA-256 digest:\s*([a-f0-9]{64})\s*$')
    if ($certs.Count -ne 1) { throw "No se identificó un único certificado: $file" }
    [pscustomobject]@{
        Package = $pkg.Groups['name'].Value; VersionCode = [long]$pkg.Groups['code'].Value
        VersionName = $pkg.Groups['vname'].Value; Label = $label; Icon = $icon
        CertSha256 = $certs[0].Groups[1].Value.ToLowerInvariant()
    }
}

# versionCode incremental: máximo de los APK municipales ya exportados + 1 (mínimo 2). Nunca se reutiliza.
New-Item -ItemType Directory -Force -Path $OutputDirectory | Out-Null
$highest = 1L
foreach ($old in Get-ChildItem -LiteralPath $OutputDirectory -Filter '*.apk' -File) {
    $info = Read-ApkInfo $old.FullName
    if ($info.Package -ne $package) { continue }
    if ($info.CertSha256 -ne $ExpectedCertSha256) { throw "Un APK previo tiene otro certificado: $($old.Name). Se detiene la compilación." }
    if ($info.VersionCode -gt $highest) { $highest = $info.VersionCode }
}
$nextVersion = $highest + 1
if ($nextVersion -gt 2100000000) { throw 'versionCode fuera del rango admitido.' }

$vars = @('YJ_NEXO_ATLAS_QA_ANDROID_RELEASE', 'YJ_NEXO_QA_VERSION_CODE', 'YJ_NEXO_QA_KEYSTORE', 'EXPO_PUBLIC_API_BASE_URL',
    'PUBLIC_API_BASE_URL', 'YJ_NEXO_LOCAL_QA', 'MUNIERP_STANDALONE_API_BASE_URL', 'YJ_APP_VARIANT', 'MUNIERP_QA_VERSION_CODE')
$before = @{}
foreach ($key in $vars) { $before[$key] = [Environment]::GetEnvironmentVariable($key) }
Push-Location $android
try {
    foreach ($key in $vars) { [Environment]::SetEnvironmentVariable($key, $null) }
    [Environment]::SetEnvironmentVariable('YJ_APP_VARIANT', 'munierp')
    [Environment]::SetEnvironmentVariable('MUNIERP_STANDALONE_API_BASE_URL', $ApiBaseUrl)
    [Environment]::SetEnvironmentVariable('MUNIERP_QA_VERSION_CODE', [string]$nextVersion)
    & .\gradlew.bat --no-daemon :app:assembleMunierpRelease
    if ($LASTEXITCODE -ne 0) { throw 'La compilación Android falló.' }
} finally {
    Pop-Location
    foreach ($key in $vars) { [Environment]::SetEnvironmentVariable($key, $before[$key]) }
}
$apk = Join-Path $android 'app\build\outputs\apk\munierp\release\app-munierp-release.apk'
if (-not (Test-Path -LiteralPath $apk)) { throw "No se generó APK en $apk" }

# Comprobaciones previas a exportar: applicationId, certificado, versionCode, nombre, icono y URL de API.
$new = Read-ApkInfo $apk
if ($new.Package -ne $package) { throw "Paquete inesperado ($($new.Package)); se detiene la exportación." }
if ($new.CertSha256 -ne $ExpectedCertSha256) { throw 'El certificado no coincide con el de los APK instalados; no podría actualizarlos.' }
if ($new.VersionCode -ne $nextVersion -or $new.VersionName -ne "1.0-munierp-qa.$nextVersion") { throw 'versionCode/versionName inesperados.' }
if ($new.Label -ne 'MuniERP IA') { throw "Nombre de aplicación inesperado: $($new.Label)" }

Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
Add-Type -AssemblyName System.Drawing
function Get-Pixels([System.Drawing.Bitmap]$bmp) {
    $rect = [System.Drawing.Rectangle]::new(0, 0, $bmp.Width, $bmp.Height)
    $data = $bmp.LockBits($rect, [System.Drawing.Imaging.ImageLockMode]::ReadOnly, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    try {
        $bytes = [byte[]]::new([Math]::Abs($data.Stride) * $bmp.Height)
        [System.Runtime.InteropServices.Marshal]::Copy($data.Scan0, $bytes, 0, $bytes.Length)
        return ,$bytes
    } finally { $bmp.UnlockBits($data) }
}
$zip = [System.IO.Compression.ZipFile]::OpenRead($apk)
try {
    $entry = $zip.GetEntry('assets/index.android.bundle')
    if (-not $entry) { throw 'No se incluyó el bundle JavaScript.' }
    $reader = [System.IO.StreamReader]::new($entry.Open(), [System.Text.Encoding]::ASCII)
    try { $bundle = $reader.ReadToEnd() } finally { $reader.Dispose() }
    if (-not $bundle.Contains($ApiBaseUrl) -or -not $bundle.Contains('munierp-standalone-shell')) {
        throw 'El APK no apunta a la API indicada o no contiene el inicio municipal.'
    }
    # El PNG se recomprime al empaquetar: se compara píxel a píxel con el logotipo aprobado (sin modificarlo).
    $iconEntry = $zip.GetEntry($new.Icon)
    if (-not $iconEntry) { throw "No se encontró el icono $($new.Icon) en el APK." }
    $ms = [System.IO.MemoryStream]::new()
    $s = $iconEntry.Open(); try { $s.CopyTo($ms) } finally { $s.Dispose() }
    $ms.Position = 0
    $apkIcon = [System.Drawing.Bitmap]::new($ms)
    $approved = [System.Drawing.Bitmap]::new((Join-Path $android 'app\src\main\res\drawable-nodpi\munierp_brand.png'))
    try {
        if ($apkIcon.Width -ne $approved.Width -or $apkIcon.Height -ne $approved.Height -or
            -not [System.Linq.Enumerable]::SequenceEqual([byte[]](Get-Pixels $apkIcon), [byte[]](Get-Pixels $approved))) {
            throw 'El icono del APK no coincide píxel a píxel con el logotipo aprobado.'
        }
    } finally { $apkIcon.Dispose(); $approved.Dispose(); $ms.Dispose() }
} finally { $zip.Dispose() }

# Exportación sin sobrescribir ni borrar APK anteriores.
$target = Join-Path $OutputDirectory ("MuniERP-IA-QA-v$nextVersion-" + (Get-Date -Format 'yyyyMMdd-HHmmss') + '.apk')
if (Test-Path -LiteralPath $target) { throw "Ya existe $target; no se sobrescribe." }
Copy-Item -LiteralPath $apk -Destination $target
Write-Host "APK MuniERP IA verificado: $target"
Write-Host "Paquete $($new.Package) | versionCode $($new.VersionCode) ($($new.VersionName)) | nombre '$($new.Label)'"
Write-Host "Certificado SHA-256: $($new.CertSha256) (igual al de los APK instalados)"
Write-Host "API de destino: $ApiBaseUrl | icono = logotipo aprobado (píxel a píxel)"
Write-Host 'Firma QA local, NO apta para producción.'
Write-Host "SHA-256 del archivo: $((Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash)"
