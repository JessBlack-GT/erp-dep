/* eslint-env node, es2020 */
export function getApiTarget({ dev, atlasQaUrl, localQa, configuredUrl }) {
  if (!dev && atlasQaUrl) {
    return { baseURL: atlasQaUrl, sessionPrefix: 'munierp-atlas-qa:' };
  }
  if (dev && localQa) {
    return { baseURL: 'http://127.0.0.1:4314/api/v1', sessionPrefix: 'munierp-local-qa:' };
  }
  return {
    baseURL: configuredUrl || 'https://yj-nexo-api.onrender.com/api/v1',
    sessionPrefix: '',
  };
}

// Variante MuniERP IA (F0): su URL solo se aplica cuando la compilación es de la variante munierp.
// En la variante yjnexo (por defecto) ninguna URL municipal puede filtrarse aunque exista en el entorno.
const munierpUrl = process.env.YJ_APP_VARIANT === 'munierp'
  ? process.env.MUNIERP_STANDALONE_API_BASE_URL
  : '';

// Sin entradas de QA (caso de la web y del Android productivos de YJ Nexo) el resultado es el destino
// configurado sin prefijo de sesión, idéntico a getApiTarget. La condición se escribe con las variables
// del entorno en línea para que esbuild/Metro la resuelvan en la compilación y no empaqueten las ramas de QA.
export const API_TARGET =
  process.env.YJ_NEXO_BUNDLED_ANDROID_QA_URL ||
  (process.env.YJ_APP_VARIANT === 'munierp' && process.env.MUNIERP_STANDALONE_API_BASE_URL) ||
  process.env.YJ_NEXO_LOCAL_QA === '1'
    ? getApiTarget({
      dev: typeof __DEV__ === 'undefined' || __DEV__,
      atlasQaUrl: process.env.YJ_NEXO_BUNDLED_ANDROID_QA_URL || munierpUrl,
      localQa: process.env.YJ_NEXO_LOCAL_QA === '1',
      configuredUrl: process.env.EXPO_PUBLIC_API_BASE_URL || process.env.PUBLIC_API_BASE_URL,
    })
    : {
      baseURL: process.env.EXPO_PUBLIC_API_BASE_URL || process.env.PUBLIC_API_BASE_URL ||
        'https://yj-nexo-api.onrender.com/api/v1',
      sessionPrefix: '',
    };
