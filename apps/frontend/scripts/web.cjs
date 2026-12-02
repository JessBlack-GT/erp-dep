/* eslint-env node, es2020 */
const esbuild = require('esbuild');
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
const buildOnly = process.argv.includes('--build');

// F0: un código, dos variantes. Sin APP_VARIANT se compila YJ Nexo ERP, igual que antes de la fase standalone.
const VARIANTS = {
  yjnexo: {
    entry: 'src/web.jsx',
    title: 'ERP · Clientes',
    favicon: null,
    defaultApiBaseUrl: 'https://yj-nexo-api.onrender.com/api/v1',
  },
  munierp: {
    entry: 'src/web-munierp.jsx',
    title: 'MuniERP IA · Gestión municipal',
    favicon: 'assets/munierp-favicon.svg',
    // La web municipal se sirve desde el mismo origen que su API.
    defaultApiBaseUrl: '/api/v1',
  },
};
const variantName = process.env.APP_VARIANT || 'yjnexo';
const variant = Object.prototype.hasOwnProperty.call(VARIANTS, variantName) ? VARIANTS[variantName] : null;
if (!variant) {
  // Se valida antes de escribir cualquier archivo.
  console.error(`Web build: FAILED (APP_VARIANT desconocida: "${variantName}". Use "yjnexo" o "munierp")`);
  process.exit(1);
}
const municipalEnabled = variantName === 'yjnexo' && process.env.YJ_MUNICIPAL_ENABLED === 'true';
const apiBaseUrl =
  process.env.EXPO_PUBLIC_API_BASE_URL ||
  process.env.PUBLIC_API_BASE_URL ||
  variant.defaultApiBaseUrl;

function indexHtml() {
  const icon = variant.favicon ? '<link rel="icon" type="image/svg+xml" href="/favicon.svg">' : '';
  return '<!doctype html><html lang="es"><head><meta charset="UTF-8"><meta name="referrer" content="no-referrer"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    `<title>${variant.title}</title>${icon}` +
    '<style>html,body,#root{height:100%;margin:0}#root{display:flex;flex-direction:column}</style></head><body><div id="root"></div><script src="/app.js"></script></body></html>';
}

async function main() {
  const outdir = path.join(root, 'dist');
  fs.mkdirSync(outdir, { recursive: true });
  if (variant.favicon) fs.copyFileSync(path.join(root, variant.favicon), path.join(outdir, 'favicon.svg'));
  fs.writeFileSync(path.join(outdir, 'index.html'), indexHtml());
  const options = {
    absWorkingDir: root, entryPoints: [variant.entry], bundle: true,
    outfile: path.join(outdir, 'app.js'), platform: 'browser',
    alias: { 'react-native': 'react-native-web' },
    resolveExtensions: ['.web.tsx', '.web.ts', '.web.jsx', '.web.js', '.tsx', '.ts', '.jsx', '.js', '.json'],
    loader: { '.js': 'jsx', '.png': 'dataurl', '.ttf': 'dataurl' },
    define: {
      global: 'globalThis',
      __DEV__: String(!buildOnly),
      'process.env.NODE_ENV': JSON.stringify(buildOnly ? 'production' : 'development'),
      'process.env.YJ_NEXO_BUNDLED_ANDROID_QA_URL': JSON.stringify(''),
      'process.env.YJ_NEXO_LOCAL_QA': JSON.stringify('0'),
      // En web la URL municipal llega por EXPO_PUBLIC_API_BASE_URL; estas dos quedan vacías/fijas.
      'process.env.YJ_APP_VARIANT': JSON.stringify(variantName),
      // MuniERP IA dentro del ERP: desactivada salvo YJ_MUNICIPAL_ENABLED=true explícito en la variante yjnexo.
      'process.env.YJ_MUNICIPAL_ENABLED': JSON.stringify(municipalEnabled ? 'true' : 'false'),
      'process.env.MUNIERP_STANDALONE_API_BASE_URL': JSON.stringify(''),
      'process.env.PUBLIC_API_BASE_URL': JSON.stringify(apiBaseUrl),
      'process.env.EXPO_PUBLIC_API_BASE_URL': JSON.stringify(apiBaseUrl),
    },
    minify: buildOnly,
  };
  if (buildOnly) { await esbuild.build(options); console.log(`Web build (${variantName}): SUCCESS`); return; }
  const ctx = await esbuild.context(options);
  await ctx.watch();
  await ctx.serve({ host: '127.0.0.1', port: 8081, servedir: outdir, fallback: path.join(outdir, 'index.html') });
  console.log(`Frontend development (${variantName}): http://localhost:8081`);
  process.on('SIGINT', async () => { await ctx.dispose(); process.exit(0); });
}
main().catch(() => { console.error('Web build: FAILED'); process.exitCode = 1; });
