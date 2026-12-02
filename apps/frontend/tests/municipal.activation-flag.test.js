/* eslint-env jest, node */
// PR-2: MuniERP IA queda integrado en YJ Nexo ERP detrás de la bandera YJ_MUNICIPAL_ENABLED, desactivada por
// defecto. Desactivada: el ERP no carga el módulo municipal, no consulta membresías ni muestra navegación.
const path = require('path');
const babel = require('@babel/core');

const root = path.resolve(__dirname, '..');
const MODULES = {
  access: '../src/features/municipal/MunicipalAccess',
  screen: '../src/features/municipal/MunicipalScreen',
};

function loadWithFlag(value) {
  const loaded = [];
  const saved = process.env.YJ_MUNICIPAL_ENABLED;
  if (value === undefined) delete process.env.YJ_MUNICIPAL_ENABLED;
  else process.env.YJ_MUNICIPAL_ENABLED = value;
  let result;
  try {
    jest.isolateModules(() => {
      jest.doMock(MODULES.access, () => {
        loaded.push('MunicipalAccess');
        return {
          MunicipalAccessProvider: ({ children }) => children,
          useMunicipalAccess: () => ({ memberships: [{ municipalityId: 'm1' }] }),
        };
      });
      jest.doMock(MODULES.screen, () => {
        loaded.push('MunicipalScreen');
        return { MunicipalScreen: () => null };
      });
      result = {
        sidebar: require('../src/components/layout/Sidebar'),
        app: require('../src/app/App'),
        navigator: require('../src/app/navigation/MainNavigator'),
      };
    });
  } finally {
    if (saved === undefined) delete process.env.YJ_MUNICIPAL_ENABLED;
    else process.env.YJ_MUNICIPAL_ENABLED = saved;
  }
  return { ...result, loaded };
}

describe('Bandera de activación de MuniERP IA en YJ Nexo ERP', () => {
  for (const value of [undefined, 'false', '1', 'TRUE', '']) {
    test(`desactivada con YJ_MUNICIPAL_ENABLED=${JSON.stringify(value)}: sin módulo, navegación ni ruta`, () => {
      const { sidebar, app, navigator, loaded } = loadWithFlag(value);
      expect(loaded).toEqual([]);
      expect(sidebar.NAV_ITEMS.map((item) => item.id)).not.toContain('Municipal');
      expect(app.linking.config.screens.Municipal).toBeUndefined();
      expect(typeof navigator.MainNavigator).toBe('function');
    });
  }

  test('activada solo con YJ_MUNICIPAL_ENABLED=true: carga el módulo, la navegación y la ruta', () => {
    const { sidebar, app, loaded } = loadWithFlag('true');
    expect(loaded).toEqual(expect.arrayContaining(['MunicipalAccess', 'MunicipalScreen']));
    expect(sidebar.NAV_ITEMS[0]).toMatchObject({ id: 'Municipal', municipalityRequired: true, route: 'Municipal' });
    expect(app.linking.config.screens.Municipal).toBe('municipal');
  });

  test('la web fija la bandera en la compilación: falsa por defecto y nunca en la variante munierp', () => {
    const source = require('fs').readFileSync(path.join(root, 'scripts', 'web.cjs'), 'utf8');
    expect(source).toContain("const municipalEnabled = variantName === 'yjnexo' && process.env.YJ_MUNICIPAL_ENABLED === 'true';");
    expect(source).toContain("'process.env.YJ_MUNICIPAL_ENABLED': JSON.stringify(municipalEnabled ? 'true' : 'false')");
  });

  describe('Metro/Babel fija la bandera fuera de Jest', () => {
    const keys = ['NODE_ENV', 'YJ_MUNICIPAL_ENABLED', 'YJ_APP_VARIANT', 'MUNIERP_STANDALONE_API_BASE_URL'];
    let saved;
    beforeEach(() => { saved = Object.fromEntries(keys.map((k) => [k, process.env[k]])); });
    afterEach(() => {
      for (const k of keys) {
        if (saved[k] === undefined) delete process.env[k];
        else process.env[k] = saved[k];
      }
    });
    const transform = (env) => {
      for (const k of keys) delete process.env[k];
      Object.assign(process.env, env);
      return babel.transformSync("export const on = process.env.YJ_MUNICIPAL_ENABLED === 'true';", {
        filename: path.join(root, 'src', 'flag-probe.js'),
        cwd: root,
        babelrc: false,
        configFile: path.join(root, 'babel.config.js'),
      }).code;
    };

    test.each([
      [{ NODE_ENV: 'production' }, '"false"'],
      [{ NODE_ENV: 'production', YJ_MUNICIPAL_ENABLED: 'yes' }, '"false"'],
      [{ NODE_ENV: 'production', YJ_MUNICIPAL_ENABLED: 'true' }, '"true"'],
      [{ NODE_ENV: 'production', YJ_MUNICIPAL_ENABLED: 'true', YJ_APP_VARIANT: 'munierp' }, '"false"'],
    ])('%j → %s', (env, literal) => {
      const code = transform(env);
      expect(code).not.toContain('process.env.YJ_MUNICIPAL_ENABLED');
      expect(code).toMatch(new RegExp(`=${literal}\\s*===\\s*['"]true['"]`));
    });

    test('en Jest se conserva la lectura en tiempo de ejecución', () => {
      expect(transform({ NODE_ENV: 'test' })).toContain('process.env.YJ_MUNICIPAL_ENABLED');
    });
  });
});
