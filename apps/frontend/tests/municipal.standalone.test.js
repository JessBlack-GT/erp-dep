/**
 * Paridad mínima de identidad y aislamiento del cliente MuniERP IA.
 * F0: MuniERP IA es una VARIANTE de compilación (entrada propia), no una sustitución de App.js.
 */
const fs = require('fs');
const path = require('path');
const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

test('el cliente MuniERP usa un navegador exclusivo, sin pantallas comerciales', () => {
  // Antes: App.js contenía MunicipalStandaloneApp. Ahora: las entradas de la variante munierp.
  expect(read('index.munierp.js')).toContain('MunicipalStandaloneApp');
  expect(read('src/web-munierp.jsx')).toContain('MunicipalStandaloneApp');
  expect(read('src/app/App.js')).not.toContain('MunicipalStandaloneApp');
  const nav = read('src/app/navigation/MunicipalStandaloneNavigator.js');
  expect(nav).toContain('name="Municipal"');
  expect(nav).not.toMatch(/WebAppShell|Customers|Suppliers|Sales|Inventory/);
  expect(read('src/app/municipal/MunicipalStandaloneShell.js')).toContain('Cerrar sesión');
});

test('la compilación Android es otra aplicación y mantiene la raíz de React Native', () => {
  const gradle = read('android/app/build.gradle');
  // Antes: applicationId fijo en defaultConfig. Ahora: un flavor por aplicación.
  expect(gradle).toMatch(/munierp \{[^}]*applicationId "com\.munierp\.ia\.qa"/);
  expect(gradle).toMatch(/yjnexo \{[^}]*applicationId "com\.erpsystem"/);
  expect(read('app.json')).toContain('"name": "ERPSystem"');
  expect(read('android/app/src/main/AndroidManifest.xml')).toContain('com.erpsystem.MainApplication');
});

test('web y Android usan API municipal QA y nunca muestran banda de infraestructura', () => {
  const target = read('src/constants/api-target.js');
  // Antes: Platform.OS y URL QA fija. Ahora: la URL municipal solo existe en la variante munierp.
  expect(target).toContain("process.env.YJ_APP_VARIANT === 'munierp'");
  expect(target).toContain('process.env.MUNIERP_STANDALONE_API_BASE_URL');
  expect(target).not.toContain('yj-nexo-munierp-qa.onrender.com');
  expect(read('scripts/web.cjs')).toMatch(/munierp: \{[\s\S]*defaultApiBaseUrl: '\/api\/v1'/);
  expect(read('src/features/municipal/MunicipalScreen.js')).not.toMatch(/modeLabel=\{/);
});

test('el branding utiliza el logo aprobado de Figma en web y Android, sin dibujar uno alternativo', () => {
  expect(read('src/app/municipal/MunicipalStandaloneLogin.js')).toContain('munierp-horizontal-approved.png');
  expect(read('src/app/municipal/MunicipalStandaloneShell.js')).toContain('munierp-horizontal-approved.png');
  expect(read('android/app/src/main/AndroidManifest.xml')).toContain('${yjNexoAppLabel}');
  // Antes: el manifiesto referenciaba munierp_brand para todos. Ahora: solo el flavor munierp.
  expect(read('android/app/build.gradle')).toContain('appIcon: "@drawable/munierp_brand"');
  expect(require('fs').existsSync(require('path').join(__dirname, '..', 'src/assets/munierp-isotipo-approved.png'))).toBe(true);
});
