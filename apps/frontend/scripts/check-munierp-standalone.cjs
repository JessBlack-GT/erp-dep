'use strict';
// Comprobaciones estáticas F0: YJ Nexo ERP (variante por defecto) y MuniERP IA (variante munierp)
// conviven en el mismo código. Falla si un archivo compartido vuelve a tener valores municipales por defecto.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

// Punto de entrada del ERP: App.js es YJ Nexo con la entrada municipal integrada.
const rootApp = read('src/app/App.js');
assert.match(rootApp, /MainNavigator/);
assert.match(rootApp, /export const linking/);
assert.match(rootApp, /MunicipalAccessProvider/);
assert.doesNotMatch(rootApp, /MunicipalStandaloneApp/, 'App.js no debe sustituir al ERP');
assert.match(read('index.js'), /from '\.\/src\/app\/App'/);
assert.match(read('src/web.jsx'), /from '\.\/app\/App'/);

// Variante MuniERP IA: entradas propias.
assert.match(read('index.munierp.js'), /registerComponent\(appName, \(\) => MunicipalStandaloneApp\)/);
assert.match(read('src/web-munierp.jsx'), /MunicipalStandaloneApp/);
const nav = read('src/app/navigation/MunicipalStandaloneNavigator.js');
assert.doesNotMatch(nav, /Customers|Suppliers|Inventory|Sales|RolesScreen|WebAppShell/);
assert.match(nav, /name="Municipal"/);
assert.match(nav, /name="Login"/);
const shell = read('src/app/municipal/MunicipalStandaloneShell.js');
assert.match(shell, /MunicipalScreen/);
assert.match(shell, /Cerrar sesi[oó]n/);

// Destino de API configurable; la URL municipal solo con la variante munierp.
const api = read('src/constants/api-target.js');
assert.doesNotMatch(api, /yj-nexo-munierp-qa\.onrender\.com/, 'Sin URL QA municipal por defecto en código común');
assert.doesNotMatch(api, /Platform/);
assert.match(api, /process\.env\.YJ_APP_VARIANT === 'munierp'/);
assert.match(api, /MUNIERP_STANDALONE_API_BASE_URL/);
assert.match(api, /https:\/\/yj-nexo-api\.onrender\.com\/api\/v1/);
assert.match(api, /typeof __DEV__ === 'undefined' \|\| __DEV__/);

// Android: flavors con el mismo código.
const gradle = read('android/app/build.gradle');
assert.match(gradle, /namespace "com\.erpsystem"/);
assert.match(gradle, /defaultConfig \{\s*applicationId "com\.erpsystem"/);
assert.match(gradle, /yjnexo \{[^}]*applicationId "com\.erpsystem"/);
assert.match(gradle, /munierp \{[^}]*applicationId "com\.munierp\.ia\.qa"/);
assert.match(gradle, /debuggableVariants = \["yjnexoDebug", "munierpDebug"\]/);
assert.ok(gradle.includes('entryFile = file(appVariant == "munierp" ? "../../index.munierp.js" : "../../index.js")'),
  'La entrada JS de cada variante se elige en react { entryFile }');
assert.match(gradle, /gradle\.taskGraph\.whenReady/);
assert.match(gradle, /MUNIERP_QA_VERSION_CODE/);
assert.match(gradle, /munierpStandaloneApiBaseUrl/);
const manifest = read('android/app/src/main/AndroidManifest.xml');
assert.match(manifest, /com\.erpsystem\.MainApplication/);
assert.match(manifest, /android:icon="\$\{appIcon\}"/);
assert.doesNotMatch(manifest, /munierp_brand/, 'El icono municipal se aplica solo por flavor');
assert.match(gradle, /appIcon: "@drawable\/munierp_brand"/);
assert.match(read('android/app/src/main/java/com/erpsystem/MainApplication.java'), /BuildConfig\.JS_MAIN_MODULE/);
assert.match(read('android/app/src/main/res/values/strings.xml'), /<string name="app_name">YJ Nexo<\/string>/);
assert.match(read('android/app/src/munierp/res/values/strings.xml'), /<string name="app_name">MuniERP IA<\/string>/);

// P0-2: scripts Android por variante, sin sintaxis de entorno de Bash.
const pkgScripts = JSON.parse(read('package.json')).scripts;
assert.equal(pkgScripts.android, 'node scripts/android-variant.cjs yjnexo');
assert.equal(pkgScripts['android:munierp'], 'node scripts/android-variant.cjs munierp');
assert.match(read('scripts/android-variant.cjs'), /munierpDebug/);

// app.json: UTF-8 sin BOM (decisión F0), nombre que exige MainActivity y nombre visible del ERP.
const appJsonRaw = fs.readFileSync(path.join(root, 'app.json'));
assert.notDeepEqual([...appJsonRaw.subarray(0, 3)], [0xef, 0xbb, 0xbf], 'app.json debe ir sin BOM');
const app = JSON.parse(appJsonRaw.toString('utf8'));
assert.equal(app.name, 'ERPSystem', 'MainActivity usa ERPSystem, debe coincidir con AppRegistry');
assert.equal(app.displayName, 'YJ Nexo');

// Logotipo aprobado de Figma: huellas de referencia (plan F0, §2.4).
const LOGO = {
  'src/assets/munierp-horizontal-approved.png': '1e3ccb45e3d4ea8b22db071f374fe8c66075742debdd7e62b7e4a31170bda23c',
  'src/assets/munierp-isotipo-approved.png': 'ba356afb54e49c3018f2b906bc1811af5e377641025b30a09225f50fff102225',
  'assets/munierp-horizontal-approved.svg': '241623b2785148bf835fa803f9993e3cb87b46cc492e17b2e8aeb6aa02e3d67b',
  'assets/munierp-favicon.svg': '897b3e7ab92e880cf0d9b311c6e2ceecae823e59dc0bec3644c7f65bf026e8e2',
  'android/app/src/main/res/drawable-nodpi/munierp_brand.png': 'ba356afb54e49c3018f2b906bc1811af5e377641025b30a09225f50fff102225',
};
for (const [rel, expected] of Object.entries(LOGO)) {
  const actual = crypto.createHash('sha256').update(fs.readFileSync(path.join(root, rel))).digest('hex');
  assert.equal(actual, expected, 'Logotipo aprobado alterado: ' + rel);
}
assert.match(read('src/app/municipal/MunicipalStandaloneLogin.js'), /munierp-horizontal-approved\.png/);
assert.match(read('src/app/municipal/MunicipalStandaloneShell.js'), /munierp-horizontal-approved\.png/);

// Web: títulos por variante.
const html = read('scripts/web.cjs');
assert.match(html, /MuniERP IA · Gestión municipal/);
assert.match(html, /ERP · Clientes/);
assert.match(html, /APP_VARIANT/);
assert.doesNotMatch(read('src/features/municipal/MunicipalScreen.js'), /modeLabel=\{/);
console.log('Variantes YJ Nexo ERP y MuniERP IA: comprobaciones estáticas correctas.');
