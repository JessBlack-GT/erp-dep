/**
 * F0 — variantes YJ Nexo ERP (por defecto) y MuniERP IA sobre el mismo código.
 * Pruebas nuevas: no sustituyen ni relajan las regresiones municipal.android-launch / android-target.
 */
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { spawnSync } from 'child_process';
import { AppRegistry } from 'react-native';

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

jest.mock('react-native-gesture-handler', () => ({}));
jest.mock('../src/app/MunicipalStandaloneApp', () => function MunicipalStandaloneAppMock() { return null; });

test('index.munierp.js registra una vez MunicipalStandaloneApp con el nombre que pide MainActivity', () => {
  const activity = read('android/app/src/main/java/com/erpsystem/MainActivity.java');
  const nativeComponent = activity.match(/getMainComponentName\s*\(\s*\)\s*\{\s*return\s+"([^"]+)"\s*;/)?.[1];
  expect(nativeComponent).toBe('ERPSystem');
  const register = jest.spyOn(AppRegistry, 'registerComponent').mockImplementation(() => {});
  try {
    require('../index.munierp');
    expect(register).toHaveBeenCalledTimes(1);
    expect(register.mock.calls[0][0]).toBe(nativeComponent);
    expect(register.mock.calls[0][1]().name).toBe('MunicipalStandaloneAppMock');
  } finally {
    register.mockRestore();
  }
});

describe('Babel inyecta la URL municipal solo en la variante munierp', () => {
  const babel = require('@babel/core');
  const file = path.join(root, 'src/constants/api-target.js');
  const keys = ['YJ_APP_VARIANT', 'MUNIERP_STANDALONE_API_BASE_URL'];
  const transform = (env) => {
    const saved = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
    try {
      for (const k of keys) delete process.env[k];
      Object.assign(process.env, env);
      return babel.transformSync(fs.readFileSync(file, 'utf8'), { filename: file, cwd: root, babelrc: false, configFile: path.join(root, 'babel.config.js') }).code;
    } finally {
      for (const k of keys) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; }
    }
  };
  const qa = 'https://municipal-qa-ejemplo.onrender.com/api/v1';

  test('yjnexo (por defecto) no contiene URL municipal', () => {
    const code = transform({});
    expect(code).toContain('"yjnexo"===\'munierp\'');
    expect(code).not.toContain('municipal-qa-ejemplo');
    expect(code).not.toContain('yj-nexo-munierp-qa');
  });
  test('munierp recibe su URL', () => {
    const code = transform({ YJ_APP_VARIANT: 'munierp', MUNIERP_STANDALONE_API_BASE_URL: qa });
    expect(code).toContain('"munierp"===\'munierp\'');
    expect(code).toContain(`"${qa}"`);
  });
  test('una URL municipal en una compilación yjnexo se rechaza', () => {
    expect(() => transform({ MUNIERP_STANDALONE_API_BASE_URL: qa })).toThrow(/solo se admite con YJ_APP_VARIANT=munierp/);
  });
  test('una variante desconocida se rechaza', () => {
    expect(() => transform({ YJ_APP_VARIANT: 'otra' })).toThrow(/YJ_APP_VARIANT/);
  });
});

test('web.cjs rechaza una APP_VARIANT desconocida antes de escribir archivos', () => {
  const run = spawnSync(process.execPath, [path.join(root, 'scripts/web.cjs'), '--build'], {
    cwd: root, env: { ...process.env, APP_VARIANT: 'desconocida' }, encoding: 'utf8',
  });
  expect(run.status).toBe(1);
  expect(run.stderr).toContain('APP_VARIANT desconocida');
});

test('los textos Android pertenecen a cada variante', () => {
  expect(read('android/app/src/main/res/values/strings.xml')).toContain('<string name="app_name">YJ Nexo</string>');
  expect(read('android/app/src/main/res/values/strings.xml')).toContain('<string name="qa_app_name">YJ Nexo QA</string>');
  expect(read('android/app/src/munierp/res/values/strings.xml')).toContain('<string name="app_name">MuniERP IA</string>');
});

test('los cinco archivos del logotipo aprobado conservan su huella SHA-256', () => {
  const expected = {
    'src/assets/munierp-horizontal-approved.png': '1e3ccb45e3d4ea8b22db071f374fe8c66075742debdd7e62b7e4a31170bda23c',
    'src/assets/munierp-isotipo-approved.png': 'ba356afb54e49c3018f2b906bc1811af5e377641025b30a09225f50fff102225',
    'assets/munierp-horizontal-approved.svg': '241623b2785148bf835fa803f9993e3cb87b46cc492e17b2e8aeb6aa02e3d67b',
    'assets/munierp-favicon.svg': '897b3e7ab92e880cf0d9b311c6e2ceecae823e59dc0bec3644c7f65bf026e8e2',
    'android/app/src/main/res/drawable-nodpi/munierp_brand.png': 'ba356afb54e49c3018f2b906bc1811af5e377641025b30a09225f50fff102225',
  };
  for (const [rel, hash] of Object.entries(expected)) {
    expect(crypto.createHash('sha256').update(fs.readFileSync(path.join(root, rel))).digest('hex')).toBe(hash);
  }
});

test('Gradle impone una variante por invocación y no empaqueta JS en debug', () => {
  const gradle = read('android/app/build.gradle');
  expect(gradle).toContain('gradle.taskGraph.whenReady');
  expect(gradle).toContain('Compile una sola variante por invocación');
  expect(gradle).toContain('debuggableVariants = ["yjnexoDebug", "munierpDebug"]');
  // React Native 0.72 no admite entryFile por variante: se elige por YJ_APP_VARIANT (una variante por invocación).
  expect(gradle).toContain('entryFile = file(appVariant == "munierp" ? "../../index.munierp.js" : "../../index.js")');
});

test('MuniERP release exige versionCode incremental y conserva la firma de los APK instalados', () => {
  const gradle = read('android/app/build.gradle');
  expect(gradle).toContain('MUNIERP_QA_VERSION_CODE');
  expect(gradle).toContain('munierpVersionCode.toLong() >= 2L');
  expect(gradle).toContain('signingConfig(municipalQaRelease ? signingConfigs.municipalQa : signingConfigs.debug)');
  expect(gradle).toContain('El modo QA heredado (YJ_NEXO_ATLAS_QA_ANDROID_RELEASE) solo se admite con la variante yjnexo.');
});

describe('P0-2: arranque Android de desarrollo por variante (Windows y Linux)', () => {
  const pkg = JSON.parse(read('package.json'));
  const { plan } = require('../scripts/android-variant.cjs');

  test('npm run android selecciona yjnexoDebug y android:munierp selecciona munierpDebug', () => {
    expect(pkg.scripts.android).toBe('node scripts/android-variant.cjs yjnexo');
    expect(pkg.scripts['android:munierp']).toBe('node scripts/android-variant.cjs munierp');
    // Sin sintaxis de variables propia de Bash (VAR=valor cmd) que fallaría en PowerShell.
    for (const name of ['android', 'android:munierp']) expect(pkg.scripts[name]).not.toMatch(/\b[A-Z_]+=/);
  });
  test('yjnexo: tarea installYjnexoDebug, com.erpsystem y sin variables municipales', () => {
    const p = plan('yjnexo', { MUNIERP_STANDALONE_API_BASE_URL: 'https://otro-qa.onrender.com/api/v1', MUNIERP_QA_VERSION_CODE: '7' });
    expect(p).toMatchObject({ mode: 'yjnexoDebug', task: ':app:installYjnexoDebug', appId: 'com.erpsystem' });
    expect(p.env.YJ_APP_VARIANT).toBe('yjnexo');
    expect(p.env.MUNIERP_STANDALONE_API_BASE_URL).toBeUndefined();
    expect(p.env.MUNIERP_QA_VERSION_CODE).toBeUndefined();
  });
  test('munierp: tarea installMunierpDebug, com.munierp.ia.qa, YJ_APP_VARIANT=munierp y URL QA', () => {
    const p = plan('munierp', {});
    expect(p).toMatchObject({ mode: 'munierpDebug', task: ':app:installMunierpDebug', appId: 'com.munierp.ia.qa' });
    expect(p.env.YJ_APP_VARIANT).toBe('munierp');
    expect(p.env.MUNIERP_STANDALONE_API_BASE_URL).toBe('https://yj-nexo-munierp-qa.onrender.com/api/v1');
    expect(plan('munierp', { MUNIERP_STANDALONE_API_BASE_URL: 'https://otro-qa.onrender.com/api/v1' }).apiBaseUrl)
      .toBe('https://otro-qa.onrender.com/api/v1');
  });
  test('munierp rechaza la API productiva del ERP y una URL no HTTPS; variante desconocida rechazada', () => {
    expect(() => plan('munierp', { MUNIERP_STANDALONE_API_BASE_URL: 'https://yj-nexo-api.onrender.com/api/v1' })).toThrow(/no la API productiva/);
    expect(() => plan('munierp', { MUNIERP_STANDALONE_API_BASE_URL: 'http://qa.onrender.com/api/v1' })).toThrow(/HTTPS/);
    expect(() => plan('otra', {})).toThrow(/desconocida/);
  });
  test('--dry-run no ejecuta Gradle ni la CLI y muestra el plan', () => {
    const run = spawnSync(process.execPath, [path.join(root, 'scripts/android-variant.cjs'), 'munierp', '--dry-run'], {
      cwd: root, env: { ...process.env, MUNIERP_STANDALONE_API_BASE_URL: '' }, encoding: 'utf8',
    });
    expect(run.status).toBe(0);
    expect(JSON.parse(run.stdout)).toMatchObject({ task: ':app:installMunierpDebug', YJ_APP_VARIANT: 'munierp' });
  });
});
