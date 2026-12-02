'use strict';
// P0-2: arranque Android de desarrollo por variante, igual en Windows PowerShell y en Linux.
// Con los flavors de F0, `installDebug`/`assembleDebug` son ambiguos o compilan las dos variantes, y la
// guardia de Gradle los rechaza. Este script fija la variante y el entorno que exige build.gradle sin
// usar sintaxis de variables de entorno propia de Bash en package.json.
//
//   npm run android                       → yjnexoDebug (YJ Nexo ERP, com.erpsystem)
//   npm run android:munierp               → munierpDebug (MuniERP IA, com.munierp.ia.qa)
//   npm run android -- --dry-run          → muestra el plan (JSON) sin ejecutar nada
//   npm run android -- --assemble         → solo compila el APK debug de la variante (sin dispositivo)
//   Otros argumentos se pasan tal cual a `react-native run-android` (p. ej. --deviceId, --port).
//
// La CLI instalada es @react-native-community/cli (React Native 0.72); Expo no es dependencia del proyecto.
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const PROD_API = 'https://yj-nexo-api.onrender.com/api/v1';
const DEFAULT_MUNIERP_QA_API = 'https://yj-nexo-munierp-qa.onrender.com/api/v1';
const VARIANTS = {
  yjnexo: { mode: 'yjnexoDebug', appId: 'com.erpsystem' },
  munierp: { mode: 'munierpDebug', appId: 'com.munierp.ia.qa' },
};

function fail(message) {
  console.error(message);
  process.exit(1);
}

function plan(variant, baseEnv) {
  const spec = VARIANTS[variant];
  if (!spec) throw new Error("Variante Android desconocida: use 'yjnexo' o 'munierp'.");
  const env = { ...baseEnv, YJ_APP_VARIANT: variant };
  if (variant === 'yjnexo') {
    // Ninguna configuración municipal puede filtrarse en YJ Nexo (la guardia de Gradle también lo impide).
    delete env.MUNIERP_STANDALONE_API_BASE_URL;
    delete env.MUNIERP_QA_VERSION_CODE;
  } else {
    const url = baseEnv.MUNIERP_STANDALONE_API_BASE_URL || DEFAULT_MUNIERP_QA_API;
    if (!/^https:\/\/[a-z0-9-]+\.onrender\.com\/api\/v1$/.test(url) || url === PROD_API) {
      throw new Error('MUNIERP_STANDALONE_API_BASE_URL debe ser la URL HTTPS de un servicio QA, no la API productiva del ERP.');
    }
    env.MUNIERP_STANDALONE_API_BASE_URL = url;
  }
  const pascal = spec.mode[0].toUpperCase() + spec.mode.slice(1);
  return {
    variant, mode: spec.mode, appId: spec.appId,
    task: ':app:install' + pascal, assembleTask: ':app:assemble' + pascal,
    apiBaseUrl: env.MUNIERP_STANDALONE_API_BASE_URL || null,
    env,
  };
}

function main(argv) {
  const [variant, ...rest] = argv;
  const dryRun = rest.includes('--dry-run');
  const assemble = rest.includes('--assemble');
  const passthrough = rest.filter((arg) => arg !== '--dry-run' && arg !== '--assemble');
  let p;
  try { p = plan(variant, process.env); } catch (error) { return fail(error.message); }

  const cli = require.resolve('react-native/cli.js', { paths: [root] });
  const runArgs = [cli, 'run-android', '--mode', p.mode, '--appId', p.appId, ...passthrough];
  if (dryRun) {
    console.log(JSON.stringify({
      variant: p.variant, mode: p.mode, appId: p.appId, task: p.task, assembleTask: p.assembleTask,
      YJ_APP_VARIANT: p.env.YJ_APP_VARIANT, apiBaseUrl: p.apiBaseUrl,
      command: assemble ? ['gradlew', p.assembleTask] : ['react-native', ...runArgs.slice(1)],
    }, null, 2));
    return 0;
  }
  console.log(`Variante ${p.variant} (${p.mode}, ${p.appId}). Si Metro ya está abierto con otra variante, ciérrelo antes.`);
  let result;
  if (assemble) {
    const androidDir = path.join(root, 'android');
    // gradlew.bat necesita intérprete de comandos en Windows; los argumentos son fijos (sin entrada externa).
    result = process.platform === 'win32'
      ? spawnSync('gradlew.bat', [p.assembleTask], { cwd: androidDir, env: p.env, stdio: 'inherit', shell: true })
      : spawnSync('./gradlew', [p.assembleTask], { cwd: androidDir, env: p.env, stdio: 'inherit' });
  } else {
    result = spawnSync(process.execPath, runArgs, { cwd: root, env: p.env, stdio: 'inherit' });
  }
  if (result.error) return fail(result.error.message);
  return result.status === null ? 1 : result.status;
}

if (require.main === module) process.exit(main(process.argv.slice(2)));
module.exports = { plan, VARIANTS, DEFAULT_MUNIERP_QA_API };
